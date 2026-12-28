import {notFound} from "next/navigation";
import {publicPathFromSegments} from "@/server/public/path";
import {renderPublicPage} from "@/components/public/PublicRender";
import {metadataForPath} from "@/server/public/seo";
export const dynamic="force-dynamic";
type Props={params:Promise<{segments:string[]}>};
export async function generateMetadata({params}:Props){const path=publicPathFromSegments((await params).segments);if(!path)notFound();return metadataForPath(path)}
export default async function Page({params}:Props){const path=publicPathFromSegments((await params).segments);if(!path)notFound();return renderPublicPage(path)}
