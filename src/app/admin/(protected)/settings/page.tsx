import {requireAdminSection} from "@/server/admin/page-access";
import {SettingsManager} from "@/components/admin/cms/site-manager";
export default async function Page(){const {permissions:p}=await requireAdminSection("settings.manage");return <SettingsManager canMedia={p.includes("media.read")}/>;}
