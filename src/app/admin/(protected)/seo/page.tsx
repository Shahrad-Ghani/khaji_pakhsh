import {requireAdminSection} from "@/server/admin/page-access";
import {SeoManager} from "@/components/admin/cms/site-manager";
export default async function Page(){const {permissions:p}=await requireAdminSection("seo.manage");return <SeoManager canPages={p.includes("pages.read")}/>;}
