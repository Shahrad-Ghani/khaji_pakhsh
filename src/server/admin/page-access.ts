import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { getAdminPrincipal, type AdminPrincipal } from "@/lib/admin-access";
import { firstAdminPath } from "./navigation";

/** Request-scoped React cache, never a cross-request/session cache. */
export const currentPageAdmin = cache(async () => {
  // Next development RSC diagnostics can serialize request headers into debug
  // Flight payloads. Do not process real admin cookies in a development render.
  if (process.env.NODE_ENV !== "production") redirect("/admin/dev-mode");
  return getAdminPrincipal(await headers());
});

export async function requireAdminPage(): Promise<AdminPrincipal> {
  const principal = await currentPageAdmin();
  if (!principal) redirect("/admin/login");
  if (principal.roles.length === 0 || !firstAdminPath(principal.permissions)) redirect("/admin/access-denied");
  return principal;
}

/** Each protected page must invoke this, not rely on its layout alone. */
export async function requireAdminSection(permission: string): Promise<AdminPrincipal> {
  const principal = await requireAdminPage();
  if (!principal.permissions.includes(permission)) notFound();
  return principal;
}
