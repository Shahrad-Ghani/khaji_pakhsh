import {runAdminApi,parseInput,readJsonBody} from "@/server/core/http";
import {upload,batch} from "@/server/pricing/contracts";
import {preview,apply,loadBatch,batches} from "@/server/pricing/imports";
import {z} from "zod";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const POST=(r:Request)=>runAdminApi(r,async ctx=>({status:201,data:await preview(r.headers,parseInput(upload,await readJsonBody(r,750000)),ctx)}));
export const PUT=(r:Request)=>runAdminApi(r,async ctx=>({data:await apply(r.headers,parseInput(batch,await readJsonBody(r)).id,ctx)}));
export const GET=(r:Request)=>runAdminApi(r,async()=>{const q=new URL(r.url).searchParams;return {data:q.has("id")?await loadBatch(r.headers,parseInput(batch,{id:q.get("id")}).id):await batches(r.headers,parseInput(z.enum(["product_create","price_update"]),q.get("mode")))};});
