/** Shared service contracts. No environment, database or Next.js dependencies. */
export type ErrorCode =
  | "BAD_REQUEST" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND"
  | "CONFLICT" | "VALIDATION_FAILED" | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE" | "RETRYABLE_CONFLICT" | "INTERNAL";

const errorSpecs = {
  BAD_REQUEST: [400, "Invalid request"],
  UNAUTHENTICATED: [401, "Authentication required"],
  FORBIDDEN: [403, "Permission denied"],
  NOT_FOUND: [404, "Resource not found"],
  CONFLICT: [409, "Operation conflicts with current data"],
  VALIDATION_FAILED: [422, "Invalid input"],
  PAYLOAD_TOO_LARGE: [413, "Request body is too large"],
  UNSUPPORTED_MEDIA_TYPE: [415, "Expected application/json"],
  RETRYABLE_CONFLICT: [409, "Concurrent operation; refresh and try again"],
  INTERNAL: [500, "Internal server error"],
} as const satisfies Record<ErrorCode, readonly [number, string]>;

export type FieldIssue = { path: string; code: string };

export class ServiceError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly issues?: readonly FieldIssue[];

  constructor(code: ErrorCode, issues?: readonly FieldIssue[]) {
    super(errorSpecs[code][1]);
    this.name = "ServiceError";
    this.code = code;
    this.status = errorSpecs[code][0];
    this.issues = code === "VALIDATION_FAILED" ? issues : undefined;
  }
}

/** Inspect only SQLSTATE, including Drizzle's wrapped cause; never return SQL/messages. */
export function normalizeServiceError(error: unknown): ServiceError {
  if (error instanceof ServiceError) return error;
  let current = error;
  const seen = new Set<object>();
  for (let i = 0; i < 6 && current && typeof current === "object"; i++) {
    if (seen.has(current)) break;
    seen.add(current);
    const candidate = current as { code?: unknown; cause?: unknown };
    switch (candidate.code) {
      case "23505":
      case "23503":
      case "23514":
      case "23P01":
        return new ServiceError("CONFLICT");
      case "40001":
      case "40P01":
      case "55P03":
        return new ServiceError("RETRYABLE_CONFLICT");
    }
    current = candidate.cause;
  }
  return new ServiceError("INTERNAL");
}

/**
 * Current Drizzle schema uses bigint mode:number. Require canonical decimal
 * strings at public boundaries and refuse values outside the exact JS range.
 * This is not a full PostgreSQL int8 serializer.
 */
export function positiveSafeInteger(value: unknown): number {
  if (typeof value !== "string" || !/^[1-9][0-9]{0,15}$/.test(value)) {
    throw new ServiceError("VALIDATION_FAILED");
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || String(parsed) !== value) {
    throw new ServiceError("VALIDATION_FAILED");
  }
  return parsed;
}

export function toDecimalString(value: number): string {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new ServiceError("INTERNAL");
  }
  return String(value);
}

export type RequiredPermissions = readonly [string, ...string[]];

export function assertAllPermissions(
  granted: readonly string[], required: RequiredPermissions
): void {
  if (!Array.isArray(required) || required.length === 0 ||
      required.some((code) => typeof code !== "string" || !/^[a-z][a-z0-9_.]*$/.test(code))) {
    throw new ServiceError("INTERNAL");
  }
  const current = new Set(granted);
  if (!required.every((permission) => current.has(permission))) {
    throw new ServiceError("FORBIDDEN");
  }
}

export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
export type JsonObject = { [key: string]: JsonValue };
export type AuditEvent = {
  entityType: string;
  entityId?: string | null;
  action: string;
  before?: JsonObject | null;
  after?: JsonObject | null;
};

// A backstop only: services MUST construct explicit safe field allowlists.
const prohibitedKey = /(password|secret|token|credential|cookie|authorization|apikey|databaseurl|connectionstring|sessionid|privatekey)/i;

function validateJson(value: unknown, ancestors: Set<object>, depth: number, auditMode: boolean): void {
  if (depth > 10) throw new ServiceError("INTERNAL");
  if (value === null || typeof value === "boolean" || typeof value === "string") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) {
      throw new ServiceError("INTERNAL");
    }
    return;
  }
  if (typeof value !== "object" || ancestors.has(value)) throw new ServiceError("INTERNAL");
  ancestors.add(value);
  if (Array.isArray(value)) {
    for (const child of value) validateJson(child, ancestors, depth + 1, auditMode);
  } else {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) throw new ServiceError("INTERNAL");
    for (const [key, child] of Object.entries(value)) {
      if (auditMode && prohibitedKey.test(key.replace(/[^a-z0-9]/gi, ""))) throw new ServiceError("INTERNAL");
      validateJson(child, ancestors, depth + 1, auditMode);
    }
  }
  ancestors.delete(value);
}

function auditSnapshot(value: JsonObject | null | undefined): JsonObject | null {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) throw new ServiceError("INTERNAL");
  validateJson(value, new Set(), 0, true);
  const encoded = JSON.stringify(value);
  if (Buffer.byteLength(encoded, "utf8") > 32 * 1024) throw new ServiceError("INTERNAL");
  // Clone the validated data rather than keeping a mutable caller-owned reference.
  return JSON.parse(encoded) as JsonObject;
}

/** Reject unsafe or non-JSON DTOs before a write commits; detach caller data. */
export function normalizeJsonResult<T extends JsonValue>(value: T): T {
  validateJson(value, new Set(), 0, false);
  return JSON.parse(JSON.stringify(value)) as T;
}

export function normalizeAuditEvent(event: AuditEvent) {
  const pattern = /^[a-z][a-z0-9_.-]{0,79}$/;
  if (!event || typeof event.entityType !== "string" || typeof event.action !== "string" ||
      !pattern.test(event.entityType) || !pattern.test(event.action)) {
    throw new ServiceError("INTERNAL");
  }
  let entityId: number | null = null;
  if (event.entityId != null) {
    try { entityId = positiveSafeInteger(event.entityId); }
    catch { throw new ServiceError("INTERNAL"); }
  }
  return {
    entityType: event.entityType,
    entityId,
    action: event.action,
    beforeData: auditSnapshot(event.before),
    afterData: auditSnapshot(event.after),
  };
}
