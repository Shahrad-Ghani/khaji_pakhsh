import { requireAdminSection } from "@/server/admin/page-access";
import { CatalogManager } from "@/components/admin/catalog/catalog-manager";
export default async function CatalogPage(){
  const principal=await requireAdminSection("categories.read");
  return <CatalogManager kind="categories" canWrite={principal.permissions.includes("categories.write")} canMedia={principal.permissions.includes("media.read")} canPages={principal.permissions.includes("pages.read")}/>;
}
