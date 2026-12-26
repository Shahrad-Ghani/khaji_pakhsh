import {z} from "zod";
import {runAdminApi,parseInput,readJsonBody} from "@/server/core/http";
import {listQuery,menuCode,siteActions} from "@/server/cms/contracts";
import {changeSite,getSite,siteLookup} from "@/server/cms/site";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const POST=(r:Request)=>runAdminApi(r,async ctx=>({data:await changeSite(r.headers,parseInput(siteActions,await readJsonBody(r)),ctx)}));
export const GET=(r:Request)=>runAdminApi(r,async()=>{
 const q=new URL(r.url).searchParams;
 if(q.has("lookup"))return {data:await siteLookup(r.headers,parseInput(z.enum(["target","image"]),q.get("lookup")),parseInput(z.string().max(100),q.get("q")??""))};
 const kind=parseInput(z.enum(["navigation","redirects","settings"]),q.get("kind"));
 const page=parseInput(listQuery,{q:q.get("q")??"",page:q.get("page")??"1"});
 return {data:await getSite(r.headers,kind,parseInput(menuCode,q.get("menu")??"header"),page.page,page.q)};
});
