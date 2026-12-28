import {NextResponse,type NextRequest} from "next/server";
import {pool} from "@/db/client";
import {pathSchema} from "@/server/cms/contracts";
export async function middleware(req:NextRequest){
 if(req.method!=="GET"&&req.method!=="HEAD")return NextResponse.next();
 let path:string;try{path=decodeURIComponent(req.nextUrl.pathname);}catch{return new NextResponse(null,{status:404});}
 if(/%2f|%5c/i.test(req.nextUrl.pathname)||path.includes("%"))return new NextResponse(null,{status:404});
 if(!pathSchema.safeParse(path).success)return NextResponse.next();
 const r=(await pool.query(`SELECT s.target_path target,s.status_code code FROM seo_redirects s JOIN content_items c ON lower(c.canonical_path)=lower(s.target_path) JOIN pages p ON p.content_item_id=c.id JOIN page_revisions r ON r.page_content_item_id=c.id WHERE lower(s.source_path)=lower($1) AND c.status='published' AND r.revision_status='published' AND r.canonical_path=c.canonical_path LIMIT 1`,[path])).rows[0];
 if(r&&[301,308].includes(r.code)&&pathSchema.safeParse(r.target).success&&r.target.toLowerCase()!==path.toLowerCase()){
  return new NextResponse(null,{status:r.code,headers:{Location:new URL(encodeURI(r.target),req.url).href,"Cache-Control":"no-store"}});
 }
 const c=(await pool.query(`SELECT c.status,c.removed_http_status,c.canonical_path FROM content_items c JOIN pages p ON p.content_item_id=c.id WHERE lower(c.canonical_path)=lower($1)`,[path])).rows[0];
 if(c?.status==="published"&&c.canonical_path!==path&&pathSchema.safeParse(c.canonical_path).success)return new NextResponse(null,{status:308,headers:{Location:new URL(encodeURI(c.canonical_path),req.url).href,"Cache-Control":"no-store"}});
 if(c&&["unpublished","deleted"].includes(c.status)&&c.removed_http_status===410)return new NextResponse('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>صفحه حذف شده</title><body><main><h1>این صفحه دیگر در دسترس نیست</h1><a href="/">بازگشت به صفحه اصلی</a></main></body></html>',{status:410,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
 return NextResponse.next();
}
export const config={runtime:"nodejs",matcher:["/((?!admin(?:/|$)|api(?:/|$)|_next(?:/|$)|images(?:/|$)|fonts(?:/|$)|.*\\.).*)"]};
