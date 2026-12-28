import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {requireAdminSection} from "@/server/admin/page-access";
import {detail,previewPrice} from "@/server/cms/service";
import {publicSite} from "@/server/public/data";
import {renderPage} from "@/components/public/PublicRender";
import {id} from "@/server/cms/contracts";
import type {PublicPage} from "@/server/public/contracts";
export default async function Page({params}:{params:Promise<{page:string;revision:string}>}){
 const principal=await requireAdminSection("pages.read");const p=await params;if(!id.safeParse(p.page).success||!id.safeParse(p.revision).success)notFound();
 const h=await headers();const result=await detail(h,p.page,p.revision);const r=result.revision;if(!r)notFound();
 const site=await publicSite();
 const body={...r.body},page:PublicPage={id:p.page,revision:r.id,type:result.page.type,path:r.path??"/",body,seo:r.seo,updated:r.stamp};
 const prices=principal.permissions.includes("pages.price_table.preview")?await previewPrice(h,p.page,p.revision):null;
 return <><aside style={{padding:12,background:"#f4f0df",textAlign:"center"}}>پیش‌نمایش خصوصی نسخه ذخیره‌شده — منتشر نشده است. <a href={"/admin/pages?open="+p.page}>بازگشت به ویرایش</a></aside>{await renderPage(page,site,[],[],"",{media:principal.permissions.includes("media.read"),prices:prices as NonNullable<Parameters<typeof renderPage>[5]>["prices"]})}</>;
}
