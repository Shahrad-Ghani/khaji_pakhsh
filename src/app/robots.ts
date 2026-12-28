import type {MetadataRoute} from "next";
import {siteOrigin,indexingEnabled} from "@/server/public/seo";
export const dynamic="force-dynamic";
export default function robots():MetadataRoute.Robots{
 return indexingEnabled()?{rules:{userAgent:"*",allow:"/",disallow:["/admin","/api/admin","/api/auth"]},sitemap:siteOrigin()+"/sitemap.xml"}:{rules:{userAgent:"*",disallow:"/"}};
}
