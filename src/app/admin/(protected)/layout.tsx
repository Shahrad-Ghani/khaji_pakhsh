import { requireAdminPage } from "@/server/admin/page-access";
import { displayRoles, visibleAdminGroups } from "@/server/admin/navigation";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();
  // Only UI-safe fields, never sessionId, tokens, full principal or credentials.
  return <AdminShell displayName={admin.displayName} roles={displayRoles(admin.roles)}
    groups={visibleAdminGroups(admin.permissions)}>{children}</AdminShell>;
}
