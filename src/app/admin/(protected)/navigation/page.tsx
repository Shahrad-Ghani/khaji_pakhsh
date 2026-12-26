import {requireAdminSection} from "@/server/admin/page-access";
import {NavigationManager} from "@/components/admin/cms/site-manager";
export default async function Page(){const {permissions:p}=await requireAdminSection("navigation.manage");return <NavigationManager />;}
