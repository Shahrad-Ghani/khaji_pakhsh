import "server-only";
import {sql} from "drizzle-orm";
import {createHash} from "node:crypto";
import {db} from "@/db/client";
import {authorizeAdminRead,runAdminMutation,type ServiceTransaction as Tx} from "@/server/core/admin-service";
import {ServiceError,type JsonValue,type RequiredPermissions} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import {setting,anchorHome,type Settings,type menuCode,type siteActions,type navItem} from "./contracts";
import type {z} from "zod";
type DB=Tx|typeof db;
type Menu=z.infer<typeof menuCode>;
type Action=z.infer<typeof siteActions>;
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const defaultSettings:Settings={siteName:"خاجی پخش",salesPhone:"09124718654",address:"تهران، خیابان انقلاب اسلامی، حوالی تقاطع خیابان لاله‌زار نو",mapUrl:"https://maps.app.goo.gl/fDaBz9vXBcHYxNeQ6",footerText:"فروش عمده تجهیزات الکتریکی ساختمانی، صنعتی و روشنایی",email:"",logo:null,logoAlt:""};
async function nav(tx:DB,menu:Menu){
 const rows=(await tx.execute(sql`SELECT i.id::text,i.parent_item_id::text parent,i.label,i.target_content_item_id::text target,COALESCE(i.external_url,'') external,COALESCE(i.target_anchor,'') anchor,i.sort_order "order",i.is_visible visible,c.canonical_path path,c.status FROM navigation_items i JOIN navigation_menus m ON m.id=i.menu_id LEFT JOIN content_items c ON c.id=i.target_content_item_id WHERE m.code=${menu} ORDER BY i.sort_order,i.id`)).rows;
 return {items:rows as JsonValue[],version:hash(rows)};
}
async function profile(tx:DB){
 const r=(await tx.execute(sql`SELECT setting_value value,updated_at::text stamp FROM site_settings WHERE setting_key='site.profile'`)).rows[0];
 const value=r?setting.parse(r.value):defaultSettings;return {value,version:hash(r??null),saved:!!r};
}
const auth=(v:Action):RequiredPermissions=>v.action.startsWith("nav")?["navigation.manage"]:v.action.startsWith("redirect")?["seo.manage"]:["settings.manage"];
export async function getSite(headers:Headers,kind:"navigation"|"redirects"|"settings",menu:Menu,page:number,q:string){
 if(kind==="navigation"){await authorizeAdminRead(headers,["navigation.manage"]);return nav(db,menu);}
 if(kind==="settings"){await authorizeAdminRead(headers,["settings.manage"]);return profile(db);}
 await authorizeAdminRead(headers,["seo.manage"]);
 const rows=(await db.execute(sql`SELECT id::text,source_path source,target_path target,status_code code,reason,created_at::text stamp FROM seo_redirects WHERE strpos(lower(source_path||' '||target_path),lower(${q}))>0 ORDER BY id DESC LIMIT 31 OFFSET ${(page-1)*30}`)).rows;
 return {items:rows.slice(0,30) as JsonValue[],more:rows.length>30};
}
export async function siteLookup(headers:Headers,kind:"target"|"image",q:string){
 await authorizeAdminRead(headers,kind==="target"?["navigation.manage"]:["settings.manage","media.read"]);
 const src=kind==="target"?sql`SELECT c.id::text id,c.canonical_path name FROM content_items c JOIN pages p ON p.content_item_id=c.id WHERE c.status='published'`:sql`SELECT id::text,COALESCE(original_filename,'تصویر') name FROM media_assets WHERE mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif')`;
 return {items:(await db.execute(sql`SELECT * FROM (${src}) x WHERE strpos(lower(name||' '||id),lower(${q}))>0 ORDER BY name,id LIMIT 60`)).rows as JsonValue[]};
}
async function checkNav(tx:Tx,item:z.infer<typeof navItem>,menuId:string,self:string|null){
 if(item.parent){
 if(item.parent===self)throw new ServiceError("CONFLICT");
 const r=(await tx.execute(sql`WITH RECURSIVE a(id,parent_item_id,depth) AS (SELECT id,parent_item_id,1 FROM navigation_items WHERE id=${item.parent} AND menu_id=${menuId} UNION ALL SELECT n.id,n.parent_item_id,a.depth+1 FROM navigation_items n JOIN a ON n.id=a.parent_item_id WHERE n.menu_id=${menuId} AND a.depth<20) SELECT id::text,depth FROM a`)).rows;
 if(!r.length||r.some(x=>x.id===self)||r.length>=3)throw new ServiceError("CONFLICT",[{path:"parent",code:"nav_parent"}]);
 if(self&&r.length+(await tx.execute(sql`WITH RECURSIVE d(id,depth) AS (SELECT id,1 FROM navigation_items WHERE id=${self} UNION ALL SELECT n.id,d.depth+1 FROM navigation_items n JOIN d ON n.parent_item_id=d.id WHERE d.depth<20) SELECT COALESCE(max(depth),1)::int depth FROM d`)).rows.map(x=>Number(x.depth))[0]>3)throw new ServiceError("CONFLICT");
 }
 if(item.target){const t=(await tx.execute(sql`SELECT c.status,p.page_type type FROM content_items c JOIN pages p ON p.content_item_id=c.id WHERE c.id=${item.target} FOR KEY SHARE OF c`)).rows[0];
 if(!t||t.status!=="published")throw new ServiceError("CONFLICT");
 if(item.anchor&&!((t.type==="home"&&anchorHome.includes(item.anchor))||(t.type==="category"&&item.anchor==="category-prices")||(t.type==="contact"&&item.anchor==="store-location")))throw new ServiceError("VALIDATION_FAILED");
 }
}
export async function changeSite(headers:Headers,v:Action,ctx:ApiContext){
 const required=v.action==="settings"&&v.value.logo?["settings.manage","media.read"] as const:auth(v);
 return runAdminMutation<JsonValue>(headers,required,ctx,async(tx,actor)=>{
 await tx.execute(sql`SELECT pg_advisory_xact_lock(20261210,1203)`);
 if(v.action==="settings"){
  const old=await profile(tx);if(old.version!==v.version)throw new ServiceError("CONFLICT",[{path:"version",code:"stale_version"}]);
  if(v.value.logo&&!(await tx.execute(sql`SELECT 1 FROM media_assets WHERE id=${v.value.logo} AND mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif') FOR KEY SHARE`)).rows.length)throw new ServiceError("CONFLICT");
  await tx.execute(sql`INSERT INTO site_settings(setting_key,setting_value,updated_by) VALUES('site.profile',${JSON.stringify(v.value)}::jsonb,${actor.userId}) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value,updated_by=excluded.updated_by,updated_at=now()`);
  return {value:{id:null},audit:[{entityType:"settings",action:"settings.update",before:old.value,after:v.value}]};
 }
 if(v.action==="redirectCreate"||v.action==="redirectDelete"){
  await tx.execute(sql`SELECT pg_advisory_xact_lock(20261127,1101)`);
  if(v.action==="redirectDelete"){
   const old=(await tx.execute(sql`DELETE FROM seo_redirects WHERE id=${v.id} RETURNING source_path source,target_path target`)).rows[0];if(!old)throw new ServiceError("NOT_FOUND");
   return {value:{id:v.id},audit:[{entityType:"redirect",entityId:v.id,action:"seo.redirect.delete",before:{source:String(old.source),target:String(old.target)}}]};
  }
  if(v.source==="/"||v.source.toLowerCase()===v.target.toLowerCase())throw new ServiceError("VALIDATION_FAILED");
  const check=(await tx.execute(sql`SELECT EXISTS(SELECT 1 FROM content_items WHERE lower(canonical_path)=lower(${v.target}) AND status='published' AND content_type IN ('page','category','brand')) target,EXISTS(SELECT 1 FROM content_items WHERE lower(canonical_path)=lower(${v.source}) AND status<>'redirected') used,EXISTS(SELECT 1 FROM seo_redirects WHERE lower(source_path) IN (lower(${v.source}),lower(${v.target})) OR lower(target_path)=lower(${v.source})) blocked`)).rows[0];
  if(!check.target||check.used||check.blocked)throw new ServiceError("CONFLICT",[{path:!check.target?"target":"source",code:!check.target?"target_unpublished":"redirect_collision"}]);
  const id=String((await tx.execute(sql`INSERT INTO seo_redirects(source_path,target_path,status_code,reason,created_by) VALUES(${v.source},${v.target},${v.code},${v.reason},${actor.userId}) RETURNING id::text`)).rows[0].id);
  return {value:{id},audit:[{entityType:"redirect",entityId:id,action:"seo.redirect.create",after:{source:v.source,target:v.target,code:v.code}}]};
 }
 await tx.execute(sql`SELECT pg_advisory_xact_lock(20261210,1202)`);
 const menu=v.action==="navDelete"||v.action==="navMove"?v.menu:v.item.menu,old=await nav(tx,menu);
 if(old.version!==v.version)throw new ServiceError("CONFLICT",[{path:"version",code:"stale_version"}]);
 const mid=String((await tx.execute(sql`INSERT INTO navigation_menus(code,label) VALUES(${menu},${menu==="header"?"منوی سربرگ":"منوی پابرگ"}) ON CONFLICT(code) DO UPDATE SET label=EXCLUDED.label RETURNING id::text`)).rows[0].id);
 if(v.action==="navMove"){
  const items=old.items as {id:string;parent:string|null;order:number}[];
  const item=items.find(x=>x.id===v.id);if(!item)throw new ServiceError("NOT_FOUND");
  const siblings=items.filter(x=>x.parent===item.parent),i=siblings.findIndex(x=>x.id===v.id),j=i+(v.direction==="up"?-1:1);
  if(j<0||j>=siblings.length)throw new ServiceError("VALIDATION_FAILED");
  const before=siblings.map(x=>x.id);[siblings[i],siblings[j]]=[siblings[j],siblings[i]];
  for(let k=0;k<siblings.length;k++)await tx.execute(sql`UPDATE navigation_items SET sort_order=${k} WHERE id=${siblings[k].id} AND menu_id=${mid}`);
  return {value:{id:v.id},audit:[{entityType:"navigation",entityId:v.id,action:"navigation.reorder",before:{order:before},after:{order:siblings.map(x=>x.id)}}]};
 }
 if(v.action==="navDelete"){
  if((await tx.execute(sql`SELECT 1 FROM navigation_items WHERE parent_item_id=${v.id}`)).rows.length)throw new ServiceError("CONFLICT");
  const x=(await tx.execute(sql`DELETE FROM navigation_items WHERE menu_id=${mid} AND id=${v.id} RETURNING id::text`)).rows[0];if(!x)throw new ServiceError("NOT_FOUND");
  return {value:{id:v.id},audit:[{entityType:"navigation",entityId:v.id,action:"navigation.delete",before:{menu}}]};
 }
 const item=v.item;if(v.action==="navCreate"&&old.items.length>=200)throw new ServiceError("CONFLICT");await checkNav(tx,item,mid,v.action==="navUpdate"?v.id:null);
 const x=v.action==="navCreate"?await tx.execute(sql`INSERT INTO navigation_items(menu_id,parent_item_id,label,target_content_item_id,external_url,target_anchor,sort_order,is_visible) VALUES(${mid},${item.parent},${item.label},${item.target},${item.external||null},${item.anchor||null},${item.order},${item.visible}) RETURNING id::text`):await tx.execute(sql`UPDATE navigation_items SET parent_item_id=${item.parent},label=${item.label},target_content_item_id=${item.target},external_url=${item.external||null},target_anchor=${item.anchor||null},sort_order=${item.order},is_visible=${item.visible} WHERE menu_id=${mid} AND id=${v.id} RETURNING id::text`);
 if(!x.rows.length)throw new ServiceError("NOT_FOUND");
 const id=String(x.rows[0].id);return {value:{id},audit:[{entityType:"navigation",entityId:id,action:v.action==="navCreate"?"navigation.create":"navigation.update",after:item}]};
 });
}
