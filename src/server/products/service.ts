import "server-only";
import {randomUUID,createHash} from "node:crypto";
import {sql} from "drizzle-orm";
import type {z} from "zod";
import {db} from "@/db/client";
import {authorizeAdminRead,runAdminMutation,type ServiceTransaction as Tx} from "@/server/core/admin-service";
import {ServiceError,type AuditEvent,type RequiredPermissions,positiveSafeInteger} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import type {Row,query,edit,create,status} from "./contracts";
class Conflict extends ServiceError{
  override readonly issues;
  constructor(code:string,path="version"){super("CONFLICT");this.issues=[{path,code}];}
}
const write:RequiredPermissions=["products.read","products.write"];
const projection=sql`SELECT p.id::text,p.product_code code,p.name,p.sale_unit unit,p.is_active active,
 p.primary_category_id::text category,p.brand_id::text brand,c.title "categoryName",b.name_fa "brandName",
 array(select category_id::text from product_categories where product_id=p.id order by category_id) extra,
 array(select x.title from product_categories pc join categories x on x.id=pc.category_id where pc.product_id=p.id order by pc.category_id) "extraNames",
 pp.amount_toman::text amount,pp.product_id is not null priced,
 p.updated_at::text stamp,(select max(h.id)::text from price_history h where h.product_id=p.id) history
 FROM products p JOIN categories c ON c.id=p.primary_category_id LEFT JOIN brands b ON b.id=p.brand_id
 LEFT JOIN product_prices pp ON pp.product_id=p.id`;
function dto(r:Record<string,unknown>,prices:boolean):Row{
 const {stamp,history,...rest}=r;
 positiveSafeInteger(r.id);
 const version=createHash("sha256").update(JSON.stringify([r.id,stamp,history,r.extra])).digest("hex");
 return {...rest,version,amount:prices?r.amount:null} as Row;
}
export async function list(headers:Headers,q:z.infer<typeof query>){
 const user=await authorizeAdminRead(headers,["products.read"]);
 const prices=user.permissions.includes("prices.read");
 if(q.priced&&!prices)throw new ServiceError("FORBIDDEN");
 const rows=await db.execute(sql`${projection} WHERE (strpos(lower(p.name),lower(${q.q}))>0 OR strpos(lower(p.product_code),lower(${q.q}))>0)
 ${q.category?sql`AND (p.primary_category_id=${q.category} OR EXISTS(SELECT 1 FROM product_categories pc WHERE pc.product_id=p.id AND pc.category_id=${q.category}))`:sql``}
 ${q.brand?sql`AND p.brand_id=${q.brand}`:sql``}
 ${q.active?sql`AND p.is_active=${q.active==="yes"}`:sql``}
 ${q.priced?sql`AND (pp.product_id IS NOT NULL)=${q.priced==="yes"}`:sql``}
 ORDER BY p.id DESC LIMIT 26 OFFSET ${(q.page-1)*25}`);
 return {items:rows.rows.slice(0,25).map(r=>dto(r,prices)),more:rows.rows.length>25,prices};
}
export async function read(tx:Tx,id:string,version?:string){
 if(version)await tx.execute(sql`SELECT id FROM products WHERE id=${id} FOR UPDATE`);
 const r=(await tx.execute(sql`${projection} WHERE p.id=${id}`)).rows[0];
 if(!r)throw new ServiceError("NOT_FOUND");
 const row=dto(r,true);
 if(version&&version!==row.version)throw new Conflict("stale");
 return row;
}
type Fields=z.infer<typeof create>|z.infer<typeof edit>;
async function checkLinks(tx:Tx,v:Fields){
 const cats=[v.category,...v.extra];
 const found=await tx.execute(sql`SELECT id FROM categories WHERE id IN (${sql.join(cats.map(x=>sql`${x}`),sql`,`)}) ORDER BY id FOR KEY SHARE`);
 if(found.rows.length!==cats.length)throw new Conflict("missingCategory","category");
 if(v.brand&&!(await tx.execute(sql`SELECT id FROM brands WHERE id=${v.brand} FOR KEY SHARE`)).rows.length)throw new Conflict("missingBrand","brand");
}
async function links(tx:Tx,id:string,v:Fields){
 await tx.execute(sql`DELETE FROM product_categories WHERE product_id=${id}`);
 if(v.extra.length)await tx.execute(sql`INSERT INTO product_categories(product_id,category_id) VALUES ${sql.join(v.extra.map(x=>sql`(${id},${x})`),sql`,`)}`);
}
async function history(tx:Tx,id:string,user:string,old:string|null,next:string,from:string,to:string){
 await tx.execute(sql`INSERT INTO price_history(product_id,old_amount_toman,new_amount_toman,change_source,changed_by,old_sale_unit,new_sale_unit)
 VALUES(${id},${old},${next},'manual',${user},${from},${to})`);
}
function snapshot(r:Row){return {name:r.name,code:r.code,category:r.category,brand:r.brand,extra:r.extra,unit:r.unit,active:r.active};}
export function add(headers:Headers,v:z.infer<typeof create>,ctx:ApiContext){
 return runAdminMutation(headers,v.initial?["products.read","products.write","prices.create_initial"]:write,ctx,async(tx,actor)=>{
  await checkLinks(tx,v);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(lower(${v.name}),82))`);
  if(!v.confirmSimilar&&(await tx.execute(sql`SELECT 1 FROM products WHERE lower(btrim(name))=lower(${v.name}) LIMIT 1`)).rows.length)throw new Conflict("similar","name");
  const slug="product-"+randomUUID();
  const identity=(await tx.execute(sql`INSERT INTO content_items(content_type,slug,canonical_path,status,robots_index) VALUES('product',${slug},${"/internal/"+slug},'draft',false) RETURNING id::text`)).rows[0].id;
  const id=String((await tx.execute(sql`INSERT INTO products(content_item_id,name,primary_category_id,brand_id,sale_unit,is_active) VALUES(${identity},${v.name},${v.category},${v.brand},${v.unit},false) RETURNING id::text`)).rows[0].id);
  await links(tx,id,v);
  if(v.initial){
   await history(tx,id,actor.userId,null,v.initial,v.unit,v.unit);
   await tx.execute(sql`INSERT INTO product_prices(product_id,amount_toman,updated_by) VALUES(${id},${v.initial},${actor.userId})`);
  }
  const r=await read(tx,id);
  return {value:{id,code:r.code},audit:[{entityType:"product",entityId:id,action:"product.create",after:{...snapshot(r),initial:v.initial??null}}]};
 });
}
export function update(headers:Headers,v:z.infer<typeof edit>,ctx:ApiContext){
 return runAdminMutation(headers,v.replacement?["products.read","products.write","prices.read","prices.write"]:write,ctx,async(tx,actor)=>{
  const old=await read(tx,v.id,v.version);
  await checkLinks(tx,v);
  const requiresPrice=old.priced&&v.unit!==old.unit;
  if(requiresPrice!==!!v.replacement)throw new Conflict("unitPrice","unit");
  if(v.replacement)await history(tx,v.id,actor.userId,old.amount,v.replacement,old.unit,v.unit);
  await tx.execute(sql`UPDATE products SET name=${v.name},brand_id=${v.brand},primary_category_id=${v.category},sale_unit=${v.unit} WHERE id=${v.id}`);
  if(v.replacement)await tx.execute(sql`UPDATE product_prices SET amount_toman=${v.replacement},updated_by=${actor.userId} WHERE product_id=${v.id}`);
  await links(tx,v.id,v);
  const r=await read(tx,v.id);
  return {value:{id:r.id,code:r.code},audit:[{entityType:"product",entityId:r.id,action:"product.update",before:{...snapshot(old),...(v.replacement?{amount:old.amount}:{})},after:{...snapshot(r),...(v.replacement?{amount:v.replacement}:{})}}]};
 });
}
export function toggle(headers:Headers,v:z.infer<typeof status>,ctx:ApiContext){
 return runAdminMutation(headers,write,ctx,async tx=>{
  const events:AuditEvent[]=[];
  for(const item of [...v.items].sort((a,b)=>Number(a.id)-Number(b.id))){
   const old=await read(tx,item.id,item.version);
   if(old.active===v.active)continue;
   await tx.execute(sql`UPDATE products SET is_active=${v.active} WHERE id=${item.id}`);
   events.push({entityType:"product",entityId:item.id,action:"product.status",before:{active:old.active},after:{active:v.active}});
  }
  if(!events.length)throw new Conflict("unchanged");
  return {value:{count:events.length},audit:events as [AuditEvent,...AuditEvent[]]};
 });
}
export async function exportRows(headers:Headers,q:z.infer<typeof query>,limit:number,offset:number,requirePrices:boolean){
 const user=await authorizeAdminRead(headers,requirePrices?["products.read","prices.read"]:["products.read"]);
 const prices=user.permissions.includes("prices.read");if(q.priced&&!prices)throw new ServiceError("FORBIDDEN");
 const rows=await db.execute(sql`${projection} WHERE (strpos(lower(p.name),lower(${q.q}))>0 OR strpos(lower(p.product_code),lower(${q.q}))>0)
 ${q.category?sql`AND (p.primary_category_id=${q.category} OR EXISTS(SELECT 1 FROM product_categories pc WHERE pc.product_id=p.id AND pc.category_id=${q.category}))`:sql``}
 ${q.brand?sql`AND p.brand_id=${q.brand}`:sql``}
 ${q.active?sql`AND p.is_active=${q.active==="yes"}`:sql``}
 ${q.priced?sql`AND (pp.product_id IS NOT NULL)=${q.priced==="yes"}`:sql``}
 ORDER BY p.id DESC LIMIT ${limit+1} OFFSET ${offset}`);
 return {items:rows.rows.slice(0,limit).map(r=>dto(r,prices)),more:rows.rows.length>limit,prices};
}
