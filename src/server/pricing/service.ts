import "server-only";
import {sql} from "drizzle-orm";
import type {z} from "zod";
import {db} from "@/db/client";
import {authorizeAdminRead,runAdminMutation,type ServiceTransaction as Tx} from "@/server/core/admin-service";
import {ServiceError} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import {read} from "@/server/products/service";
import type {manual,rollback,page} from "./contracts";
export async function setPrice(tx:Tx,row:{id:string;unit:string;amount:string|null},next:string|null,actor:string,source:"manual"|"clear"|"rollback"|"excel",batch:string|null=null){
 if(row.amount===next)return false;
 await tx.execute(sql`INSERT INTO price_history(product_id,old_amount_toman,new_amount_toman,old_sale_unit,new_sale_unit,change_source,changed_by,import_batch_id) VALUES(${row.id},${row.amount},${next},${row.unit},${row.unit},${source},${actor},${batch})`);
 if(next===null)await tx.execute(sql`DELETE FROM product_prices WHERE product_id=${row.id}`);
 else await tx.execute(sql`INSERT INTO product_prices(product_id,amount_toman,updated_by) VALUES(${row.id},${next},${actor}) ON CONFLICT(product_id) DO UPDATE SET amount_toman=excluded.amount_toman,updated_by=excluded.updated_by,updated_at=now()`);
 return true;
}
export function change(headers:Headers,v:z.infer<typeof manual>|z.infer<typeof rollback>,ctx:ApiContext){
 return runAdminMutation(headers,["products.read","prices.read","prices.write"],ctx,async(tx,actor)=>{
  const row=await read(tx,v.id,v.version);
  let next:string|null,source:"manual"|"clear"|"rollback";
  if("historyId" in v){
   const h=(await tx.execute(sql`SELECT old_amount_toman::text amount,old_sale_unit unit FROM price_history WHERE id=${v.historyId} AND product_id=${v.id}`)).rows[0];
   if(!h)throw new ServiceError("NOT_FOUND");
   if(h.unit!==row.unit)throw new ServiceError("CONFLICT");
   next=h.amount as string|null;source="rollback";
  }else{next=v.amount;source=next===null?"clear":"manual";}
  if(!await setPrice(tx,row,next,actor.userId,source))throw new ServiceError("CONFLICT");
  return {value:{id:row.id},audit:[{entityType:"product",entityId:row.id,action:"price."+source,before:{amount:row.amount,unit:row.unit},after:{amount:next,unit:row.unit,...("historyId" in v?{historyId:v.historyId}:{})}}]};
 });
}
export async function listHistory(headers:Headers,v:z.infer<typeof page>){
 await authorizeAdminRead(headers,["prices.read"]);
 const r=await db.execute(sql`SELECT h.id::text, p.id::text "productId",p.product_code code,p.name,h.old_amount_toman::text "old",h.new_amount_toman::text "next",h.old_sale_unit "oldUnit",h.new_sale_unit "newUnit",h.change_source source,h.import_batch_id::text batch,a.display_name actor,h.changed_at::text stamp FROM price_history h JOIN products p ON p.id=h.product_id JOIN admin_users a ON a.id=h.changed_by WHERE (strpos(lower(p.product_code),lower(${v.q}))>0 OR strpos(lower(p.name),lower(${v.q}))>0) AND strpos(lower(a.display_name),lower(${v.actor}))>0 ${v.source?sql`AND h.change_source=${v.source}`:sql``} ${v.from?sql`AND h.changed_at>=${v.from}::date::timestamp AT TIME ZONE 'Asia/Tehran'`:sql``} ${v.to?sql`AND h.changed_at<(${v.to}::date+1)::timestamp AT TIME ZONE 'Asia/Tehran'`:sql``} ${v.category?sql`AND p.primary_category_id=${v.category}`:sql``} ${v.brand?sql`AND p.brand_id=${v.brand}`:sql``} ORDER BY h.id DESC LIMIT 26 OFFSET ${(v.page-1)*25}`);
 return {items:r.rows.slice(0,25).map(x=>x as Record<string,string|null>),more:r.rows.length>25};
}
