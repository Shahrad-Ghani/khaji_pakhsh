import {mediaBytes} from "@/server/cms/media";
import {id} from "@/server/cms/contracts";
import {parseInput} from "@/server/core/http";
import {normalizeServiceError} from "@/server/core/contracts";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(r:Request,{params}:{params:Promise<{id:string}>}){
 try{const bytes=await mediaBytes(r.headers,parseInput(id,(await params).id));return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"image/webp","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'","Cross-Origin-Resource-Policy":"same-origin"}});}
 catch(e){return new Response(null,{status:normalizeServiceError(e).status,headers:{"Cache-Control":"no-store"}});}
}
