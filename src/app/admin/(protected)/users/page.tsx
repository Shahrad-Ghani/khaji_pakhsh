import {requireAdminSection} from "@/server/admin/page-access";
import {Users} from "@/components/admin/system/system";
export default async function Page(){await requireAdminSection("users.manage");return <Users/>;}
