import "server-only";
import type {Metadata} from "next";
import {publicPage,publicSite} from "./data";
import {mediaUrl} from "./contracts";
export function siteOrigin(){
 const raw=process.env.KHAJI_PUBLIC_SITE_URL||"http://localhost:3000";
 const u=new URL(raw);
 if(!["https:","http:"].includes(u.protocol)||u.username||u.password||u.pathname!=="/"||u.search||u.hash)throw new Error("Invalid KHAJI_PUBLIC_SITE_URL");
 return u.origin;
}
export function indexingEnabled(){return process.env.KHAJI_PUBLIC_INDEXING==="1"&&siteOrigin().startsWith("https://");}
export async function metadataForPath(path:string):Promise<Metadata>{
 const p=await publicPage(path);
 if(!p)return {title:"صفحه یافت نشد",robots:{index:false,follow:false}};
 const {settings}=await publicSite(),s=p.seo,origin=siteOrigin();
 const title=s.seoTitle||p.body.title+" | "+settings.siteName;
 const description=s.description||undefined;
 return {title,description,alternates:{canonical:s.canonical||origin+p.path},robots:{index:indexingEnabled()&&s.index,follow:indexingEnabled()&&s.follow},openGraph:{title:s.ogTitle||title,description:s.ogDescription||description,url:origin+p.path,siteName:settings.siteName,locale:"fa_IR",type:p.type==="article"?"article":"website",images:s.ogImage?[{url:origin+mediaUrl(s.ogImage),alt:s.ogAlt}]:p.body.media.featured?[{url:origin+mediaUrl(p.body.media.featured.mediaId),alt:p.body.media.featured.alt}]:undefined}};
}
