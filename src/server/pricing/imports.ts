import "server-only";
import {sql} from "drizzle-orm";
import {randomUUID,createHash} from "node:crypto";
import {mkdir,writeFile,unlink,realpath} from "node:fs/promises";
import {homedir} from "node:os";
import path from "node:path";
import type {z} from "zod";
import {db} from "@/db/client";
import {authorizeAdminRead,runAdminMutation,type ServiceTransaction as Tx} from "@/server/core/admin-service";
import {ServiceError,type RequiredPermissions,type AuditEvent} from "@/server/core/contracts";
import type {ApiContext} from "@/server/core/http";
import {create,money} from "@/server/products/contracts";
import {setPrice} from "./service";
import {readSheet,MAX_FILE} from "./xlsx";
import type {upload} from "./contracts";
type Mode="price_update"|"product_create";
const required=(mode:Mode,priced=false):RequiredPermissions=>mode==="price_update"?["products.read","prices.read","prices.write","prices.import"]:priced?["products.read","products.write","products.import","prices.create_initial"]:["products.read","products.write","products.import"];
type Input=z.infer<typeof upload>;
type Preview={number:number;key:string;unit:string|null;rawUnit:string|null;amount:string|null;current:string|null;productId:string|null;history:string|null;error:string|null};
async function productByCode(tx:Tx,code:string){
 return (await tx.execute(sql`SELECT p.id::text,p.sale_unit unit,pp.amount_toman::text amount,(SELECT max(id)::text FROM price_history WHERE product_id=p.id) history FROM products p LEFT JOIN product_prices pp ON pp.product_id=p.id WHERE p.product_code=${code}`)).rows[0] as {id:string;unit:string;amount:string|null;history:string|null}|undefined;
}
async function matchLinks(tx:Tx,category:string,brand:string|null){
 if(!(await tx.execute(sql`SELECT id FROM categories WHERE id=${category} FOR KEY SHARE`)).rows.length)throw new ServiceError("CONFLICT");
 if(brand&&!(await tx.execute(sql`SELECT id FROM brands WHERE id=${brand} FOR KEY SHARE`)).rows.length)throw new ServiceError("CONFLICT");
}
export async function preview(headers:Headers,v:Input,ctx:ApiContext){
 await authorizeAdminRead(headers,required(v.mode));
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(v.file)||v.file.length%4!==0)throw new ServiceError("VALIDATION_FAILED");
 const bytes=Buffer.from(v.file,"base64");
 if(bytes.length>MAX_FILE||!bytes.length)throw new ServiceError("PAYLOAD_TOO_LARGE");
 const sheet=readSheet(bytes,v.mode);
 const needsPrice=v.mode==="product_create"&&sheet.some(r=>!!r.cells[1]);
 await authorizeAdminRead(headers,required(v.mode,needsPrice));
 const storage=process.env.KHAJI_PRIVATE_IMPORT_DIR??path.join(homedir(),".khaji-private-imports");
 // Keep uploads outside public/static paths. A deployment must mount this private directory.
 let directory=path.resolve(storage);
 const publicDir=path.resolve("public");
 if(directory===publicDir||directory.startsWith(publicDir+path.sep))throw new ServiceError("INTERNAL");
 await mkdir(directory,{recursive:true,mode:0o700});
 directory=await realpath(directory);
 const resolvedPublic=await realpath(publicDir).catch(()=>publicDir);
 if(directory===resolvedPublic||directory.startsWith(resolvedPublic+path.sep))throw new ServiceError("INTERNAL");
 const name=randomUUID()+".xlsx",file=path.join(directory,name);
 await writeFile(file,bytes,{flag:"wx",mode:0o600});
 try{
 return await runAdminMutation(headers,required(v.mode,needsPrice),ctx,async(tx,actor)=>{
  if(v.mode==="product_create")await matchLinks(tx,v.category,v.brand);
  const seen=new Map<string,number>(),rows:Preview[]=[];
  for(const r of sheet){
   const [key,amountCell,unitCell]=r.cells;const normalized=v.mode==="price_update"?key:key.toLocaleLowerCase("en-US");
   seen.set(normalized,(seen.get(normalized)??0)+1);
   const parsed=money.safeParse(amountCell);let error:string|null=null;
   const amount=parsed.success?parsed.data:null;
   let unit:string|null=null,current:string|null=null,productId:string|null=null,history:string|null=null;
   if(v.mode==="product_create"){
    const candidate=create.safeParse({name:key,category:v.category,brand:v.brand,unit:unitCell||v.unit,extra:[]});
    if(!candidate.success)error="نام یا واحد فروش نامعتبر است";
    else {
     unit=candidate.data.unit;
     if((await tx.execute(sql`SELECT 1 FROM products WHERE lower(btrim(name))=lower(${candidate.data.name}) LIMIT 1`)).rows.length)error="نام کالا از قبل وجود دارد";
    }
    if(amountCell&&!parsed.success)error="مبلغ نامعتبر است";
   }else{
    if(!/^KHJ-[1-9][0-9]{0,15}$/.test(key))error="کد کالا نامعتبر است";
    else{const p=await productByCode(tx,key);if(!p)error="کد کالا پیدا نشد";else{unit=p.unit;current=p.amount;productId=p.id;history=p.history;}}
    if(!parsed.success)error="مبلغ نامعتبر است";
   }
   rows.push({number:r.number,key,unit,rawUnit:v.mode==="product_create"?unitCell||null:null,amount,current,productId,history,error});
  }
  for(const r of rows)if((seen.get(v.mode==="price_update"?r.key:r.key.toLocaleLowerCase("en-US"))??0)>1)r.error="ورودی تکراری در فایل";
  const media=String((await tx.execute(sql`INSERT INTO media_assets(storage_key,original_filename,mime_type,byte_size,sha256_hex,uploaded_by) VALUES(${"private-import/"+name},'import.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',${bytes.length},${createHash("sha256").update(bytes).digest("hex")},${actor.userId}) RETURNING id::text`)).rows[0].id);
  const valid=rows.filter(r=>!r.error).length;
  const bid=String((await tx.execute(sql`INSERT INTO price_import_batches(source_file_media_id,created_by,import_type,default_category_id,default_brand_id,default_sale_unit,total_rows,valid_rows,error_rows) VALUES(${media},${actor.userId},${v.mode},${v.mode==="product_create"?v.category:null},${v.mode==="product_create"?v.brand:null},${v.mode==="product_create"&&v.unit?v.unit:null},${rows.length},${valid},${rows.length-valid}) RETURNING id::text`)).rows[0].id);
  for(const r of rows)await tx.execute(sql`INSERT INTO price_import_rows(batch_id,row_number,raw_product_code,raw_product_name,raw_sale_unit,product_id,proposed_amount_toman,current_amount_snapshot_toman,current_price_history_id,current_sale_unit_snapshot,validation_status,error_code,error_message) VALUES(${bid},${r.number},${v.mode==="price_update"?r.key:""},${v.mode==="product_create"?r.key:null},${r.rawUnit},${r.productId},${r.amount},${r.current},${r.history},${v.mode==="price_update"?r.unit:null},${r.error?"invalid":"valid"},${r.error?"INVALID_ROW":null},${r.error})`);
  await tx.execute(sql`UPDATE price_import_batches SET status=${valid===rows.length?"validated":"rejected"},validated_at=now() WHERE id=${bid}`);
  return {value:{id:bid,ready:valid===rows.length,rows:rows.map(({history,rawUnit,...r})=>r)},audit:[{entityType:"price_import_batch",entityId:bid,action:"import.validate",after:{mode:v.mode,total:rows.length,valid}}]};
 });
 }catch(e){try{await unlink(file);}catch{/* orphan remains private */}throw e;}
}
type Batch={id:string;mode:Mode;status:string;category:string|null;brand:string|null;unit:string|null;priced:boolean;total:number};
async function owned(headers:Headers,id:string){
 const principal=await authorizeAdminRead(headers,["products.read"]);
 const b=(await db.execute(sql`SELECT b.id::text,b.import_type mode,b.status,b.default_category_id::text category,b.default_brand_id::text brand,b.default_sale_unit unit,b.total_rows total,EXISTS(SELECT 1 FROM price_import_rows r WHERE r.batch_id=b.id AND r.proposed_amount_toman IS NOT NULL) priced FROM price_import_batches b WHERE b.id=${id} AND b.created_by=${principal.userId}`)).rows[0] as Batch|undefined;
 if(!b)throw new ServiceError("NOT_FOUND");
 await authorizeAdminRead(headers,required(b.mode,b.priced));return b;
}
export async function apply(headers:Headers,id:string,ctx:ApiContext){
 const info=await owned(headers,id);
 return runAdminMutation(headers,required(info.mode,info.priced),ctx,async(tx,actor)=>{
  const b=(await tx.execute(sql`SELECT status,created_by::text owner FROM price_import_batches WHERE id=${id} FOR UPDATE`)).rows[0];
  if(!b||b.owner!==actor.userId||b.status!=="validated")throw new ServiceError("CONFLICT");
  const rows=(await tx.execute(sql`SELECT row_number number,raw_product_code code,raw_product_name name,COALESCE(raw_sale_unit,${info.unit}) unit,product_id::text pid,proposed_amount_toman::text amount,current_amount_snapshot_toman::text current,current_price_history_id::text history,current_sale_unit_snapshot snapshot FROM price_import_rows WHERE batch_id=${id} AND validation_status='valid' ORDER BY row_number`)).rows as {number:number;code:string;name:string|null;unit:string|null;pid:string|null;amount:string|null;current:string|null;history:string|null;snapshot:string|null}[];
  if(rows.length!==info.total||!rows.length)throw new ServiceError("CONFLICT");
  const events:AuditEvent[]=[],mapping:{row:number;code:string}[]=[];
  if(info.mode==="price_update"){
   for(const r of [...rows].sort((a,b)=>Number(a.pid)-Number(b.pid))){
    await tx.execute(sql`SELECT id FROM products WHERE id=${r.pid} FOR UPDATE`);
    const product=await productByCode(tx,r.code);
    if(!product||product.id!==r.pid||product.amount!==r.current||product.history!==r.history||product.unit!==r.snapshot)throw new ServiceError("CONFLICT");
    if(await setPrice(tx,product,r.amount,actor.userId,"excel",id))events.push({entityType:"product",entityId:product.id,action:"price.excel",before:{amount:product.amount,unit:product.unit},after:{amount:r.amount,unit:product.unit,batch:id}});
    await tx.execute(sql`UPDATE price_import_rows SET validation_status='applied' WHERE batch_id=${id} AND row_number=${r.number}`);
    mapping.push({row:r.number,code:r.code});
   }
  }else{
   await matchLinks(tx,info.category!,info.brand);
   // Same advisory lock as manual creation. Sorted normalized names prevent lock inversions.
   const names=await tx.execute(sql`SELECT DISTINCT lower(raw_product_name) name FROM price_import_rows WHERE batch_id=${id} ORDER BY name`);
   for(const {name} of names.rows)await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${name},82))`);
   for(const r of rows){
    if((await tx.execute(sql`SELECT 1 FROM products WHERE lower(btrim(name))=lower(${r.name}) LIMIT 1`)).rows.length)throw new ServiceError("CONFLICT");
    const slug="product-"+randomUUID();
    const identity=(await tx.execute(sql`INSERT INTO content_items(content_type,slug,canonical_path,status,robots_index) VALUES('product',${slug},${"/internal/"+slug},'draft',false) RETURNING id::text`)).rows[0].id;
    const created=(await tx.execute(sql`INSERT INTO products(content_item_id,name,primary_category_id,brand_id,sale_unit,is_active) VALUES(${identity},${r.name},${info.category},${info.brand},${r.unit},false) RETURNING id::text,product_code code`)).rows[0] as {id:string;code:string};
    if(r.amount)await setPrice(tx,{id:created.id,unit:r.unit!,amount:null},r.amount,actor.userId,"excel",id);
    events.push({entityType:"product",entityId:created.id,action:"product.import",after:{name:r.name,unit:r.unit,category:info.category,brand:info.brand,initial:r.amount,batch:id}});
    await tx.execute(sql`UPDATE price_import_rows SET product_id=${created.id},validation_status='applied' WHERE batch_id=${id} AND row_number=${r.number}`);
    mapping.push({row:r.number,code:created.code});
   }
  }
  await tx.execute(sql`UPDATE price_import_batches SET status='applied',applied_at=now() WHERE id=${id}`);
  return {value:{id,mapping:mapping.sort((a,b)=>a.row-b.row)},audit:[{entityType:"price_import_batch",entityId:id,action:"import.apply",after:{mode:info.mode,total:rows.length}},...events]};
 });
}
export async function loadBatch(headers:Headers,id:string){
 const b=await owned(headers,id);
 const r=await db.execute(sql`SELECT row_number number,COALESCE(raw_product_name,raw_product_code) key,COALESCE(raw_sale_unit,b.default_sale_unit,current_sale_unit_snapshot) unit,proposed_amount_toman::text amount,current_amount_snapshot_toman::text current,error_message error,p.product_code code FROM price_import_rows r JOIN price_import_batches b ON b.id=r.batch_id LEFT JOIN products p ON p.id=r.product_id WHERE batch_id=${id} ORDER BY row_number`);
 return {id,status:b.status,ready:b.status==="validated",rows:r.rows as Record<string,string|number|null>[]};
}
export async function batches(headers:Headers,mode:Mode){
 const principal=await authorizeAdminRead(headers,required(mode));
 const r=await db.execute(sql`SELECT id::text,status,total_rows total,valid_rows valid,error_rows errors,created_at::text stamp FROM price_import_batches WHERE created_by=${principal.userId} AND import_type=${mode} ORDER BY id DESC LIMIT 50`);
 return {items:r.rows as Record<string,string|number>[]};
}
