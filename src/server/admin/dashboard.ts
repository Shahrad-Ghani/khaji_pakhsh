import "server-only";
import { pool } from "@/db/client";
import type { AdminPrincipal } from "@/lib/admin-access";
import { assertAllPermissions } from "@/server/core/contracts";

export type DashboardMetric = { key: string; title: string; value: string; hint: string; icon: string };
export type DashboardActivity = { action: string; entityType: string; createdAt: string };
export type DashboardData = { metrics: DashboardMetric[]; activities: DashboardActivity[] | null };

const numberFa = (decimal: string) => new Intl.NumberFormat("fa-IR").format(BigInt(decimal));

/** Internal server-only read. Caller is the per-page authorized server component.
 * Never accept a principal from a client or expose audit snapshots here.
 */
export async function readAdminDashboard(principal: AdminPrincipal): Promise<DashboardData> {
  assertAllPermissions(principal.permissions, ["dashboard.read"]);
  const metrics: DashboardMetric[] = [];
  const can = (permission: string) => principal.permissions.includes(permission);
  if (can("products.read")) {
    const { rows } = await pool.query(
      "SELECT count(*)::text AS total, count(*) FILTER(WHERE is_active)::text AS active, count(*) FILTER(WHERE NOT is_active)::text AS inactive FROM public.products"
    );
    metrics.push(
      { key: "products", title: "کل محصولات", value: numberFa(rows[0].total), hint: "رکوردهای موجود در بانک کالا", icon: "▤" },
      { key: "active", title: "محصولات فعال", value: numberFa(rows[0].active), hint: numberFa(rows[0].inactive) + " محصول غیرفعال", icon: "✓" },
    );
    if (can("prices.read")) {
      const result = await pool.query("SELECT count(*)::text AS total FROM public.products p LEFT JOIN public.product_prices pp ON pp.product_id=p.id WHERE p.is_active AND pp.product_id IS NULL");
      metrics.push({ key: "unpriced", title: "فعال بدون قیمت", value: numberFa(result.rows[0].total), hint: "نمایش عمومی با عبارت استعلام قیمت", icon: "◷" });
    }
  }
  if (can("pages.read")) {
    const { rows } = await pool.query("SELECT count(DISTINCT page_content_item_id) FILTER(WHERE revision_status='published')::text AS published, count(DISTINCT page_content_item_id) FILTER(WHERE revision_status='draft')::text AS drafts FROM public.page_revisions");
    metrics.push({ key: "published", title: "صفحات منتشرشده", value: numberFa(rows[0].published), hint: numberFa(rows[0].drafts) + " صفحه دارای پیش‌نویس", icon: "▣" });
  }
  let activities: DashboardActivity[] | null = null;
  if (can("audit.read")) {
    const { rows } = await pool.query("SELECT action, entity_type, created_at::text FROM public.audit_logs ORDER BY created_at DESC, id DESC LIMIT 4");
    activities = rows.map(row => ({ action: String(row.action), entityType: String(row.entity_type), createdAt: new Date(row.created_at).toISOString() }));
  }
  return { metrics, activities };
}
