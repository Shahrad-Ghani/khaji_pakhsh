import {z} from "zod";
import {runAdminApi,parseInput} from "@/server/core/http";
import {ServiceError} from "@/server/core/contracts";
import {query} from "@/server/products/contracts";
import {exportRows} from "@/server/products/service";
import {workbook,csv} from "@/server/pricing/write-xlsx";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(r:Request){
 // Authorization and errors use the normal HTTP boundary. The data buffer never passes through JSON.
 let output:Uint8Array|undefined,mime="",filename="";
 const checked=await runAdminApi(r,async()=>{
  const p=new URL(r.url).searchParams;
  const kind=parseInput(z.enum(["csv","xlsx","price"]),p.get("format")??"csv");p.delete("format");
  const part=parseInput(z.coerce.number().int().min(1).max(100000),p.get("part")??"1");p.delete("part");
  const q=parseInput(query,Object.fromEntries(p));const limit=kind==="price"?250:10000;
  const result=await exportRows(r.headers,q,limit,(part-1)*limit,kind==="price");
  if(kind!=="price"&&result.more)throw new ServiceError("VALIDATION_FAILED",[{path:"export",code:"export_limit"}]);
  const cells=kind==="price"?[["product_code","amount_toman","product_name","sale_unit","current_amount_toman"],...result.items.map(x=>[x.code,x.amount??"",x.name,x.unit,x.amount??""])]:[["product_code","product_name","category","brand","sale_unit","active",...(result.prices?["amount_toman"]:[])],...result.items.map(x=>[x.code,x.name,x.categoryName,x.brandName??"",x.unit,x.active?"yes":"no",...(result.prices?[x.amount??""]:[])])];
  filename=kind==="price"?"khaji-price-update-"+part+".xlsx":kind==="csv"?"khaji-products.csv":"khaji-products.xlsx";
  mime=kind==="csv"?"text/csv;charset=utf-8":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  output=new Uint8Array(kind==="csv"?Buffer.from(csv(cells)):workbook(cells));
  if(kind==="price"&&output.byteLength>512*1024)throw new ServiceError("PAYLOAD_TOO_LARGE");
  return {data:{more:result.more}};
 });
 if(!checked.ok||!output)return checked;
 return new Response(output as Uint8Array<ArrayBuffer>,{headers:{"Content-Type":mime,"Content-Disposition":'attachment; filename="'+filename+'"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Request-Id":checked.headers.get("X-Request-Id")??""}});
}
