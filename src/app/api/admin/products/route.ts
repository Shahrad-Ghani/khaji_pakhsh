import {runAdminApi,parseInput,readJsonBody} from "@/server/core/http";
import {create,edit,status,query} from "@/server/products/contracts";
import {add,update,toggle,list} from "@/server/products/service";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const GET=(r:Request)=>runAdminApi(r,async()=>({data:await list(r.headers,parseInput(query,Object.fromEntries(new URL(r.url).searchParams)))}));
export const POST=(r:Request)=>runAdminApi(r,async ctx=>({status:201,data:await add(r.headers,parseInput(create,await readJsonBody(r)),ctx)}));
export const PATCH=(r:Request)=>runAdminApi(r,async ctx=>({data:await update(r.headers,parseInput(edit,await readJsonBody(r)),ctx)}));
export const PUT=(r:Request)=>runAdminApi(r,async ctx=>({data:await toggle(r.headers,parseInput(status,await readJsonBody(r)),ctx)}));
