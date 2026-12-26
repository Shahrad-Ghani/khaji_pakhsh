import {requireAdminSection} from "@/server/admin/page-access";
import {Workspace} from "@/components/admin/cms/workspace";
export default async function Page(){const {permissions:p}=await requireAdminSection("pages.read");return <Workspace mode="pages" write={p.includes("pages.write")} seoAllowed={p.includes("seo.manage")}/>;}
