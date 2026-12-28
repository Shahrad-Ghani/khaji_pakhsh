import {notFound} from "next/navigation";
import {publicPathFromSegments} from "@/server/public/path";
import {renderPublicPage} from "@/components/public/PublicRender";
import {metadataForPath} from "@/server/public/seo";
export const dynamic="force-dynamic";
type Props={params:Promise<{slug:string}>};
export async function generateMetadata({params}:Props){const path=publicPathFromSegments(["categories",(await params).slug]);if(!path)notFound();return metadataForPath(path)}
export default async function Page({params}:Props){const path=publicPathFromSegments(["categories",(await params).slug]);if(!path)notFound();return renderPublicPage(path)}
