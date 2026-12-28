import {publicMediaRecord} from "@/server/public/data";
import {managedMediaBytes} from "@/server/cms/media";
import {id} from "@/server/cms/contracts";
export const dynamic="force-dynamic";
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 try{
  const v=(await params).id;if(!id.safeParse(v).success)return new Response(null,{status:404,headers});
  const data=await managedMediaBytes(await publicMediaRecord(v));
  return new Response(new Uint8Array(data),{headers:{...headers,"Content-Type":"image/webp"}});
 }catch{return new Response(null,{status:404,headers});}
}
