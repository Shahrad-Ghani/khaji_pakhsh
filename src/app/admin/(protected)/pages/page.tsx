import {requireAdminSection} from "@/server/admin/page-access";
import {Workspace} from "@/components/admin/cms/workspace";
export default async function Page({searchParams}:{searchParams:Promise<{open?:string}>}){const {permissions:p}=await requireAdminSection("pages.read");return <Workspace mode="pages" initialPage={(await searchParams).open} write={p.includes("pages.write")} seoAllowed={p.includes("seo.manage")}/>;}
