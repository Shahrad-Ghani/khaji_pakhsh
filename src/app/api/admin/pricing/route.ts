import {runAdminApi,parseInput,readJsonBody} from "@/server/core/http";
import {manual,rollback,page} from "@/server/pricing/contracts";
import {change,listHistory} from "@/server/pricing/service";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const GET=(r:Request)=>runAdminApi(r,async()=>({data:await listHistory(r.headers,parseInput(page,Object.fromEntries(new URL(r.url).searchParams)))}));
export const PATCH=(r:Request)=>runAdminApi(r,async ctx=>({data:await change(r.headers,parseInput(manual,await readJsonBody(r)),ctx)}));
export const POST=(r:Request)=>runAdminApi(r,async ctx=>({data:await change(r.headers,parseInput(rollback,await readJsonBody(r)),ctx)}));
