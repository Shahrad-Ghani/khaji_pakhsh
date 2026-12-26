import {requireAdminSection} from "@/server/admin/page-access";
import {MediaLibrary} from "@/components/admin/cms/media-library";
export default async function Page(){const {permissions:p}=await requireAdminSection("media.read");return <MediaLibrary write={p.includes("media.manage")}/>;}
