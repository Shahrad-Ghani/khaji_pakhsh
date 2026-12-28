import {requireAdminSection} from "@/server/admin/page-access";
import {Audit} from "@/components/admin/system/system";
export default async function Page(){await requireAdminSection("audit.read");return <Audit/>;}
