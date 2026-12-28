import {renderPublicPage} from "@/components/public/PublicRender";
import {metadataForPath} from "@/server/public/seo";
export const dynamic="force-dynamic";
export const generateMetadata=()=>metadataForPath("/contact");
export default async function Page(){return renderPublicPage("/contact")}
