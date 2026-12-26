import "server-only";
import {sql} from "drizzle-orm";
import {randomUUID} from "node:crypto";
import {db} from "@/db/client";
import {authorizeAdminRead,runAdminMutation,type ServiceTransaction as Tx} from "@/server/core/admin-service";
import {ServiceError,type RequiredPermissions,type JsonValue,type FieldIssue} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import {body,seo,id,emptySeo,validateLayout,proposePath,fixed,type Body,type Seo,type PageType,type Mutation,type pagesQuery,type lookType} from "./contracts";
import {initialBody} from "./templates";
import type {z} from "zod";

class Conflict extends ServiceError{
 override readonly issues:readonly FieldIssue[];
 constructor(path:string,code:string){super("CONFLICT");this.issues=[{path,code}];}
}
const fail=(path:string,code:string):never=>{throw new Conflict(path,code);};
type DB=typeof db|Tx;
type Page={id:string;type:PageType;slug:string;path:string;status:string;publishedAt:string|null;category:string|null;brand:string|null;name:string|null};
export type Revision={id:string;number:number;version:number;status:string;path:string|null;body:Body;seo:Seo;stamp:string;author:string};
const pageSQL=sql`SELECT p.content_item_id::text id,p.page_type type,c.slug,c.canonical_path path,c.status,c.published_at::text "publishedAt",ca.id::text category,b.id::text brand,COALESCE(ca.title,b.name_fa) name FROM pages p JOIN content_items c ON c.id=p.content_item_id LEFT JOIN categories ca ON ca.content_item_id=c.id LEFT JOIN brands b ON b.content_item_id=c.id`;
async function getPage(tx:DB,key:string,lock=false){
 const r=(await tx.execute(sql`${pageSQL} WHERE p.content_item_id=${key} ${lock?sql`FOR UPDATE OF p,c`:sql``}`)).rows[0] as Page|undefined;
 if(!r)throw new ServiceError("NOT_FOUND");
 return r;
}
async function current(tx:DB,page:string){return (await tx.execute(sql`SELECT id::text,lock_version version,revision_status status,revision_number number FROM page_revisions WHERE page_content_item_id=${page} ORDER BY revision_number DESC LIMIT 1`)).rows[0] as {id:string;version:number;status:string;number:number}|undefined;}
async function getRevision(tx:DB,page:string,revision:string):Promise<Revision>{
 const r=(await tx.execute(sql`SELECT r.id::text,r.revision_number number,r.lock_version version,r.revision_status status,r.canonical_path path,r.slug,r.title,COALESCE(r.h1_override,'') h1,r.category_id::text category,r.parent_content_item_id::text parent,r.blocks,r.seo_title "seoTitle",r.meta_description description,r.canonical_url_override canonical,r.robots_index index,r.robots_follow follow,r.og_title "ogTitle",r.og_description "ogDescription",r.og_image_media_id::text "ogImage",r.og_image_alt_text "ogAlt",r.updated_at::text stamp,u.display_name author FROM page_revisions r JOIN admin_users u ON u.id=r.created_by WHERE r.id=${revision} AND r.page_content_item_id=${page}`)).rows[0];
 if(!r)throw new ServiceError("NOT_FOUND");
 const m=(await tx.execute(sql`SELECT block_key key,media_id::text "mediaId",alt_text alt,is_decorative decorative FROM page_revision_media WHERE revision_id=${revision}`)).rows;
 const f=(await tx.execute(sql`SELECT block_key key,category_id::text category,brand_id::text brand,include_descendants descendants FROM page_revision_price_table_filters WHERE revision_id=${revision}`)).rows;
 const b=body.safeParse({title:r.title,h1:r.h1,slug:r.slug,category:r.category,parent:r.parent,blocks:r.blocks,media:Object.fromEntries(m.map(({key,...rest})=>[key,rest])),filters:Object.fromEntries(f.map(({key,...rest})=>[key,rest]))});
 const s=seo.safeParse({seoTitle:r.seoTitle??"",description:r.description??"",canonical:r.canonical??"",index:r.index,follow:r.follow,ogTitle:r.ogTitle??"",ogDescription:r.ogDescription??"",ogImage:r.ogImage,ogAlt:r.ogAlt??""});
 if(!b.success||!s.success)fail("revision","legacy_revision");
 return {id:String(r.id),number:Number(r.number),version:Number(r.version),status:String(r.status),path:r.path as string|null,body:b.data!,seo:s.data!,stamp:String(r.stamp),author:String(r.author)};
}
async function lock(tx:Tx){await tx.execute(sql`SELECT pg_advisory_xact_lock(20261210,1203)`);await tx.execute(sql`SELECT pg_advisory_xact_lock(20261127,1101)`);}
async function pathFor(tx:DB,p:Page,b:Body){
 let parentPath:string|null=null;
 if(b.parent){
  if(b.parent===p.id)fail("parent","parent_cycle");
  const parent=await getPage(tx,b.parent);
  if(parent.status!=="published")fail("parent","parent_unpublished");
  if((await tx.execute(sql`WITH RECURSIVE a(id) AS (SELECT ${b.parent}::bigint UNION SELECT r.parent_content_item_id FROM page_revisions r JOIN a ON a.id=r.page_content_item_id WHERE r.revision_status='published' AND r.parent_content_item_id IS NOT NULL) SELECT id FROM a WHERE id=${p.id}`)).rows.length)fail("parent","parent_cycle");
  parentPath=parent.path;
 }
 return proposePath(p.type,b.slug,parentPath);
}
async function existsIds(tx:DB,kind:"category"|"brand"|"image",values:(string|null)[],published=false){
 const ids=[...new Set(values.filter((x):x is string=>x!==null))];if(!ids.length)return;
 const table=kind==="category"?sql`categories`:kind==="brand"?sql`brands`:sql`media_assets`;
 const rows=await tx.execute(sql`SELECT t.id::text FROM ${table} t ${kind!=="image"&&published?sql`JOIN content_items c ON c.id=t.content_item_id AND c.status='published'`:sql``} WHERE t.id IN (${sql.join(ids.map(x=>sql`${x}`),sql`,`)}) ${kind==="image"?sql`AND t.mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif')`:sql``}`);
 if(rows.rows.length!==ids.length)fail(kind,"reference_missing");
}
async function validate(tx:DB,p:Page,b:Body,s:Seo,publishing=false){
 validateLayout(p.type,b,publishing);
 if((p.type==="category"||p.type==="brand")&&p.slug!==b.slug)fail("slug","catalog_slug_locked");
 if(p.type==="category"&&(!p.category||b.filters.price_table?.category!==p.category))fail("filters","category_scope");
 if(p.type==="brand"&&(!p.brand||b.filters.price_table?.brand!==p.brand))fail("filters","brand_scope");
 await existsIds(tx,"image",[...Object.values(b.media).map(m=>m.mediaId),s.ogImage]);
 const cats=[b.category,...Object.values(b.filters).map(f=>f.category)],brands=Object.values(b.filters).map(f=>f.brand);
 await existsIds(tx,"category",cats);await existsIds(tx,"brand",brands);
 const cardCats:(string|null)[]=[],cardBrands:(string|null)[]=[];
 for(const x of b.blocks){
  if(x.type==="category_brand_cards"){for(const c of x.cards){cardCats.push(c.category);cardBrands.push(...c.brands);}}
  if(x.type==="related_categories")cardCats.push(...x.categories);
 }
 await existsIds(tx,"category",cardCats,publishing);await existsIds(tx,"brand",cardBrands,publishing);
 return pathFor(tx,p,b);
}
async function checkPath(tx:DB,p:Page,path:string){
 // Draft identities do not reserve final URLs. Catalog paths are fixed and preallocated by P8.1.
 const r=(await tx.execute(sql`SELECT EXISTS(SELECT 1 FROM content_items WHERE lower(canonical_path)=lower(${path}) AND id<>${p.id}) used, EXISTS(SELECT 1 FROM seo_redirects WHERE lower(source_path)=lower(${path})) redirected`)).rows[0];
 if(r.used||r.redirected)fail("slug","slug_taken");
}
async function children(tx:Tx,rid:string,b:Body){
 await tx.execute(sql`DELETE FROM page_revision_media WHERE revision_id=${rid}`);
 await tx.execute(sql`DELETE FROM page_revision_price_table_filters WHERE revision_id=${rid}`);
 for(const [key,m] of Object.entries(b.media))await tx.execute(sql`INSERT INTO page_revision_media(revision_id,block_key,media_id,alt_text,is_decorative) VALUES(${rid},${key},${m.mediaId},${m.alt},${m.decorative})`);
 for(const [key,f] of Object.entries(b.filters))await tx.execute(sql`INSERT INTO page_revision_price_table_filters(revision_id,block_key,category_id,brand_id,include_descendants) VALUES(${rid},${key},${f.category},${f.brand},${f.descendants})`);
}
async function makeDraft(tx:Tx,p:Page,b:Body,s:Seo,actor:string,number:number){
 const path=await validate(tx,p,b,s);
 const r=(await tx.execute(sql`INSERT INTO page_revisions(page_content_item_id,revision_number,slug,canonical_path,category_id,parent_content_item_id,title,h1_override,blocks,seo_title,meta_description,canonical_url_override,robots_index,robots_follow,og_title,og_description,og_image_media_id,og_image_alt_text,created_by) VALUES(${p.id},${number},${b.slug},${path},${b.category},${b.parent},${b.title},${b.h1||null},${JSON.stringify(b.blocks)}::jsonb,${s.seoTitle||null},${s.description||null},${s.canonical||null},${s.index},${s.follow},${s.ogTitle||null},${s.ogDescription||null},${s.ogImage},${s.ogAlt||null},${actor}) RETURNING id::text`)).rows[0];
 const rid=String(r.id);await children(tx,rid,b);return rid;
}
function permissions(v:Mutation):RequiredPermissions{
 if(v.action==="publish"||v.action==="unpublish")return ["pages.read","pages.publish"];
 if(v.action==="seo")return ["pages.read","seo.manage"];
 if(v.action==="save"&&Object.keys(v.body.media).length)return ["pages.read","pages.write","media.read"];
 return ["pages.read","pages.write"];
}
export async function mutate(headers:Headers,v:Mutation,ctx:ApiContext){
 // SEO editors can open/copy a draft as a necessary precursor to SEO-only edits. They cannot create arbitrary pages or restore content.
 const principal=await authorizeAdminRead(headers,["pages.read"]);
 const required=v.action==="open"&&!principal.permissions.includes("pages.write")?["pages.read","seo.manage"] as const:permissions(v);
 return runAdminMutation(headers,required,ctx,async(tx,actor)=>{
 await lock(tx);
 if(v.action==="create"){
  if((v.type==="home"||v.type==="contact")&&(await tx.execute(sql`SELECT 1 FROM pages WHERE page_type=${v.type}`)).rows.length)fail("type","single_template");
  const placeholder="draft-"+randomUUID();
  const id=String((await tx.execute(sql`INSERT INTO content_items(content_type,slug,canonical_path) VALUES('page',${placeholder},${"/internal/"+placeholder}) RETURNING id::text`)).rows[0].id);
  await tx.execute(sql`INSERT INTO pages(content_item_id,content_type,page_type) VALUES(${id},'page',${v.type})`);
  const p=await getPage(tx,id);
  const b=initialBody(v.type,v.title,v.type==="home"?"home":v.type==="contact"?"contact":v.slug,v.category,v.parent);
  const rid=await makeDraft(tx,p,b,emptySeo,actor.userId,1);
  return {value:{page:id,revision:rid},audit:[{entityType:"page",entityId:id,action:"cms.create",after:{revision:rid,type:v.type,title:v.title}}]};
 }
 const p=await getPage(tx,v.page,true);
 if(["deleted","redirected"].includes(p.status))fail("page","status_locked");
 const latest=await current(tx,p.id);
 if(v.action==="open"||v.action==="restore"){
  if((latest?.id??null)!==v.latest)fail("version","stale_version");
  if(v.action==="restore"&&(latest?.version??null)!==v.latestVersion)fail("version","stale_version");
  if(v.action==="open"&&latest&&["draft","review"].includes(latest.status))return {value:{page:p.id,revision:latest.id},audit:[{entityType:"page",entityId:p.id,action:"cms.open",after:{revision:latest.id}}]};
  let b:Body,s:Seo;
  if(v.action==="restore"||latest){
   const source=await getRevision(tx,p.id,v.action==="restore"?v.revision:latest!.id);
   if(v.action==="restore"&&!["published","archived"].includes(source.status))fail("revision","restore_published_only");
   b=source.body;s=source.seo;
   // Fixed catalog URL remains current; historical URL of renamed generic page is not silently restored.
   if(p.publishedAt&&v.action==="restore"){
    const previous=(await tx.execute(sql`SELECT parent_content_item_id::text parent FROM page_revisions WHERE page_content_item_id=${p.id} AND published_at IS NOT NULL ORDER BY published_at DESC,id DESC LIMIT 1`)).rows[0];
    b={...b,slug:p.slug,parent:previous?.parent as string|null??null};
   }
  }else{
   b=initialBody(p.type,p.name??"صفحه جدید",p.slug,null,null,{category:p.category??undefined,brand:p.brand??undefined});s=emptySeo;
  }
  const rid=await makeDraft(tx,p,b,s,actor.userId,(latest?.number??0)+1);
  return {value:{page:p.id,revision:rid},audit:[{entityType:"page",entityId:p.id,action:v.action==="restore"?"cms.restore":"cms.draft",after:{revision:rid,from:v.action==="restore"?v.revision:latest?.id??null}}]};
 }
 const r=await getRevision(tx,p.id,v.revision);
 if(v.action==="unpublish"){
  if(r.status!=="published"||r.version!==v.version||p.status!=="published"||p.type==="home"||p.type==="contact")fail("revision","unpublish_locked");
  const deps=(await tx.execute(sql`SELECT EXISTS(SELECT 1 FROM navigation_items WHERE target_content_item_id=${p.id}) nav,EXISTS(SELECT 1 FROM page_revisions WHERE parent_content_item_id=${p.id} AND revision_status='published') child,EXISTS(SELECT 1 FROM seo_redirects WHERE lower(target_path)=lower(${p.path})) redirect`)).rows[0];
  const refs=(await tx.execute(sql`SELECT blocks FROM page_revisions WHERE revision_status='published' AND page_content_item_id<>${p.id}`)).rows;
  const card=refs.some(row=>Array.isArray(row.blocks)&&row.blocks.some((x:any)=>x?.type==="category_brand_cards"&&Array.isArray(x.cards)&&x.cards.some((c:any)=>p.category!==null&&c.category===p.category||p.brand!==null&&Array.isArray(c.brands)&&c.brands.includes(p.brand))||x?.type==="related_categories"&&p.category!==null&&Array.isArray(x.categories)&&x.categories.includes(p.category)));
  if(deps.nav||deps.child||deps.redirect||card)fail("page","page_dependencies");
  await tx.execute(sql`UPDATE page_revisions SET revision_status='archived' WHERE id=${r.id}`);
  await tx.execute(sql`UPDATE content_items SET status='unpublished',robots_index=false,content_updated_at=now() WHERE id=${p.id}`);
  return {value:{page:p.id,revision:r.id},audit:[{entityType:"page",entityId:p.id,action:"cms.unpublish",after:{revision:r.id}}]};
 }
 if(!latest||latest.id!==r.id||r.version!==v.version||!["draft","review"].includes(r.status))fail("version","stale_version");
 if(v.action==="save"||v.action==="seo"){
  const b=v.action==="save"?v.body:{...r.body,slug:v.slug??r.body.slug},s=v.action==="seo"?v.seo:r.seo;
  if(v.action==="seo"&&s.ogImage!==r.seo.ogImage&&s.ogImage){
   const grants=await tx.execute(sql`SELECT p.code FROM admin_user_roles ur JOIN role_permissions rp ON rp.role_id=ur.role_id JOIN permissions p ON p.id=rp.permission_id WHERE ur.admin_user_id=${actor.userId} AND p.code='media.read' FOR SHARE OF ur,rp,p`);
   if(!grants.rows.length)throw new ServiceError("FORBIDDEN");
  }
  const path=await validate(tx,p,b,s);
  await tx.execute(sql`UPDATE page_revisions SET title=${b.title},h1_override=${b.h1||null},slug=${b.slug},canonical_path=${path},category_id=${b.category},parent_content_item_id=${b.parent},blocks=${JSON.stringify(b.blocks)}::jsonb,seo_title=${s.seoTitle||null},meta_description=${s.description||null},canonical_url_override=${s.canonical||null},robots_index=${s.index},robots_follow=${s.follow},og_title=${s.ogTitle||null},og_description=${s.ogDescription||null},og_image_media_id=${s.ogImage},og_image_alt_text=${s.ogAlt||null},lock_version=lock_version+1 WHERE id=${r.id}`);
  if(v.action==="save")await children(tx,r.id,b);
  return {value:{page:p.id,revision:r.id},audit:[{entityType:"page",entityId:p.id,action:v.action==="seo"?"cms.seo":"cms.save",before:{revision:r.id,version:r.version,path:r.path},after:{revision:r.id,version:r.version+1,path,title:b.title}}]};
 }
 const path=await validate(tx,p,r.body,r.seo,true);await checkPath(tx,p,path);
 if(path!==r.path)fail("parent","parent_path_changed");
 if(p.publishedAt&&p.path!==path&&(await tx.execute(sql`SELECT 1 FROM page_revisions WHERE parent_content_item_id=${p.id} AND revision_status='published' LIMIT 1`)).rows.length)fail("parent","published_children");
 await tx.execute(sql`UPDATE page_revisions SET revision_status='archived' WHERE page_content_item_id=${p.id} AND revision_status='published'`);
 const s=r.seo,b=r.body;
 await tx.execute(sql`UPDATE content_items SET slug=${b.slug},canonical_path=${path},h1_override=${b.h1||null},seo_title=${s.seoTitle||null},meta_description=${s.description||null},canonical_url_override=${s.canonical||null},robots_index=${s.index},robots_follow=${s.follow},og_title=${s.ogTitle||null},og_description=${s.ogDescription||null},og_image_media_id=${s.ogImage},og_image_alt_text=${s.ogAlt||null},status='published',published_at=COALESCE(published_at,now()),content_updated_at=now() WHERE id=${p.id}`);
 if(p.publishedAt&&p.path!==path){
  // Keep old inbound redirects direct instead of creating chains.
  await tx.execute(sql`UPDATE seo_redirects SET target_path=${path} WHERE lower(target_path)=lower(${p.path})`);
  await tx.execute(sql`INSERT INTO seo_redirects(source_path,target_path,status_code,reason,created_by) VALUES(${p.path},${path},301,'Page URL changed',${actor.userId})`);
 }
 await tx.execute(sql`UPDATE page_revisions SET revision_status='published',published_at=now(),published_by=${actor.userId} WHERE id=${r.id}`);
 return {value:{page:p.id,revision:r.id},audit:[{entityType:"page",entityId:p.id,action:"cms.publish",before:{path:p.path,status:p.status},after:{path,revision:r.id,status:"published"}}]};
 });
}
export async function listPages(headers:Headers,q:z.infer<typeof pagesQuery>,home=false){
 await authorizeAdminRead(headers,["pages.read"]);
 const r=await db.execute(sql`SELECT t.*,r.id::text revision,r.lock_version version,r.revision_status "revisionStatus",COALESCE(t.name,r.title,t.slug) title,r.updated_at::text stamp,u.display_name author FROM (${pageSQL}) t LEFT JOIN LATERAL(SELECT id,lock_version,revision_status,title,category_id,updated_at,created_by FROM page_revisions WHERE page_content_item_id=t.id::bigint ORDER BY revision_number DESC LIMIT 1) r ON true LEFT JOIN admin_users u ON u.id=r.created_by WHERE strpos(lower(COALESCE(t.name,r.title,t.slug)||' '||t.path),lower(${q.q}))>0 AND (${!home} OR t.type='home') AND (${q.type}='' OR t.type::text=${q.type}) AND (${q.status}='' OR t.status::text=${q.status}) AND (${q.category}='' OR COALESCE(t.category,r.category_id::text)=${q.category}) AND strpos(lower(COALESCE(u.display_name,'')),lower(${q.author}))>0 ORDER BY r.updated_at ${q.sort==="oldest"?sql`ASC`:sql`DESC`} NULLS LAST,t.id::bigint DESC LIMIT 31 OFFSET ${(q.page-1)*30}`);
 return {items:r.rows.slice(0,30) as JsonValue[],more:r.rows.length>30};
}
export async function detail(headers:Headers,page:string,revision:string|null){
 const principal=await authorizeAdminRead(headers,["pages.read"]);
 return db.transaction(async tx=>{
 const p=await getPage(tx,page),latest=await current(tx,page);
 const history=(await tx.execute(sql`SELECT r.id::text,r.revision_number number,r.lock_version version,r.revision_status status,r.title,r.updated_at::text stamp,u.display_name author FROM page_revisions r JOIN admin_users u ON u.id=r.created_by WHERE page_content_item_id=${page} ORDER BY revision_number DESC LIMIT 100`)).rows as JsonValue[];
 const rid=revision??latest?.id;
 const r=rid?await getRevision(tx,page,rid):null;
 let warning:string|null=null;
 if(r&&["draft","review"].includes(r.status))try{const path=await validate(tx,p,r.body,r.seo,true);await checkPath(tx,p,path);if(path!==r.path)warning="parent_path_changed";}catch(e){if(e instanceof ServiceError)warning=e.issues?.[0]?.code??e.code;else throw e;}
 const published=((await tx.execute(sql`SELECT id::text,lock_version version FROM page_revisions WHERE page_content_item_id=${page} AND revision_status='published'`)).rows[0]??null) as {id:string;version:number}|null;
 return {page:p,latest:latest??null,revision:r,history,published,warning,permissions:{write:principal.permissions.includes("pages.write"),seo:principal.permissions.includes("seo.manage"),publish:principal.permissions.includes("pages.publish"),preview:principal.permissions.includes("pages.price_table.preview"),media:principal.permissions.includes("media.read")}};
 },{isolationLevel:"repeatable read",accessMode:"read only"});
}
export async function previewPrice(headers:Headers,page:string,revision:string){
 await authorizeAdminRead(headers,["pages.read","pages.price_table.preview"]);
 return db.transaction(async tx=>{
 const r=await getRevision(tx,page,revision),p=await getPage(tx,page);
 await validate(tx,p,r.body,r.seo);
 const results:Record<string,{items:JsonValue[];more:boolean}>={};
 for(const [key,f] of Object.entries(r.body.filters)){
 const rows=(await tx.execute(sql`WITH RECURSIVE scope(id) AS (SELECT id FROM categories WHERE id=${f.category} UNION SELECT c.id FROM categories c JOIN scope s ON c.parent_id=s.id WHERE ${f.descendants})
 SELECT p.product_code code,p.name,p.sale_unit unit,pp.amount_toman::text amount FROM products p LEFT JOIN product_prices pp ON pp.product_id=p.id
 WHERE p.is_active AND (${f.brand}::bigint IS NULL OR p.brand_id=${f.brand}) AND (${f.category}::bigint IS NULL OR p.primary_category_id IN (SELECT id FROM scope) OR EXISTS(SELECT 1 FROM product_categories pc WHERE pc.product_id=p.id AND pc.category_id IN (SELECT id FROM scope))) ORDER BY p.id LIMIT 51`)).rows;
 results[key]={items:rows.slice(0,50) as JsonValue[],more:rows.length>50};
 }
 return results;
 },{isolationLevel:"repeatable read",accessMode:"read only"});
}
export async function lookup(headers:Headers,kind:z.infer<typeof lookType>,q:string){
 const principal=await authorizeAdminRead(headers,["pages.read"]);
 if(kind==="image"&&!principal.permissions.includes("media.read"))throw new ServiceError("FORBIDDEN");
 const source=kind==="category"?sql`SELECT t.id::text id,t.title name FROM categories t`:kind==="brand"?sql`SELECT t.id::text id,t.name_fa name FROM brands t`:kind==="image"?sql`SELECT id::text,COALESCE(original_filename,'تصویر') name FROM media_assets WHERE mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif')`:sql`SELECT c.id::text,c.canonical_path name FROM content_items c JOIN pages p ON p.content_item_id=c.id WHERE c.status='published'`;
 return {items:(await db.execute(sql`SELECT * FROM (${source}) x WHERE strpos(lower(name||' '||id),lower(${q}))>0 ORDER BY name,id LIMIT 60`)).rows as JsonValue[]};
}
