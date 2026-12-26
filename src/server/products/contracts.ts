import {z} from "zod";
import {positiveSafeInteger} from "@/server/core/contracts";
const id=z.string().refine(v=>{try{positiveSafeInteger(v);return true;}catch{return false;}});
const label=(n:number)=>z.string().trim().min(1).max(n).regex(/^[^\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]+$/u).regex(/[\p{L}\p{N}]/u);
export function digits(value:string){return value.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)-(d.charCodeAt(0)>=1776?1776:1632)));}
export const money=z.string().trim().max(24).transform(digits).refine(v=>/^[1-9]\d*$|^[1-9]\d{0,2}([,٬]\d{3})+$/.test(v)).transform(v=>v.replace(/[,٬]/g,"")).pipe(id);
const base={name:label(240),category:id,brand:id.nullable(),unit:label(40),extra:z.array(id).max(30)};
const distinct=(v:{category:string;extra:string[]})=>new Set([v.category,...v.extra]).size===1+v.extra.length;
const ref=z.strictObject({id,version:z.string().regex(/^[a-f0-9]{64}$/)});
export const create=z.strictObject({...base,initial:money.optional(),confirmSimilar:z.boolean().optional()}).refine(distinct,{path:["extra"]});
export const edit=z.strictObject({...base,...ref.shape,replacement:money.optional()}).refine(distinct,{path:["extra"]});
export const status=z.strictObject({active:z.boolean(),items:z.array(ref).min(1).max(25).refine(a=>new Set(a.map(i=>i.id)).size===a.length)});
export const query=z.strictObject({q:z.string().trim().max(100).default(""),page:z.coerce.number().int().min(1).max(100000).default(1),active:z.enum(["yes","no"]).optional(),priced:z.enum(["yes","no"]).optional(),category:id.optional(),brand:id.optional()});
export type Row={id:string;code:string;name:string;category:string;brand:string|null;extra:string[];extraNames:string[];unit:string;active:boolean;amount:string|null;priced:boolean;version:string;categoryName:string;brandName:string|null};
