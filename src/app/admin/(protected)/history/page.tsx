import {requireAdminSection} from "@/server/admin/page-access";
import {History} from "@/components/admin/pricing/history";
export default async function Page(){const {permissions:p}=await requireAdminSection("prices.read");return <History categories={p.includes("categories.read")} brands={p.includes("brands.read")} write={p.includes("products.read")&&p.includes("prices.write")}/>;}
