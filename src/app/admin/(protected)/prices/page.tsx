import {requireAdminSection} from "@/server/admin/page-access";
import {Prices} from "@/components/admin/pricing/prices";
export default async function Page(){const {permissions:p}=await requireAdminSection("prices.read");return <Prices readProducts={p.includes("products.read")} write={p.includes("products.read")&&p.includes("prices.write")} canImport={p.includes("products.read")&&p.includes("prices.write")&&p.includes("prices.import")}/>;}
