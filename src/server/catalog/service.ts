import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { authorizeAdminRead, runAdminMutation, type ServiceTransaction } from "@/server/core/admin-service";
import { ServiceError, positiveSafeInteger, type RequiredPermissions, type FieldIssue } from "@/server/core/contracts";
import type { ApiContext } from "@/server/core/http";
import { canonicalPath, permissionsFor, type CatalogItem, type Kind, type CreateInput, type UpdateInput, type RemoveInput, type ListInput, type MediaOption } from "./contracts";

/** Explicit, bounded catalog reasons. Core status remains 409; no raw SQL details are returned. */
class CatalogConflict extends ServiceError {
  override readonly issues: readonly FieldIssue[];
  constructor(path: "slug"|"parentId"|"mediaId"|"version"|"id", code: string) {
    super("CONFLICT"); this.issues=[{path,code}];
  }
}
function removalReason(error:unknown):string|null {
  let current=error;const seen=new Set<object>();
  for(let n=0;n<6 && current && typeof current==="object";n++){
    if(seen.has(current))break;seen.add(current);
    const e=current as {code?:unknown;constraint?:unknown;cause?:unknown};
    if(e.code==="23503"){
      switch(e.constraint){
        case "categories_parent_id_fkey":return "delete_children";
        case "products_brand_id_fkey":case "products_primary_category_id_fkey":case "product_categories_category_id_fkey":return "delete_products";
        case "page_revision_price_table_filters_category_id_fkey":case "page_revision_price_table_filters_brand_id_fkey":return "delete_filters";
        case "price_import_batches_default_category_id_fkey":case "price_import_batches_default_brand_id_fkey":return "delete_imports";
        case "category_attributes_category_id_fkey":return "delete_attributes";
        case "page_revisions_category_id_fkey":case "page_revisions_parent_content_item_id_fkey":case "page_revisions_page_content_item_id_fkey":return "delete_pages";
        case "navigation_items_target_content_item_id_fkey":return "delete_navigation";
        case "price_lists_category_id_fkey":case "price_lists_brand_id_fkey":return "delete_price_lists";
        default:return "delete_referenced";
      }
    }
    current=e.cause;
  }
  return null;
}
const pageSize = 50;
const typeOf = (kind:Kind) => kind === "categories" ? "category" : "brand";
function fields(kind:Kind) {
  return kind === "categories" ? {table:sql`public.categories`,name:sql`t.title`,nameEn:sql`NULL::text`,parent:sql`t.parent_id::text`,parentName:sql`p.title`,media:sql`t.hero_media_id::text`,alt:sql`t.hero_alt_text`,join:sql`LEFT JOIN public.categories p ON p.id=t.parent_id`} : {table:sql`public.brands`,name:sql`t.name_fa`,nameEn:sql`t.name_en`,parent:sql`NULL::text`,parentName:sql`NULL::text`,media:sql`t.logo_media_id::text`,alt:sql`t.logo_alt_text`,join:sql``};
}
function projection(kind:Kind) {
  const f=fields(kind);
  return sql`SELECT t.id::text AS id,t.content_item_id::text AS "contentId",${f.name} AS name,${f.nameEn} AS "nameEn",${f.parent} AS "parentId",${f.parentName} AS "parentName",${f.media} AS "mediaId",${f.alt} AS alt,t.sort_order AS "sortOrder",c.slug,c.canonical_path AS path,c.status,to_char(t.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS version,EXISTS(SELECT 1 FROM public.pages pg WHERE pg.content_item_id=c.id) AS "hasPage",EXISTS(SELECT 1 FROM public.page_revisions r WHERE r.page_content_item_id=c.id) AS "hasRevision",(c.status='draft' AND c.published_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.page_revisions r WHERE r.page_content_item_id=c.id)) AS "canDeleteDraft" FROM ${f.table} t JOIN public.content_items c ON c.id=t.content_item_id ${f.join}`;
}
function asItem(row:Record<string,unknown>):CatalogItem {
  for(const key of ["id","contentId","parentId","mediaId"] as const) if(row[key]!==null) try{positiveSafeInteger(row[key]);}catch{throw new ServiceError("INTERNAL");}
  return row as unknown as CatalogItem;
}
async function readItem(tx:ServiceTransaction,kind:Kind,id:string,lock=false) {
  const result=await tx.execute(sql`${projection(kind)} WHERE t.id=${id}::bigint ${lock?sql`FOR UPDATE OF t,c`:sql``}`);
  if(result.rows.length!==1)throw new ServiceError("NOT_FOUND");
  return asItem(result.rows[0]);
}
export async function listCatalog(headers:Headers,kind:Kind,input:ListInput) {
  const {read}=permissionsFor(kind); await authorizeAdminRead(headers,input.mode==="media"?[read,"media.read"]:[read]);
  const offset=(input.page-1)*pageSize;
  if(input.mode==="media"){
    const result=await db.execute(sql`SELECT id::text AS id,COALESCE(NULLIF(original_filename,''),'تصویر #' || id::text) AS name FROM public.media_assets WHERE mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif') AND (${input.q}='' OR strpos(lower(COALESCE(original_filename,'')),lower(${input.q}))>0 OR id::text=${input.q}) ORDER BY id DESC LIMIT ${pageSize+1} OFFSET ${offset}`);
    const items=result.rows.slice(0,pageSize).map(row=>{positiveSafeInteger(row.id);return {id:String(row.id),name:String(row.name)} satisfies MediaOption;});
    return {items,hasMore:result.rows.length>pageSize,page:input.page};
  }
  const f=fields(kind);
  const result=await db.execute(sql`${projection(kind)} WHERE (${input.q}='' OR strpos(lower(${f.name}),lower(${input.q}))>0 OR strpos(lower(COALESCE(${f.nameEn},'')),lower(${input.q}))>0 OR strpos(lower(c.slug),lower(${input.q}))>0 OR t.id::text=${input.q}) ORDER BY t.sort_order,t.id LIMIT ${pageSize+1} OFFSET ${offset}`);
  return {items:result.rows.slice(0,pageSize).map(asItem),hasMore:result.rows.length>pageSize,page:input.page};
}
function writePermissions(kind:Kind,mediaId:string|null|undefined):RequiredPermissions {
  const {read,write}=permissionsFor(kind); return mediaId===undefined?[read,write]:[read,write,"media.read"];
}
async function locks(tx:ServiceTransaction,kind:Kind,seo:boolean) {
  if(kind==="categories")await tx.execute(sql`SELECT pg_advisory_xact_lock(20261210,1201)`);
  if(seo)await tx.execute(sql`SELECT pg_advisory_xact_lock(20261127,1101)`);
}
async function checkParent(tx:ServiceTransaction, parentId:string|null, self?:string) {
  if(!parentId)return;
  if(self===parentId)throw new CatalogConflict("parentId","parent_self");
  const exists=await tx.execute(sql`SELECT id FROM public.categories WHERE id=${parentId}::bigint FOR KEY SHARE`);
  if(exists.rows.length!==1)throw new CatalogConflict("parentId","parent_missing");
  if(self){const result=await tx.execute(sql`WITH RECURSIVE ancestors(id) AS (SELECT ${parentId}::bigint UNION SELECT c.parent_id FROM public.categories c JOIN ancestors a ON c.id=a.id WHERE c.parent_id IS NOT NULL) SELECT id FROM ancestors WHERE id=${self}::bigint`);if(result.rows.length)throw new CatalogConflict("parentId","parent_cycle");}
}
async function checkMedia(tx:ServiceTransaction,id:string|null) {
  if(!id)return;
  const result=await tx.execute(sql`SELECT id FROM public.media_assets WHERE id=${id}::bigint AND mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif') FOR SHARE`);
  if(result.rows.length!==1)throw new CatalogConflict("mediaId","media_unavailable");
}
function snapshot(item:CatalogItem) {
  return {id:item.id,contentId:item.contentId,name:item.name,nameEn:item.nameEn,parentId:item.parentId,mediaId:item.mediaId,alt:item.alt,sortOrder:item.sortOrder,slug:item.slug,path:item.path,status:item.status,hasPage:item.hasPage};
}
export async function createCatalog(headers:Headers,kind:Kind,input:CreateInput,ctx:ApiContext) {
  const type=typeOf(kind),path=canonicalPath(kind,input.slug);
  return runAdminMutation(headers,writePermissions(kind,input.mediaId===null?undefined:input.mediaId),ctx,async tx=>{
    await locks(tx,kind,true);
    if(kind==="categories" && "parentId" in input)await checkParent(tx,input.parentId);
    await checkMedia(tx,input.mediaId);
    const collision=await tx.execute(sql`SELECT EXISTS(SELECT 1 FROM public.content_items WHERE lower(canonical_path)=lower(${path})) AS used, EXISTS(SELECT 1 FROM public.seo_redirects WHERE lower(source_path)=lower(${path})) AS redirected`);
    if(collision.rows[0].used)throw new CatalogConflict("slug","slug_taken");
    if(collision.rows[0].redirected)throw new CatalogConflict("slug","slug_redirect_reserved");
    const ci=await tx.execute(sql`INSERT INTO public.content_items(content_type,slug,canonical_path,status,robots_index) VALUES(${type},${input.slug},${path},'draft',false) RETURNING id::text`);
    const contentId=String(ci.rows[0].id);positiveSafeInteger(contentId);
    const catalog=kind==="categories" && "parentId" in input ? await tx.execute(sql`INSERT INTO public.categories(content_item_id,title,parent_id,hero_media_id,hero_alt_text,sort_order) VALUES(${contentId}::bigint,${input.name},${input.parentId}::bigint,${input.mediaId}::bigint,${input.alt},${input.sortOrder}) RETURNING id::text`) : "nameEn" in input ? await tx.execute(sql`INSERT INTO public.brands(content_item_id,name_fa,name_en,logo_media_id,logo_alt_text,sort_order) VALUES(${contentId}::bigint,${input.name},${input.nameEn||null},${input.mediaId}::bigint,${input.alt},${input.sortOrder}) RETURNING id::text`) : (()=>{throw new ServiceError("INTERNAL");})();
    const id=String(catalog.rows[0].id);positiveSafeInteger(id);
    await tx.execute(sql`INSERT INTO public.pages(content_item_id,content_type,page_type) VALUES(${contentId}::bigint,${type},${type})`);
    const after=await readItem(tx,kind,id);
    return {value:after,audit:[{entityType:type,entityId:id,action:"catalog.create",after:snapshot(after)}]};
  });
}
export async function updateCatalog(headers:Headers,kind:Kind,input:UpdateInput,ctx:ApiContext) {
  // Any media selection/removal/alt edit is part of the catalog writer domain;
  // media.read required only while attaching an existing asset (including unchanged attachment).
  return runAdminMutation(headers,writePermissions(kind,input.mediaId===null?undefined:input.mediaId),ctx,async tx=>{
    await locks(tx,kind,false);
    const before=await readItem(tx,kind,input.id,true);
    if(before.version!==input.version)throw new CatalogConflict("version","stale_version");
    if(["deleted","redirected"].includes(before.status))throw new CatalogConflict("id","status_locked");
    if(kind==="categories" && "parentId" in input)await checkParent(tx,input.parentId,input.id);
    await checkMedia(tx,input.mediaId);
    if(kind==="categories" && "parentId" in input)await tx.execute(sql`UPDATE public.categories SET title=${input.name},parent_id=${input.parentId}::bigint,hero_media_id=${input.mediaId}::bigint,hero_alt_text=${input.alt},sort_order=${input.sortOrder} WHERE id=${input.id}::bigint`);
    else if(kind==="brands" && "nameEn" in input)await tx.execute(sql`UPDATE public.brands SET name_fa=${input.name},name_en=${input.nameEn||null},logo_media_id=${input.mediaId}::bigint,logo_alt_text=${input.alt},sort_order=${input.sortOrder} WHERE id=${input.id}::bigint`);
    else throw new ServiceError("INTERNAL");
    const after=await readItem(tx,kind,input.id);
    if(before.status==="published" && JSON.stringify(snapshot(before))!==JSON.stringify(snapshot(after)))await tx.execute(sql`UPDATE public.content_items SET content_updated_at=clock_timestamp() WHERE id=${before.contentId}::bigint`);
    return {value:after,audit:[{entityType:typeOf(kind),entityId:input.id,action:"catalog.update",before:snapshot(before),after:snapshot(after)}]};
  });
}
export async function removeCatalog(headers:Headers,kind:Kind,input:RemoveInput,ctx:ApiContext) {
  return runAdminMutation(headers,writePermissions(kind,undefined),ctx,async tx=>{
    await locks(tx,kind,true);
    const before=await readItem(tx,kind,input.id,true);
    if(before.version!==input.version)throw new CatalogConflict("version","stale_version");
    if(!before.canDeleteDraft)throw new CatalogConflict("id","delete_protected");
    const redirect=await tx.execute(sql`SELECT 1 FROM public.seo_redirects WHERE lower(source_path)=lower(${before.path}) OR lower(target_path)=lower(${before.path})`);
    if(redirect.rows.length)throw new CatalogConflict("id","delete_redirect");
    // Never cascade. FKs block child categories, products, import defaults, filters, navigation and revisions.
    try {
      await tx.execute(sql`DELETE FROM public.pages WHERE content_item_id=${before.contentId}::bigint`);
      if(kind==="categories")await tx.execute(sql`DELETE FROM public.categories WHERE id=${input.id}::bigint`);
      else await tx.execute(sql`DELETE FROM public.brands WHERE id=${input.id}::bigint`);
      await tx.execute(sql`DELETE FROM public.content_items WHERE id=${before.contentId}::bigint`);
    } catch (error) {
      const reason=removalReason(error);if(reason)throw new CatalogConflict("id",reason);throw error;
    }
    return {value:{id:input.id},audit:[{entityType:typeOf(kind),entityId:input.id,action:"catalog.delete_draft",before:snapshot(before)}]};
  });
}
