import "server-only";
import {sql} from "drizzle-orm";
import {db} from "@/db/client";
import {authorizeAdminRead,runAdminMutation} from "@/server/core/admin-service";
import {ServiceError,type JsonValue} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import {createHash,randomUUID} from "node:crypto";
import {mkdir,realpath,writeFile,readFile,unlink,lstat} from "node:fs/promises";
import path from "node:path";
import {homedir} from "node:os";
import sharp from "sharp";
import type {z} from "zod";
import type {upload} from "./contracts";

const max=5*1024*1024;
const prefix="cms-media/";
const validKey=/^cms-media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
async function root(){
 const dir=path.resolve(process.env.KHAJI_PRIVATE_MEDIA_DIR??path.join(homedir(),".khaji-private-media"));
 const forbidden=[path.resolve("public"),path.resolve(".next")];
 const within=(a:string,b:string)=>{const r=path.relative(b,a);return r===""||(!r.startsWith(".."+path.sep)&&r!==".."&&!path.isAbsolute(r));};
 if(forbidden.some(p=>within(dir,p)))throw new ServiceError("INTERNAL");
 await mkdir(dir,{recursive:true,mode:0o700});
 const actual=await realpath(dir);
 for(const p of forbidden)if(within(actual,await realpath(p).catch(()=>p)))throw new ServiceError("INTERNAL");
 return actual;
}
async function filename(key:string){if(!validKey.test(key))throw new ServiceError("NOT_FOUND");return path.join(await root(),key.slice(prefix.length));}
export async function listMedia(headers:Headers,q:string,page:number){
 await authorizeAdminRead(headers,["media.read"]);
 const r=(await db.execute(sql`SELECT id::text,original_filename name,COALESCE(default_alt_text,'') alt,mime_type mime,byte_size::text bytes,width_px width,height_px height,created_at::text stamp,storage_key LIKE 'cms-media/%' managed FROM media_assets WHERE mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif') AND strpos(lower(COALESCE(original_filename,'')||' '||COALESCE(default_alt_text,'')||' '||id::text),lower(${q}))>0 ORDER BY id DESC LIMIT 31 OFFSET ${(page-1)*30}`)).rows;
 return {items:r.slice(0,30) as JsonValue[],more:r.length>30};
}
export async function addMedia(headers:Headers,v:z.infer<typeof upload>,ctx:ApiContext){
 await authorizeAdminRead(headers,["media.read","media.manage"]);
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(v.file)||v.file.length%4!==0)throw new ServiceError("VALIDATION_FAILED");
 const raw=Buffer.from(v.file,"base64");if(!raw.length||raw.length>max)throw new ServiceError("PAYLOAD_TOO_LARGE");
 let data:Buffer,width:number,height:number;
 try{
  const pipeline=sharp(raw,{limitInputPixels:20_000_000,failOn:"warning",animated:false});
  const m=await pipeline.metadata();if(!["jpeg","png","webp"].includes(m.format??"")||!m.width||!m.height||(m.pages??1)>1||m.width>6000||m.height>6000)throw Error();
  const out=await pipeline.autoOrient().resize({width:2400,height:2400,fit:"inside",withoutEnlargement:true}).webp({quality:86}).toBuffer({resolveWithObject:true});
  data=out.data;width=out.info.width;height=out.info.height;if(!data.length||data.length>max)throw Error();
 }catch{throw new ServiceError("VALIDATION_FAILED",[{path:"file",code:"image_invalid"}]);}
 const key=prefix+randomUUID()+".webp",file=await filename(key);
 await writeFile(file,data,{flag:"wx",mode:0o600});
 try{
 return await runAdminMutation(headers,["media.read","media.manage"],ctx,async(tx,actor)=>{
  const rid=String((await tx.execute(sql`INSERT INTO media_assets(storage_key,original_filename,mime_type,byte_size,sha256_hex,width_px,height_px,default_alt_text,uploaded_by) VALUES(${key},${v.filename},'image/webp',${data.length},${createHash("sha256").update(data).digest("hex")},${width},${height},${v.alt},${actor.userId}) RETURNING id::text`)).rows[0].id);
  return {value:{id:rid},audit:[{entityType:"media",entityId:rid,action:"media.upload",after:{filename:v.filename,width,height,bytes:data.length}}]};
 });
 }catch(e){await unlink(file).catch(()=>{});throw e;}
}
export async function editAlt(headers:Headers,v:{id:string;alt:string;previous:string},ctx:ApiContext){
 return runAdminMutation(headers,["media.read","media.manage"],ctx,async tx=>{
 const r=(await tx.execute(sql`SELECT COALESCE(default_alt_text,'') alt FROM media_assets WHERE id=${v.id} AND mime_type LIKE 'image/%' FOR UPDATE`)).rows[0];
 if(!r)throw new ServiceError("NOT_FOUND");if(r.alt!==v.previous)throw new ServiceError("CONFLICT");
 await tx.execute(sql`UPDATE media_assets SET default_alt_text=${v.alt} WHERE id=${v.id}`);
 return {value:{id:v.id},audit:[{entityType:"media",entityId:v.id,action:"media.alt",before:{alt:v.previous},after:{alt:v.alt}}]};
 });
}
async function usage(tx:Pick<typeof db,"execute">,id:string){
 const rows=(await tx.execute(sql`SELECT 'نسخه‌های صفحات' label,count(*)::int count FROM page_revision_media WHERE media_id=${id}
 UNION ALL SELECT 'تصویر اشتراک‌گذاری نسخه',count(*)::int FROM page_revisions WHERE og_image_media_id=${id}
 UNION ALL SELECT 'تصویر اشتراک‌گذاری محتوا',count(*)::int FROM content_items WHERE og_image_media_id=${id}
 UNION ALL SELECT 'دسته‌بندی',count(*)::int FROM categories WHERE hero_media_id=${id}
 UNION ALL SELECT 'برند',count(*)::int FROM brands WHERE logo_media_id=${id}
 UNION ALL SELECT 'محصول',count(*)::int FROM product_media WHERE media_id=${id}
 UNION ALL SELECT 'تنظیمات سایت',count(*)::int FROM site_settings WHERE setting_key='site.profile' AND setting_value->>'logo'=${id}
 UNION ALL SELECT 'فایل ورود گروهی',count(*)::int FROM price_import_batches WHERE source_file_media_id=${id}`)).rows;
 return rows.filter(x=>Number(x.count)>0).map(x=>({label:String(x.label),count:Number(x.count)}));
}
export async function mediaUsage(headers:Headers,id:string){await authorizeAdminRead(headers,["media.read"]);return {items:await usage(db,id)};}
export async function deleteMedia(headers:Headers,id:string,ctx:ApiContext){
 const result=await runAdminMutation(headers,["media.read","media.manage"],ctx,async tx=>{
 await tx.execute(sql`SELECT pg_advisory_xact_lock(20261210,1203)`);
 const r=(await tx.execute(sql`SELECT storage_key key FROM media_assets WHERE id=${id} AND mime_type LIKE 'image/%' FOR UPDATE`)).rows[0];
 if(!r||!validKey.test(String(r.key)))throw new ServiceError("NOT_FOUND");
 if((await usage(tx,id)).length)throw new ServiceError("CONFLICT",[{path:"media",code:"media_used"}]);
 // FK constraints block deletion from all revisions, catalog, OG and other relations.
 await tx.execute(sql`DELETE FROM media_assets WHERE id=${id}`);
 return {value:{key:String(r.key)},audit:[{entityType:"media",entityId:id,action:"media.delete",before:{id}}]};
 });
 // After commit. Private orphan on crash or fs failure is an operational cleanup task.
 try{const file=await filename(result.key);if((await lstat(file)).isFile())await unlink(file);}catch{}
 return {id};
}
export async function mediaBytes(headers:Headers,id:string){
 await authorizeAdminRead(headers,["media.read"]);
 const r=(await db.execute(sql`SELECT storage_key key,byte_size::text size,sha256_hex hash FROM media_assets WHERE id=${id} AND mime_type='image/webp'`)).rows[0];
 return managedMediaBytes(r);
}
export async function managedMediaBytes(r: {key?:unknown;size?:unknown;hash?:unknown}|undefined){
 if(!r||!validKey.test(String(r.key)))throw new ServiceError("NOT_FOUND");
 const file=await filename(String(r.key));const st=await lstat(file).catch(()=>null);
 if(!st?.isFile()||st.size>max||String(st.size)!==r.size)throw new ServiceError("NOT_FOUND");
 const bytes=await readFile(file);if(createHash("sha256").update(bytes).digest("hex")!==r.hash)throw new ServiceError("NOT_FOUND");
 return bytes;
}
