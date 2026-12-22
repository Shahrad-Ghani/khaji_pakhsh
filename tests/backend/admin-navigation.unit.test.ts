import test from "node:test";
import assert from "node:assert/strict";
import { adminGroups, visibleAdminGroups, firstAdminPath, getSection, sectionPath, displayRoles } from "../../src/server/admin/navigation";

test("admin navigation uses exact permission codes, not role names or wildcard", () => {
  const groups = visibleAdminGroups(["dashboard.read", "products.read"]);
  assert.deepEqual(groups.flatMap(g => g.items.map(i => i.slug)), ["", "products"]);
  assert.equal(visibleAdminGroups(["super_admin", "*"]).length, 0);
  assert.equal(firstAdminPath([]), null);
  assert.equal(firstAdminPath(["products.read"]), "/admin/products");
  assert.equal(firstAdminPath(["dashboard.read", "products.read"]), "/admin");
});

test("all menu items use unique canonical paths and their route guards share the map", () => {
  const items = adminGroups.flatMap(g => g.items);
  assert.equal(new Set(items.map(i => sectionPath(i.slug))).size, items.length);
  for (const item of items) {
    assert.equal(getSection(item.slug)?.permission, item.permission);
    assert.ok(visibleAdminGroups([item.permission]).flatMap(g => g.items).some(i => i.slug === item.slug));
  }
  assert.equal(getSection("unknown"), undefined);
  assert.equal(getSection("users")?.permission, "users.manage");
  assert.equal(getSection("seo")?.permission, "seo.manage");
  assert.equal(getSection("home")?.permission, "pages.write");
});
test("role labels are presentation only", () => {
  assert.deepEqual(displayRoles(["super_admin","catalog_manager"]),["مدیر کل","مدیر کاتالوگ"]);
  assert.deepEqual(displayRoles(["toString"]),["toString"]);
});
