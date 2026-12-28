import {z} from "zod";
import {runAdminApi,parseInput,readJsonBody} from "@/server/core/http";
import {listUsers,changeUser} from "@/server/system/users";
import {auditList} from "@/server/system/audit";
import {auditQuery,userAction,backupAction} from "@/server/system/contracts";
import {listBackups,backupCommand} from "@/server/system/backups";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const GET=(r:Request)=>runAdminApi(r,async()=>{const q=new URL(r.url).searchParams;const kind=parseInput(z.enum(["users","audit","backups"]),q.get("kind"));q.delete("kind");
 if(kind==="users"){const v=parseInput(z.strictObject({q:z.string().max(100).default(""),page:z.coerce.number().int().min(1).max(100000).default(1)}),Object.fromEntries(q));return {data:await listUsers(r.headers,v.q,v.page)};}
 if(kind==="audit")return {data:await auditList(r.headers,parseInput(auditQuery,Object.fromEntries(q)))};
 return {data:await listBackups(r.headers)};
});
export const POST=(r:Request)=>runAdminApi(r,async ctx=>{const kind=parseInput(z.enum(["users","backups"]),new URL(r.url).searchParams.get("kind"));const data=await readJsonBody(r);return {data:kind==="users"?await changeUser(r.headers,parseInput(userAction,data),ctx):await backupCommand(r.headers,parseInput(backupAction,data),ctx)};});
