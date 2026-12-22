import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema";
import { AdminAccessError, requireAdmin, type AdminPrincipal } from "@/lib/admin-access";
import {
  ServiceError, assertAllPermissions, positiveSafeInteger, normalizeAuditEvent, normalizeJsonResult,
  type RequiredPermissions, type AuditEvent, type JsonValue,
} from "./contracts";
import type { ApiContext } from "./http";

export type ServiceTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function authorizeAdminRead(
  headers: Headers, permissions: RequiredPermissions
): Promise<AdminPrincipal> {
  try {
    const principal = await requireAdmin(headers);
    assertAllPermissions(principal.permissions, permissions);
    return principal;
  } catch (error) {
    if (error instanceof AdminAccessError) {
      throw new ServiceError(error.status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN");
    }
    throw error;
  }
}

/**
 * Recheck the session and grants inside the same transaction as the write.
 * Lock order: admin user -> session -> current grant rows -> module business locks.
 * Existing grants must remain present until the transaction completes.
 */
async function lockCurrentAuthorization(
  tx: ServiceTransaction, principal: AdminPrincipal, required: RequiredPermissions
): Promise<number> {
  let userId: number, sessionId: number;
  try {
    userId = positiveSafeInteger(principal.userId);
    sessionId = positiveSafeInteger(principal.sessionId);
  } catch {
    // Refuse to use rounded or invalid JS-number identifiers from the existing schema.
    throw new ServiceError("UNAUTHENTICATED");
  }

  const account = await tx.execute(sql`
    SELECT id FROM public.admin_users
    WHERE id = ${userId} AND is_active = TRUE FOR SHARE
  `);
  if (account.rows.length !== 1) throw new ServiceError("UNAUTHENTICATED");

  const session = await tx.execute(sql`
    SELECT id FROM public.auth_sessions
    WHERE id = ${sessionId} AND user_id = ${userId}
      AND expires_at > clock_timestamp()
      AND created_at + INTERVAL '8 hours' > clock_timestamp()
      AND last_activity_at + INTERVAL '30 minutes' > clock_timestamp()
    FOR SHARE
  `);
  if (session.rows.length !== 1) throw new ServiceError("UNAUTHENTICATED");

  const grants = await tx.execute(sql`
    SELECT p.code AS permission
    FROM public.admin_user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.role_permissions rp ON rp.role_id = r.id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE ur.admin_user_id = ${userId}
    FOR SHARE OF ur, r, rp, p
  `);
  assertAllPermissions(grants.rows.map(row => String(row.permission)), required);
  return userId;
}

export type MutationResult<T extends JsonValue> = {
  value: T;
  /** A successful privileged mutation must supply at least one safe audit event. */
  audit: readonly [AuditEvent, ...AuditEvent[]];
};

/**
 * Only call from trusted server code. Cookie-based HTTP routes must also use
 * runAdminApi. No external side effects inside the transaction callback.
 *
 * The callback receives the transaction, not the global DB; all business
 * changes and audit events must use it so failure rolls everything back.
 */
export async function runAdminMutation<T extends JsonValue>(
  headers: Headers,
  permissions: RequiredPermissions,
  context: ApiContext,
  mutate: (tx: ServiceTransaction, actor: { userId: string }) => Promise<MutationResult<T>>,
): Promise<T> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(context.requestId)) {
    throw new ServiceError("INTERNAL");
  }
  const principal = await authorizeAdminRead(headers, permissions);
  return db.transaction(async tx => {
    const actorUserId = await lockCurrentAuthorization(tx, principal, permissions);
    const result = await mutate(tx, { userId: principal.userId });
    if (!Array.isArray(result.audit) || result.audit.length === 0) {
      throw new ServiceError("INTERNAL");
    }
    const value = normalizeJsonResult(result.value);
    const records = result.audit.map(event => ({
      ...normalizeAuditEvent(event),
      actorType: "admin",
      actorUserId,
      requestId: context.requestId,
    }));
    await tx.insert(auditLogs).values(records);
    return value;
  });
}
