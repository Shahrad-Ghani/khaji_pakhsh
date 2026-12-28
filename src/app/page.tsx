import {renderPublicPage} from "@/components/public/PublicRender";
import {metadataForPath} from "@/server/public/seo";
export const dynamic="force-dynamic";
export const generateMetadata=()=>metadataForPath("/");
export default async function Page({searchParams}:{searchParams:Promise<{q?:string|string[]}>}){
 const q=(await searchParams).q;
 return renderPublicPage("/",typeof q==="string"?q.slice(0,100):"");
}
