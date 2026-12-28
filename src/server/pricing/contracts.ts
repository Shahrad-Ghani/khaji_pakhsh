import {z} from "zod";
import {positiveSafeInteger} from "@/server/core/contracts";
import {money} from "../products/contracts";
export const id=z.string().refine(v=>{try{positiveSafeInteger(v);return true;}catch{return false;}});
const version=z.string().regex(/^[a-f0-9]{64}$/);
export const manual=z.strictObject({id,version,amount:money.nullable()});
export const rollback=z.strictObject({id,version,historyId:id});
export const page=z.strictObject({q:z.string().trim().max(100).default(""),page:z.coerce.number().int().min(1).max(100000).default(1),actor:z.string().max(100).default(""),source:z.enum(["","manual","excel","rollback","clear"]).default(""),from:z.union([z.iso.date(),z.literal("")]).default(""),to:z.union([z.iso.date(),z.literal("")]).default(""),category:id.optional(),brand:id.optional()});
export const upload=z.discriminatedUnion("mode",[
 z.strictObject({mode:z.literal("product_create"),file:z.string().max(700000),category:id,brand:id.nullable(),unit:z.string().trim().max(40).regex(/^[^\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]*$/u)}),
 z.strictObject({mode:z.literal("price_update"),file:z.string().max(700000)})
]);
export const batch=z.strictObject({id});
