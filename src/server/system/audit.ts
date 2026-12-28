import "server-only";
import {db} from "@/db/client";
import {sql} from "drizzle-orm";
import {authorizeAdminRead} from "@/server/core/admin-service";
import {ServiceError,type JsonValue} from "@/server/core/contracts";
import type {auditQuery} from "./contracts";
import type {z} from "zod";
const secret=/(password|secret|token|credential|cookie|authorization|apikey|databaseurl|connectionstring|sessionid|privatekey)/i;
function redact(v:unknown,depth=0):JsonValue{
 if(depth>10)return "…";
 if(v===null||typeof v==="boolean"||typeof v==="string")return v;
 if(typeof v==="number")return Number.isSafeInteger(v)||Number.isFinite(v)&&!Number.isInteger(v)?v:String(v);
 if(Array.isArray(v))return v.map(x=>redact(x,depth+1));
 if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).filter(([k])=>!secret.test(k.replace(/[^a-z0-9]/gi,""))).map(([k,x])=>[k,redact(x,depth+1)]));
 return null;
}
export async function auditList(headers:Headers,q:z.infer<typeof auditQuery>){
 await authorizeAdminRead(headers,["audit.read"]);
 if(q.from&&q.to&&q.from>q.to)throw new ServiceError("VALIDATION_FAILED",[{path:"from",code:"date_order"}]);
 const rows=(await db.execute(sql`SELECT a.id::text,a.action,a.entity_type entity,a.entity_id::text "entityId",COALESCE(u.display_name,'سیستم') actor,a.created_at::text stamp,a.before_data before,a.after_data after FROM audit_logs a LEFT JOIN admin_users u ON u.id=a.actor_user_id WHERE strpos(lower(a.action||' '||a.entity_type||' '||COALESCE(a.entity_id::text,'')),lower(${q.q}))>0 AND strpos(lower(COALESCE(u.display_name,'سیستم')),lower(${q.actor}))>0 AND strpos(lower(a.action),lower(${q.action}))>0 ${q.from?sql`AND a.created_at>=${q.from}::date::timestamp AT TIME ZONE 'Asia/Tehran'`:sql``} ${q.to?sql`AND a.created_at<(${q.to}::date+1)::timestamp AT TIME ZONE 'Asia/Tehran'`:sql``} ORDER BY a.id DESC LIMIT 51 OFFSET ${(q.page-1)*50}`)).rows;
 return {items:rows.slice(0,50).map(r=>({id:String(r.id),action:String(r.action),entity:String(r.entity),entityId:r.entityId===null?null:String(r.entityId),actor:String(r.actor),stamp:String(r.stamp),before:redact(r.before),after:redact(r.after)})),more:rows.length>50};
}
