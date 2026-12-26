import {z} from "zod";
import {runAdminApi,parseInput,readJsonBody} from "@/server/core/http";
import {id,pagesQuery,lookType,mutations} from "@/server/cms/contracts";
import {mutate,listPages,detail,previewPrice,lookup} from "@/server/cms/service";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const POST=(r:Request)=>runAdminApi(r,async ctx=>({data:await mutate(r.headers,parseInput(mutations,await readJsonBody(r,450000)),ctx)}));
export const GET=(r:Request)=>runAdminApi(r,async()=>{
 const q=new URL(r.url).searchParams;
 if(q.has("lookup"))return {data:await lookup(r.headers,parseInput(lookType,q.get("lookup")),parseInput(z.string().max(100),q.get("q")??""))};
 if(q.has("preview"))return {data:await previewPrice(r.headers,parseInput(id,q.get("page")),parseInput(id,q.get("revision")))};
 if(q.has("pageId"))return {data:await detail(r.headers,parseInput(id,q.get("pageId")),parseInput(id.nullable(),q.get("revision")))};
 return {data:await listPages(r.headers,parseInput(pagesQuery,{q:q.get("q")??"",page:q.get("page")??"1",type:q.get("type")??"",status:q.get("status")??"",category:q.get("category")??"",author:q.get("author")??"",sort:q.get("sort")??"recent"}),q.get("fixed")==="home")};
});
