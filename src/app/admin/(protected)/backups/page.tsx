import {requireAdminSection} from "@/server/admin/page-access";
import {Backups} from "@/components/admin/system/system";
export default async function Page(){await requireAdminSection("backups.manage");return <Backups/>;}
