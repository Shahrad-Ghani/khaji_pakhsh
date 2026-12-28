import "server-only";
import {pool} from "@/db/client";
import {authorizeAdminRead,runAdminMutation} from "@/server/core/admin-service";
import {ServiceError} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import type {backupAction} from "./contracts";
import type {z} from "zod";
import {createHash,randomUUID} from "node:crypto";
import {createReadStream,createWriteStream} from "node:fs";
import {mkdir,realpath,readdir,lstat,readFile,writeFile,copyFile,rename,rm} from "node:fs/promises";
import {execFile,spawn} from "node:child_process";
import {pipeline} from "node:stream/promises";
import {promisify} from "node:util";
import path from "node:path";
import {homedir} from "node:os";
const execute=promisify(execFile);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const objectKey=/^(cms-media|private-import)\/([a-f0-9-]{36}\.(?:webp|xlsx))$/i;
const error=(code:string)=>new ServiceError("VALIDATION_FAILED",[{path:"backup",code}]);
type Entry={name:string;sha:string;bytes:number};
type Manifest={id:string;created:string;verified:string|null;objects:Entry[];migrationCount:number};
const inside=(child:string,parent:string)=>{const d=path.relative(parent,child);return !d||(!d.startsWith(".."+path.sep)&&d!==".."&&!path.isAbsolute(d));};
async function directory(){
 const configured=process.env.KHAJI_BACKUP_DIR;
 if(!configured||!path.isAbsolute(configured))throw error("backup_config");
 const dir=path.resolve(configured);if(inside(dir,process.cwd()))throw error("backup_config");
 await mkdir(dir,{recursive:true,mode:0o700});const actual=await realpath(dir);
 if(inside(actual,await realpath(process.cwd())))throw error("backup_config");
 if(process.platform!=="win32"&&((await lstat(actual)).mode&0o077)!==0)throw error("backup_config");
 return actual;
}
async function inspect(file:string,name:string):Promise<Entry>{
 const st=await lstat(file);if(!st.isFile()||!Number.isSafeInteger(st.size))throw error("backup_failed");
 const hash=createHash("sha256");for await(const chunk of createReadStream(file))hash.update(chunk);return {name,sha:hash.digest("hex"),bytes:st.size};
}
function env(){
 const u=new URL(process.env.DATABASE_URL??"");if(!["postgres:","postgresql:"].includes(u.protocol))throw error("backup_config");
 const e={NODE_ENV:process.env.NODE_ENV,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,LD_LIBRARY_PATH:process.env.LD_LIBRARY_PATH,HOME:process.env.HOME};
 return {...e,PGHOST:u.hostname,PGPORT:u.port||"5432",PGDATABASE:decodeURIComponent(u.pathname.slice(1)),PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGSSLMODE:u.searchParams.get("sslmode")||"prefer"};
}
const pgDump=()=>process.env.KHAJI_PG_DUMP||"pg_dump";
const pgRestore=()=>process.env.KHAJI_PG_RESTORE||"pg_restore";
async function pg(file:string,args:string[],withDatabase=false){await execute(file,args,{timeout:10*60*1000,maxBuffer:16*1024*1024,windowsHide:true,env:withDatabase?env():{NODE_ENV:process.env.NODE_ENV,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot}});}
async function dockerTarget(){
 const container=process.env.KHAJI_BACKUP_DOCKER_CONTAINER;if(!container)return null;
 if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$/.test(container))throw error("backup_config");
 const e=env();if(e.PGHOST!=="127.0.0.1")throw error("backup_config");
 const result=await execute("docker",["inspect","--type","container","--format","{{json .NetworkSettings.Ports}}",container],{timeout:10000,windowsHide:true});
 const binding=JSON.parse(result.stdout)["5432/tcp"];if(!Array.isArray(binding)||binding.length!==1||binding[0].HostIp!=="127.0.0.1"||binding[0].HostPort!==e.PGPORT)throw error("backup_config");
 return {container,user:e.PGUSER,database:e.PGDATABASE};
}
async function dockerStream(args:string[],file:string,read:boolean){
 const child=spawn("docker",args,{stdio:[read?"pipe":"ignore",read?"ignore":"pipe","ignore"],windowsHide:true});
 const done=new Promise<void>((resolve,reject)=>{child.once("error",reject);child.once("close",code=>code===0?resolve():reject(error("backup_failed")));});
 const timeout=setTimeout(()=>child.kill(),10*60*1000);
 try{await Promise.all([done,read?pipeline(createReadStream(file),child.stdin!):pipeline(child.stdout!,createWriteStream(file,{flags:"wx",mode:0o600}))]);}finally{clearTimeout(timeout);if(child.exitCode===null)child.kill();}
}
async function dumpTo(file:string,snapshot:string){
 const d=await dockerTarget();if(d){await dockerStream(["exec",d.container,"pg_dump","--no-password","--format=custom","--snapshot="+snapshot,"--username="+d.user,"--dbname="+d.database],file,false);return;}
 await pg(pgDump(),["--no-password","--format=custom","--snapshot="+snapshot,"--file="+file],true);
}
async function checkDump(file:string){
 const d=await dockerTarget();if(d){await dockerStream(["exec","-i",d.container,"pg_restore","--list"],file,true);return;}
 await pg(pgRestore(),["--list",file]);
}
function validEntry(x:Entry){return x&&typeof x.name==="string"&&(x.name==="database.dump"||objectKey.test(x.name))&&/^[a-f0-9]{64}$/.test(x.sha)&&Number.isSafeInteger(x.bytes)&&x.bytes>=0;}
async function manifest(root:string,id:string):Promise<Manifest>{
 if(!uuid.test(id))throw error("backup_failed");
 const dir=path.join(root,id);if(!(await lstat(dir)).isDirectory()||await realpath(dir)!==dir)throw error("backup_failed");
 const mf=path.join(dir,"manifest.json");const st=await lstat(mf);if(!st.isFile()||st.size>20*1024*1024)throw error("backup_failed");
 const x=JSON.parse(await readFile(mf,"utf8")) as Manifest;
 if(x.id!==id||!Number.isFinite(Date.parse(x.created))||x.verified!==null&&!Number.isFinite(Date.parse(x.verified))||!Array.isArray(x.objects)||!x.objects.length||!x.objects.every(validEntry)||new Set(x.objects.map(o=>o.name)).size!==x.objects.length||!x.objects.some(o=>o.name==="database.dump"))throw error("backup_failed");
 return x;
}
function summary(m:Manifest){return {id:m.id,created:m.created,verified:m.verified,files:m.objects.length,bytes:m.objects.reduce((sum,o)=>sum+o.bytes,0)};}
export async function listBackups(headers:Headers){
 await authorizeAdminRead(headers,["backups.manage"]);if(!process.env.KHAJI_BACKUP_DIR)return {configured:false,items:[]};
 const root=await directory();const items=[];for(const e of (await readdir(root,{withFileTypes:true})).filter(x=>x.isDirectory()&&uuid.test(x.name)).slice(0,200)){try{items.push(summary(await manifest(root,e.name)));}catch{/* incomplete/invalid backup is never reported as complete */}}
 return {configured:true,items:items.sort((a,b)=>b.created.localeCompare(a.created))};
}
async function create(root:string,id:string){
 const stage=path.join(root,".partial-"+id),dest=path.join(root,id);await mkdir(stage,{mode:0o700});
 const q=await pool.connect();let locked=false;
 try{
  locked=(await q.query("SELECT pg_try_advisory_lock(20261228,1102) locked")).rows[0].locked;if(!locked)throw new ServiceError("RETRYABLE_CONFLICT");
  await q.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const snapshot=(await q.query("SELECT pg_export_snapshot() snapshot")).rows[0].snapshot as string;
  const rows=(await q.query("SELECT storage_key key,sha256_hex sha,byte_size::text bytes FROM media_assets ORDER BY id")).rows;
  const migrationCount=Number((await q.query("SELECT count(*) FROM drizzle.__drizzle_migrations")).rows[0].count);
  await dumpTo(path.join(stage,"database.dump"),snapshot);
  const objects=[await inspect(path.join(stage,"database.dump"),"database.dump")];
  for(const r of rows){
   const match=objectKey.exec(r.key);if(!match||!uuid.test(match[2].split(".")[0]))throw error("backup_failed");
   const dir=await realpath(path.resolve(match[1]==="cms-media"?process.env.KHAJI_PRIVATE_MEDIA_DIR??path.join(homedir(),".khaji-private-media"):process.env.KHAJI_PRIVATE_IMPORT_DIR??path.join(homedir(),".khaji-private-imports")));
   const source=path.join(dir,match[2]);if(!(await lstat(source)).isFile())throw error("backup_failed");
   const out=path.join(stage,r.key);await mkdir(path.dirname(out),{recursive:true,mode:0o700});await copyFile(source,out);
   const item=await inspect(out,r.key);if(item.sha!==r.sha||String(item.bytes)!==r.bytes)throw error("backup_failed");objects.push(item);
  }
  await q.query("COMMIT");
  await checkDump(path.join(stage,"database.dump"));
  const m:Manifest={id,created:new Date().toISOString(),verified:new Date().toISOString(),objects,migrationCount};
  await writeFile(path.join(stage,"manifest.json"),JSON.stringify(m,null,2),{flag:"wx",mode:0o600});await rename(stage,dest);return m;
 }catch(e){await q.query("ROLLBACK").catch(()=>{});await rm(stage,{recursive:true,force:true}).catch(()=>{});if(e instanceof ServiceError)throw e;throw error("backup_failed");}
 finally{if(locked)await q.query("SELECT pg_advisory_unlock(20261228,1102)").catch(()=>{});q.release();}
}
async function verify(root:string,id:string){
 const m=await manifest(root,id),dir=path.join(root,id);
 for(const expected of m.objects){
  const filename=path.join(dir,expected.name);const actual=await realpath(filename);if(actual!==filename||!inside(actual,dir))throw error("backup_failed");
  const found=await inspect(filename,expected.name);if(found.sha!==expected.sha||found.bytes!==expected.bytes)throw error("backup_failed");
 }
 await checkDump(path.join(dir,"database.dump"));
 return m;
}
export async function backupCommand(headers:Headers,v:z.infer<typeof backupAction>,ctx:ApiContext){
 await authorizeAdminRead(headers,["backups.manage"]);const root=await directory();const id=v.action==="create"?randomUUID():v.id;
 let made=false;
 try{
  const m=v.action==="create"?await create(root,id):await verify(root,id);made=v.action==="create";
  const result=await runAdminMutation(headers,["backups.manage"],ctx,async()=>({value:summary(m),audit:[{entityType:"backup",action:v.action==="create"?"backup.create":"backup.verify",after:{backupId:id,files:m.objects.length,bytes:summary(m).bytes}}]}));
  if(v.action==="verify"){m.verified=new Date().toISOString();const temp=path.join(root,id,"manifest-"+randomUUID()+".tmp");await writeFile(temp,JSON.stringify(m,null,2),{flag:"wx",mode:0o600});await rename(temp,path.join(root,id,"manifest.json"));}
  return result;
 }catch(e){if(made)await rm(path.join(root,id),{recursive:true,force:true}).catch(()=>{});if(e instanceof ServiceError)throw e;throw error("backup_failed");}
}

/** Operator-only CLI entry: never exposed via an unauthenticated route. */
export async function scheduledBackup(expectedDatabase:string){
 const current=(await pool.query("SELECT current_database() name")).rows[0].name;
 if(!expectedDatabase||current!==expectedDatabase)throw error("backup_config");
 const root=await directory(),id=randomUUID();const m=await create(root,id);
 try{await pool.query("INSERT INTO audit_logs(actor_type,entity_type,action,after_data) VALUES('system','backup','backup.create',$1::jsonb)",[JSON.stringify({backupId:id,files:m.objects.length,bytes:summary(m).bytes,scheduled:true})]);}catch(e){await rm(path.join(root,id),{recursive:true,force:true}).catch(()=>{});throw e;}
 return summary(m);
}
