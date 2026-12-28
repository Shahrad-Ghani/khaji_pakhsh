import {requireAdminSection} from "@/server/admin/page-access";
import {Products} from "@/components/admin/products/products";
import {ImportPanel} from "@/components/admin/pricing/import-panel";
export default async function Page({searchParams}:{searchParams:Promise<{active?:string;priced?:string}>}){
 const {permissions:p}=await requireAdminSection("products.read");
 const canImport=p.includes("products.write")&&p.includes("products.import")&&p.includes("categories.read");
 const params=await searchParams;return <Products initialActive={params.active} initialPriced={p.includes("prices.read")?params.priced:undefined} write={p.includes("products.write")} initial={p.includes("prices.create_initial")} replace={p.includes("prices.read")&&p.includes("prices.write")} categories={p.includes("categories.read")} brands={p.includes("brands.read")}>{canImport&&<ImportPanel mode="product_create" brands={p.includes("brands.read")} initial={p.includes("prices.create_initial")}/>}</Products>;
}
