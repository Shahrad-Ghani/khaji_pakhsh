import "server-only";
import { auth } from "@/lib/auth";
import { pool } from "@/db/client";

export class AdminAccessError extends Error {
  constructor(
    public readonly status: 401 | 403,
    message: string
  ) {
    super(message);
    this.name = "AdminAccessError";
  }
}

export interface AdminPrincipal {
  userId: string;
  sessionId: string;
  email: string;
  displayName: string;
  roles: string[];
  permissions: string[];
}

// ==========================================
// AUTHENTICATION & SESSION SECURITY
// ==========================================

export async function getAdminPrincipal(
  headers: Headers
): Promise<AdminPrincipal | null> {

  const authenticated = await auth.api.getSession({
    headers,
  });

  if (!authenticated) {
    return null;
  }

  const userId = String(authenticated.user.id);
  const sessionId = String(authenticated.session.id);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the user to serialize account-state checks.
    const user = await client.query(
      `SELECT id, email, display_name, is_active
       FROM admin_users
       WHERE id = $1
       FOR SHARE`,
      [userId]
    );

    if (user.rowCount !== 1) {
      await client.query("COMMIT");
      return null;
    }

    // Disabled administrators cannot access the system.
    if (!user.rows[0].is_active) {
      await client.query(
        `DELETE FROM auth_sessions
         WHERE user_id = $1`,
        [userId]
      );

      await client.query("COMMIT");
      return null;
    }

    // Validate absolute and idle expiration atomically.
    // Use PostgreSQL time rather than application time.
    const validSession = await client.query(
      `UPDATE auth_sessions
       SET last_activity_at = clock_timestamp(),
           updated_at = clock_timestamp()
       WHERE id = $1
         AND user_id = $2
         AND expires_at > clock_timestamp()
         AND created_at + INTERVAL '8 hours'
             > clock_timestamp()
         AND last_activity_at
             + INTERVAL '30 minutes'
             > clock_timestamp()
       RETURNING id`,
      [sessionId, userId]
    );

    if (validSession.rowCount !== 1) {
      await client.query(
        `DELETE FROM auth_sessions
         WHERE id = $1
           AND user_id = $2`,
        [sessionId, userId]
      );

      await client.query("COMMIT");
      return null;
    }

    // ========================================
    // LOAD CURRENT RBAC PERMISSIONS
    // ========================================

    const access = await client.query(
      `SELECT
         r.code AS role,
         p.code AS permission
       FROM admin_user_roles ur
       JOIN roles r
         ON r.id = ur.role_id
       LEFT JOIN role_permissions rp
         ON rp.role_id = r.id
       LEFT JOIN permissions p
         ON p.id = rp.permission_id
       WHERE ur.admin_user_id = $1
       ORDER BY r.code, p.code`,
      [userId]
    );

    const roles = [
      ...new Set<string>(
        access.rows.map((row) => row.role)
      ),
    ];

    const permissions = [
      ...new Set<string>(
        access.rows
          .map((row) => row.permission)
          .filter(
            (permission) =>
              typeof permission === "string"
          )
      ),
    ];

    const principal: AdminPrincipal = {
      userId,
      sessionId,
      email: user.rows[0].email,
      displayName: user.rows[0].display_name,
      roles,
      permissions,
    };

    await client.query("COMMIT");

    return principal;

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;

  } finally {
    client.release();
  }
}

// ==========================================
// REQUIRE AUTHENTICATED ADMIN
// ==========================================

export async function requireAdmin(
  headers: Headers
): Promise<AdminPrincipal> {

  const principal = await getAdminPrincipal(headers);

  if (!principal) {
    throw new AdminAccessError(
      401,
      "Authentication required"
    );
  }

  if (principal.roles.length === 0) {
    throw new AdminAccessError(
      403,
      "No administrative role assigned"
    );
  }

  return principal;
}

// ==========================================
// REQUIRE SPECIFIC PERMISSION
// ==========================================

export async function requirePermission(
  headers: Headers,
  permission: string
): Promise<AdminPrincipal> {

  const principal = await requireAdmin(headers);

  if (!principal.permissions.includes(permission)) {
    throw new AdminAccessError(
      403,
      "Permission denied"
    );
  }

  return principal;
}
