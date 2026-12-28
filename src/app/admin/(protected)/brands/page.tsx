import { requireAdminSection } from "@/server/admin/page-access";
import { CatalogManager } from "@/components/admin/catalog/catalog-manager";
export default async function CatalogPage(){
  const principal=await requireAdminSection("brands.read");
  return <CatalogManager kind="brands" canWrite={principal.permissions.includes("brands.write")} canMedia={principal.permissions.includes("media.read")} canPages={principal.permissions.includes("pages.read")}/>;
}
