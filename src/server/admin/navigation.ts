/** One shared, explicit permission map. No role-name or wildcard bypass. */
export type AdminSection = {
  slug: string;
  label: string;
  icon: string;
  permission: string;
  phase?: "P8" | "P9" | "P11" | "later";
};
export type AdminNavGroup = { label: string; items: readonly AdminSection[] };

export const adminGroups: readonly AdminNavGroup[] = [
  { label: "نمای کلی", items: [
    { slug: "", label: "داشبورد", icon: "▦", permission: "dashboard.read" },
  ]},
  { label: "مدیریت کاتالوگ", items: [
    { slug: "products", label: "محصولات", icon: "▤", permission: "products.read", phase: "P8" },
    { slug: "categories", label: "دسته‌بندی‌ها", icon: "▧", permission: "categories.read", phase: "P8" },
    { slug: "brands", label: "برندها", icon: "◇", permission: "brands.read", phase: "P8" },
  ]},
  { label: "مدیریت قیمت", items: [
    { slug: "prices", label: "قیمت‌ها و ورود گروهی", icon: "◈", permission: "prices.read", phase: "P8" },
    { slug: "history", label: "تاریخچه قیمت", icon: "◷", permission: "prices.read", phase: "P8" },
  ]},
  { label: "مدیریت وب‌سایت", items: [
    { slug: "home", label: "صفحه اصلی", icon: "⌂", permission: "pages.write", phase: "P9" },
    { slug: "pages", label: "صفحات و صفحه‌ساز", icon: "▣", permission: "pages.read", phase: "P9" },
    { slug: "media", label: "کتابخانه رسانه", icon: "▧", permission: "media.read", phase: "P9" },
    { slug: "navigation", label: "مدیریت منوها", icon: "☷", permission: "navigation.manage", phase: "P9" },
    { slug: "seo", label: "مدیریت سئو", icon: "◎", permission: "seo.manage", phase: "P9" },
    { slug: "settings", label: "تنظیمات سایت", icon: "⚙", permission: "settings.manage", phase: "P11" },
  ]},
  { label: "مدیریت سیستم", items: [
    { slug: "users", label: "مدیران و دسترسی‌ها", icon: "♙", permission: "users.manage", phase: "P11" },
    { slug: "audit", label: "گزارش فعالیت‌ها", icon: "≋", permission: "audit.read", phase: "P11" },
    { slug: "backups", label: "پشتیبان‌گیری", icon: "◫", permission: "backups.manage", phase: "P11" },
  ]},
];
export const sectionPath = (slug: string) => slug ? "/admin/" + slug : "/admin";
export const getSection = (slug: string) => adminGroups.flatMap(g => g.items).find(s => s.slug === slug);
export function visibleAdminGroups(permissions: readonly string[]): AdminNavGroup[] {
  return adminGroups.map(group => ({
    ...group, items: group.items.filter(item => permissions.includes(item.permission)),
  })).filter(group => group.items.length > 0);
}
export function firstAdminPath(permissions: readonly string[]): string | null {
  const section = visibleAdminGroups(permissions)[0]?.items[0];
  return section ? sectionPath(section.slug) : null;
}
const roleNames: Record<string, string> = {
  super_admin: "مدیر کل", catalog_manager: "مدیر کاتالوگ", price_manager: "مدیر قیمت",
  content_editor: "مدیر محتوا", seo_editor: "کارشناس سئو",
};
export function displayRoles(roles: readonly string[]): string[] {
  return roles.map(role => Object.prototype.hasOwnProperty.call(roleNames, role) ? roleNames[role] : role);
}
