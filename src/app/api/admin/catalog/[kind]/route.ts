import { runAdminApi, parseInput, readJsonBody } from "@/server/core/http";
import { ServiceError } from "@/server/core/contracts";
import { kindSchema, listInput, categoryCreate, brandCreate, categoryUpdate, brandUpdate, removeInput } from "@/server/catalog/contracts";
import { listCatalog, createCatalog, updateCatalog, removeCatalog } from "@/server/catalog/service";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{kind:string}>};
async function kindOf(context:Context){const result=kindSchema.safeParse((await context.params).kind);if(!result.success)throw new ServiceError("NOT_FOUND");return result.data;}
export const GET=(request:Request,context:Context)=>runAdminApi(request,async()=>{
  const kind=await kindOf(context);const query=new URL(request.url).searchParams;
  return {data:await listCatalog(request.headers,kind,parseInput(listInput,{q:query.get("q")??"",page:query.get("page")??"1",mode:query.get("mode")??"items"}))};
});
export const POST=(request:Request,context:Context)=>runAdminApi(request,async ctx=>{
  const kind=await kindOf(context),body=await readJsonBody(request);
  const input=kind==="categories"?parseInput(categoryCreate,body):parseInput(brandCreate,body);
  return {data:await createCatalog(request.headers,kind,input,ctx),status:201};
});
export const PATCH=(request:Request,context:Context)=>runAdminApi(request,async ctx=>{
  const kind=await kindOf(context),body=await readJsonBody(request);
  const input=kind==="categories"?parseInput(categoryUpdate,body):parseInput(brandUpdate,body);
  return {data:await updateCatalog(request.headers,kind,input,ctx)};
});
export const DELETE=(request:Request,context:Context)=>runAdminApi(request,async ctx=>({data:await removeCatalog(request.headers,await kindOf(context),parseInput(removeInput,await readJsonBody(request)),ctx)}));
