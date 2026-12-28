import "server-only";
import {db} from "@/db/client";
import {sql} from "drizzle-orm";
import argon2 from "argon2";
import {createHash} from "node:crypto";
import {authorizeAdminRead,runAdminMutation,type ServiceTransaction} from "@/server/core/admin-service";
import {ServiceError} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import type {UserAction} from "./contracts";
type DB=ServiceTransaction|typeof db;
const selector=sql`SELECT u.id::text,u.email,u.display_name name,u.is_active active,u.updated_at::text stamp,ARRAY(SELECT r.code FROM admin_user_roles a JOIN roles r ON r.id=a.role_id WHERE a.admin_user_id=u.id ORDER BY r.code) roles FROM admin_users u`;
function dto(r:Record<string,unknown>){const data={id:String(r.id),email:String(r.email),name:String(r.name),active:r.active===true,roles:r.roles as string[]};return {...data,version:createHash("sha256").update(JSON.stringify([data,r.stamp])).digest("hex")};}
async function find(tx:DB,id:string){const r=(await tx.execute(sql`${selector} WHERE u.id=${id}`)).rows[0];if(!r)throw new ServiceError("NOT_FOUND");return dto(r);}
const invalid=(code:string,path="roles")=>new ServiceError("VALIDATION_FAILED",[{path,code}]);
export async function listUsers(headers:Headers,q:string,page:number){
 const actor=await authorizeAdminRead(headers,["users.manage"]);
 const rows=(await db.execute(sql`${selector} WHERE strpos(lower(u.email||' '||u.display_name),lower(${q}))>0 ORDER BY u.id LIMIT 26 OFFSET ${(page-1)*25}`)).rows;
 const roles=(await db.execute(sql`SELECT r.code,r.label_fa label,ARRAY(SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=r.id ORDER BY p.code) permissions FROM roles r ORDER BY r.id`)).rows.map(x=>({code:String(x.code),label:String(x.label),permissions:x.permissions as string[]}));
 return {items:rows.slice(0,25).map(dto),more:rows.length>25,roles:roles.filter(x=>x.permissions.every(p=>actor.permissions.includes(p))),actor:actor.userId};
}
async function grants(tx:ServiceTransaction,actor:string,roles:string[]){
 const chosen=(await tx.execute(sql`SELECT r.id::text,r.code,ARRAY(SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=r.id) permissions FROM roles r WHERE r.code IN (${sql.join(roles.map(v=>sql`${v}`),sql`,`)}) FOR SHARE`)).rows;
 const current=(await tx.execute(sql`SELECT p.code FROM admin_user_roles a JOIN role_permissions rp ON rp.role_id=a.role_id JOIN permissions p ON p.id=rp.permission_id WHERE a.admin_user_id=${actor}`)).rows.map(r=>String(r.code));
 if(chosen.length!==roles.length||chosen.some(x=>!(x.permissions as string[]).every(p=>current.includes(p))))throw new ServiceError("FORBIDDEN");
 return chosen.map(x=>String(x.id));
}
async function replaceRoles(tx:ServiceTransaction,id:string,roles:string[]){
 await tx.execute(sql`DELETE FROM admin_user_roles WHERE admin_user_id=${id}`);
 await tx.execute(sql`INSERT INTO admin_user_roles(admin_user_id,role_id) VALUES ${sql.join(roles.map(r=>sql`(${id},${r})`),sql`,`)}`);
}
export async function changeUser(headers:Headers,v:UserAction,ctx:ApiContext){
 await authorizeAdminRead(headers,["users.manage"]);
 const hash="password" in v?await argon2.hash(v.password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1}):null;
 return runAdminMutation(headers,["users.manage"],ctx,async(tx,actor)=>{
 await tx.execute(sql`SELECT pg_advisory_xact_lock(20261228,1101)`);
 if(v.action==="create"){
 const assigned=await grants(tx,actor.userId,v.roles);
 if((await tx.execute(sql`SELECT 1 FROM admin_users WHERE lower(email)=${v.email}`)).rows.length)throw invalid("duplicate_email","email");
 const id=String((await tx.execute(sql`INSERT INTO admin_users(email,display_name,email_verified,is_active) VALUES(${v.email},${v.name},false,true) RETURNING id::text`)).rows[0].id);
 await tx.execute(sql`INSERT INTO auth_accounts(account_id,provider_id,user_id,password) VALUES(${id},'credential',${id},${hash})`);
 await replaceRoles(tx,id,assigned);
 return {value:{id},audit:[{entityType:"admin_user",entityId:id,action:"admin.create",after:{name:v.name,email:v.email,roles:v.roles,active:true}}]};
 }
 // Never allow a delegated operator to mutate a manager outside their own grant set.
 await tx.execute(sql`SELECT id FROM admin_users WHERE id=${v.id} FOR UPDATE`);
 const old=await find(tx,v.id);if(old.version!==v.version)throw invalid("stale_version","version");
 if(old.roles.length)await grants(tx,actor.userId,old.roles);
 const {version,...before}=old;
 if(v.action==="update"){
 if(v.id===actor.userId&&(!v.active||JSON.stringify([...v.roles].sort())!==JSON.stringify([...old.roles].sort())))throw invalid("self_lockout");
 const assigned=await grants(tx,actor.userId,v.roles);
 if(old.active&&old.roles.includes("super_admin")&&(!v.active||!v.roles.includes("super_admin"))){
 const other=(await tx.execute(sql`SELECT 1 FROM admin_users u JOIN admin_user_roles a ON u.id=a.admin_user_id JOIN roles r ON r.id=a.role_id WHERE u.is_active AND r.code='super_admin' AND u.id<>${v.id} LIMIT 1`)).rows;
 if(!other.length)throw invalid("last_admin");
 }
 await tx.execute(sql`UPDATE admin_users SET display_name=${v.name},is_active=${v.active} WHERE id=${v.id}`);
 if(JSON.stringify([...v.roles].sort())!==JSON.stringify([...old.roles].sort()))await replaceRoles(tx,v.id,assigned);
 if(!v.active)await tx.execute(sql`DELETE FROM auth_sessions WHERE user_id=${v.id}`);
 return {value:{id:v.id},audit:[{entityType:"admin_user",entityId:v.id,action:"admin.update",before,after:{name:v.name,active:v.active,roles:v.roles}}]};
 }
 if(v.action==="reset"){
 await tx.execute(sql`INSERT INTO auth_accounts(account_id,provider_id,user_id,password) VALUES(${v.id},'credential',${v.id},${hash}) ON CONFLICT(provider_id,account_id) DO UPDATE SET password=excluded.password,updated_at=now()`);
 await tx.execute(sql`UPDATE admin_users SET updated_at=clock_timestamp() WHERE id=${v.id}`);
 }
 await tx.execute(sql`DELETE FROM auth_sessions WHERE user_id=${v.id}`);
 return {value:{id:v.id},audit:[{entityType:"admin_user",entityId:v.id,action:v.action==="reset"?"admin.reset":"admin.revoke",after:{sessionsRevoked:true}}]};
 });
}
