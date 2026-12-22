import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ServiceError, normalizeServiceError, normalizeJsonResult, type JsonValue } from "./contracts";

export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ServiceError("VALIDATION_FAILED", result.error.issues.slice(0, 20).map(issue => ({
      path: issue.path.map(String).join(".").slice(0, 120),
      code: issue.code,
    })));
  }
  return result.data;
}

/** Bounded JSON reader; Excel/multipart endpoints will use their own bounded parser. */
export async function readJsonBody(request: Request, maxBytes = 64 * 1024): Promise<unknown> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new ServiceError("INTERNAL");
  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") throw new ServiceError("UNSUPPORTED_MEDIA_TYPE");
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    if (!/^[0-9]+$/.test(declared)) throw new ServiceError("BAD_REQUEST");
    if (Number(declared) > maxBytes) throw new ServiceError("PAYLOAD_TOO_LARGE");
  }
  if (!request.body) throw new ServiceError("BAD_REQUEST");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > maxBytes) {
        try { await reader.cancel(); } catch { /* preserve the intended error */ }
        throw new ServiceError("PAYLOAD_TOO_LARGE");
      }
      text += decoder.decode(part.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw new ServiceError("BAD_REQUEST");
  } finally {
    reader.releaseLock();
  }
}

/** Match Better Auth's configured origin; never trust a caller-controlled Host header. */
export function assertAdminRequestOrigin(request: Request, configuredUrl: string | undefined): void {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) return;
  if (!configuredUrl) throw new ServiceError("INTERNAL");
  let expected: URL;
  try { expected = new URL(configuredUrl); }
  catch { throw new ServiceError("INTERNAL"); }
  if (!["http:", "https:"].includes(expected.protocol)) throw new ServiceError("INTERNAL");
  if (request.headers.get("origin") !== expected.origin) throw new ServiceError("FORBIDDEN");
}

export type ApiContext = { readonly requestId: string };
export type ApiResult = { data: JsonValue; status?: 200 | 201 };

function responseHeaders(requestId: string): HeadersInit {
  return { "Cache-Control": "no-store", "X-Request-Id": requestId };
}

/**
 * HTTP boundary only. It guards origin for unsafe methods, but DOES NOT
 * authorize the operation: handlers must call the admin service guards.
 */
export async function runAdminApi(
  request: Request,
  handler: (context: ApiContext) => Promise<ApiResult>
): Promise<Response> {
  const requestId = randomUUID();
  try {
    assertAdminRequestOrigin(request, process.env.BETTER_AUTH_URL);
    const result = await handler({ requestId });
    return Response.json({ data: normalizeJsonResult(result.data), requestId }, {
      status: result.status ?? 200, headers: responseHeaders(requestId),
    });
  } catch (error) {
    const normalized = normalizeServiceError(error);
    if (normalized.code === "INTERNAL") {
      // Do not log request bodies, raw SQL, connection strings or auth secrets.
      console.error("[admin-api] internal error", { requestId, code: normalized.code });
    }
    return Response.json({
      error: {
        code: normalized.code,
        message: normalized.message,
        ...(normalized.issues ? { issues: normalized.issues } : {}),
      },
      requestId,
    }, { status: normalized.status, headers: responseHeaders(requestId) });
  }
}
