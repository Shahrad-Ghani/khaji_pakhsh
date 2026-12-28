import "server-only";
import {cache} from "react";
import {pool} from "@/db/client";
import type {PoolClient} from "pg";
import {body,seo,setting,pageType,pathSchema,validateLayout,https,anchorHome} from "../cms/contracts";
import type {PublicPage,PublicSite,CatalogLink,MenuLink,PriceResult} from "./contracts";
const published="c.status='published' AND r.revision_status='published' AND r.canonical_path=c.canonical_path";
const join="content_items c JOIN pages p ON p.content_item_id=c.id JOIN page_revisions r ON r.page_content_item_id=c.id";
export async function readSnapshot<T>(fn:(q:PoolClient)=>Promise<T>){
 const q=await pool.connect();try{await q.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");const result=await fn(q);await q.query("COMMIT");return result;}catch(e){await q.query("ROLLBACK").catch(()=>{});throw e;}finally{q.release();}
}
async function readPage(q:PoolClient,path:string):Promise<PublicPage|null>{
 if(!pathSchema.safeParse(path).success)return null;
 const x=(await q.query(`SELECT c.id::text, r.id::text revision,p.page_type type,c.canonical_path path,r.*,COALESCE(c.content_updated_at,r.published_at)::text stamp FROM ${join} WHERE ${published} AND c.canonical_path=$1`,[path])).rows[0];
 if(!x)return null;
 const type=pageType.parse(x.type);
 const m=(await q.query("SELECT block_key,media_id::text,alt_text,is_decorative FROM page_revision_media WHERE revision_id=$1 AND sort_order=0",[x.revision])).rows;
 const f=(await q.query("SELECT block_key,category_id::text,brand_id::text,include_descendants FROM page_revision_price_table_filters WHERE revision_id=$1",[x.revision])).rows;
 const b=body.parse({title:x.title,h1:x.h1_override??"",slug:x.slug,category:x.category_id?String(x.category_id):null,parent:x.parent_content_item_id?String(x.parent_content_item_id):null,blocks:x.blocks,media:Object.fromEntries(m.map(y=>[y.block_key,{mediaId:y.media_id,alt:y.alt_text,decorative:y.is_decorative}])),filters:Object.fromEntries(f.map(y=>[y.block_key,{category:y.category_id,brand:y.brand_id,descendants:y.include_descendants}]))});
 validateLayout(type,b,true);
 return {id:String(x.page_content_item_id),revision:x.revision,type,path:x.path,body:b,seo:seo.parse({seoTitle:x.seo_title??"",description:x.meta_description??"",canonical:x.canonical_url_override??"",index:x.robots_index,follow:x.robots_follow,ogTitle:x.og_title??"",ogDescription:x.og_description??"",ogImage:x.og_image_media_id?String(x.og_image_media_id):null,ogAlt:x.og_image_alt_text??""}),updated:x.stamp};
}
async function readSite(q:PoolClient):Promise<PublicSite>{
 const s=(await q.query("SELECT setting_value FROM site_settings WHERE setting_key='site.profile'")).rows[0];
 const settings=s?setting.parse(s.setting_value):{siteName:"خاجی پخش",salesPhone:"",address:"",mapUrl:"",footerText:"",email:"",logo:null,logoAlt:""};
 const catalog=async(kind:"category"|"brand"):Promise<CatalogLink[]>=>{
  const cat=kind==="category";
  const rows=(await q.query(`SELECT k.id::text,c.id::text content_id,${cat?"k.title":"k.name_fa"} name,c.canonical_path path,${cat?"k.hero_media_id":"k.logo_media_id"}::text image,${cat?"k.hero_alt_text":"k.logo_alt_text"} alt FROM ${join} JOIN ${cat?"categories":"brands"} k ON k.content_item_id=c.id WHERE ${published} AND p.page_type=$1 ORDER BY k.sort_order,k.id`,[kind])).rows;
  return rows.filter(x=>pathSchema.safeParse(x.path).success).map(x=>({id:x.id,contentId:x.content_id,name:x.name,path:x.path,image:x.image?{id:x.image,alt:x.alt??""}:null}));
 };
 const [categories,brands]=[await catalog("category"),await catalog("brand")];
 const rows=(await q.query(`SELECT i.id::text,i.parent_item_id::text parent,i.label,i.external_url,i.target_anchor,m.code,c.canonical_path path,p.page_type type FROM navigation_items i JOIN navigation_menus m ON m.id=i.menu_id LEFT JOIN (${join}) ON c.id=i.target_content_item_id AND ${published} WHERE i.is_visible AND m.code IN ('header','footer') ORDER BY i.sort_order,i.id`)).rows;
 function menu(code:string,parent:string|null=null,depth=0):MenuLink[]{
  if(depth>=3)return [];
  return rows.filter(x=>x.code===code&&x.parent===parent).flatMap(x=>{
   let href="";
   if(x.path&&pathSchema.safeParse(x.path).success){
    const a=x.target_anchor;
    if(a&&!((x.type==="home"&&anchorHome.includes(a))||(x.type==="category"&&a==="category-prices")||(x.type==="contact"&&a==="store-location")))return [];
    href=x.path+(a?"#"+a:"");
   }else if(https.safeParse(x.external_url).success)href=x.external_url;
   if(!href)return [];
   return [{id:x.id,label:x.label,href,children:menu(code,x.id,depth+1)}];
  });
 }
 return {settings,categories,brands,header:menu("header"),footer:menu("footer")};
}
export const publicSite=cache(()=>readSnapshot(readSite));
export const publicPage=cache((path:string)=>readSnapshot(q=>readPage(q,path)));
export const publicView=cache((path:string)=>readSnapshot(async q=>{
 const page=await readPage(q,path),site=await readSite(q);
 const children=page?(await q.query(`SELECT c.id::text,c.canonical_path path,r.title name,p.page_type type,COALESCE(r.meta_description,'') summary,m.media_id::text image,COALESCE(m.alt_text,'') alt FROM ${join}
 LEFT JOIN page_revision_media m ON m.revision_id=r.id AND m.block_key='featured' AND m.sort_order=0
 LEFT JOIN categories k ON k.content_item_id=c.id
 WHERE ${published} AND c.id<>$1 AND (r.parent_content_item_id=$1 OR (p.page_type='article' AND r.category_id=(SELECT id FROM categories WHERE content_item_id=$1)) OR (p.page_type='category' AND k.parent_id=(SELECT id FROM categories WHERE content_item_id=$1)))
 ORDER BY CASE WHEN p.page_type='category' THEN 0 ELSE 1 END,c.id LIMIT 100`,[page.id])).rows.filter(x=>pathSchema.safeParse(x.path).success).map(x=>({id:String(x.id),path:String(x.path),name:String(x.name),type:String(x.type),summary:String(x.summary),image:x.image?{id:String(x.image),alt:String(x.alt)}:null})):[];
 const ancestors=page?(await q.query(`WITH RECURSIVE tree(id,path,name,parent,depth,seen) AS (
 SELECT c.id,c.canonical_path,r.title,r.parent_content_item_id,1,ARRAY[c.id] FROM ${join} WHERE ${published} AND c.id=(SELECT parent_content_item_id FROM page_revisions WHERE id=$1)
 UNION ALL SELECT c.id,c.canonical_path,r.title,r.parent_content_item_id,t.depth+1,t.seen||c.id FROM ${join} JOIN tree t ON t.parent=c.id WHERE ${published} AND t.depth<15 AND NOT c.id=ANY(t.seen))
 SELECT path,name FROM tree ORDER BY depth DESC`,[page.revision])).rows.filter(x=>pathSchema.safeParse(x.path).success&&x.path!=="/").map(x=>({path:String(x.path),name:String(x.name)})):[];
 return {page,site,children,ancestors};
}));
export async function publicPrices(path:string,block:string,search="",category="",brand="",page=1,codes:string[]=[]):Promise<PriceResult|null>{
 return readSnapshot(async q=>{
  const p=await readPage(q,path);
  if(!p||!p.body.blocks.some(b=>b.type==="price_table"&&b.id===block))return null;
  const f=p.body.filters[block];
  const sql=`WITH RECURSIVE scope(id) AS (
   SELECT id FROM categories WHERE id=$1::bigint UNION SELECT k.id FROM categories k JOIN scope s ON k.parent_id=s.id WHERE $2::boolean
  ), matches AS (
   SELECT a.id::text id,a.product_code code,a.name product,COALESCE(k.title,'—') "group",COALESCE(b.name_fa,'—') brand,a.sale_unit unit,pp.amount_toman::text price
   FROM products a LEFT JOIN product_prices pp ON pp.product_id=a.id
   LEFT JOIN (categories k JOIN content_items kc ON kc.id=k.content_item_id AND kc.status='published' JOIN page_revisions kr ON kr.page_content_item_id=kc.id AND kr.revision_status='published' AND kr.canonical_path=kc.canonical_path) ON k.id=a.primary_category_id
   LEFT JOIN (brands b JOIN content_items bc ON bc.id=b.content_item_id AND bc.status='published' JOIN page_revisions br ON br.page_content_item_id=bc.id AND br.revision_status='published' AND br.canonical_path=bc.canonical_path) ON b.id=a.brand_id
   WHERE a.is_active
   AND ($1::bigint IS NULL OR a.primary_category_id IN(SELECT id FROM scope) OR EXISTS(SELECT 1 FROM product_categories pc WHERE pc.product_id=a.id AND pc.category_id IN(SELECT id FROM scope)))
   AND ($3::bigint IS NULL OR a.brand_id=$3)
   AND ($4='' OR strpos(lower(translate(concat_ws(' ',a.name,a.product_code,k.title,b.name_fa,a.sale_unit),'يك','یک')),lower(translate($4,'يك','یک')))>0)
   AND ($5::bigint IS NULL OR k.id=$5 OR EXISTS(SELECT 1 FROM product_categories pc JOIN categories ck ON ck.id=pc.category_id JOIN content_items cc ON cc.id=ck.content_item_id AND cc.status='published' WHERE pc.product_id=a.id AND ck.id=$5))
   AND ($6::bigint IS NULL OR b.id=$6)
   AND (cardinality($7::text[])=0 OR a.product_code=ANY($7::text[]))
  ) SELECT *,count(*) OVER()::text total FROM matches ORDER BY id::bigint LIMIT $8 OFFSET $9`;
  const limit=codes.length?100:50;
  const rows=(await q.query(sql,[f.category,f.descendants,f.brand,search,category||null,brand||null,codes,limit,(page-1)*limit])).rows;
  const total=Number(rows[0]?.total??0);
  return {rows:rows.map(({total,...x})=>x),total,page,more:page*limit<total};
 });
}
export async function publicLocations(){
 return readSnapshot(async q=>(await q.query(`SELECT c.canonical_path path,c.canonical_url_override canonical,COALESCE(c.content_updated_at,r.published_at)::text updated FROM ${join} WHERE ${published} AND c.robots_index AND r.robots_index ORDER BY c.id`)).rows.filter(x=>pathSchema.safeParse(x.path).success));
}
export async function publicMediaRecord(id:string){
 return (await pool.query(`SELECT m.storage_key key,m.byte_size::text size,m.sha256_hex hash FROM media_assets m WHERE m.id=$1 AND m.mime_type='image/webp' AND (
 EXISTS(SELECT 1 FROM ${join} WHERE ${published} AND (r.og_image_media_id=m.id OR EXISTS(SELECT 1 FROM page_revision_media x WHERE x.revision_id=r.id AND x.media_id=m.id)))
 OR EXISTS(SELECT 1 FROM ${join} JOIN categories k ON k.content_item_id=c.id WHERE ${published} AND k.hero_media_id=m.id)
 OR EXISTS(SELECT 1 FROM ${join} JOIN brands k ON k.content_item_id=c.id WHERE ${published} AND k.logo_media_id=m.id)
 OR EXISTS(SELECT 1 FROM site_settings WHERE setting_key='site.profile' AND setting_value->>'logo'=m.id::text))`,[id])).rows[0];
}
