import {z} from "zod";
import {id,pathSchema} from "@/server/cms/contracts";
import {publicPrices} from "@/server/public/data";
export const dynamic="force-dynamic";
const query=z.strictObject({path:pathSchema,block:z.string().regex(/^[a-z][a-z0-9_-]{0,80}$/),q:z.string().trim().max(100).default(""),category:z.union([id,z.literal("")]).default(""),brand:z.union([id,z.literal("")]).default(""),page:z.coerce.number().int().min(1).max(10000).default(1),codes:z.string().max(2500).default("")});
export async function GET(request:Request){
 const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 const input=query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
 if(!input.success)return Response.json({error:"INVALID_QUERY"},{status:400,headers});
 const v=input.data,codes=v.codes?v.codes.split(","):[];
 if(codes.length>100||codes.some(c=>!/^KHJ-[1-9]\d{0,15}$/.test(c)))return Response.json({error:"INVALID_QUERY"},{status:400,headers});
 try{const data=await publicPrices(v.path,v.block,v.q,v.category,v.brand,v.page,codes);
 return Response.json(data??{error:"NOT_FOUND"},{status:data?200:404,headers});}
 catch{return Response.json({error:"UNAVAILABLE"},{status:503,headers});}
}
