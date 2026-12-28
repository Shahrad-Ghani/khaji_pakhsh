import type {MetadataRoute} from "next";
import {publicLocations} from "@/server/public/data";
import {siteOrigin,indexingEnabled} from "@/server/public/seo";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 if(!indexingEnabled())return [];
 const origin=siteOrigin();
 return (await publicLocations()).filter(x=>!x.canonical||x.canonical===origin+x.path).map(x=>({url:origin+x.path,lastModified:new Date(x.updated)}));
}
