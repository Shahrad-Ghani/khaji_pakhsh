import {z} from "zod";
import {id,requiredLabel} from "@/server/cms/contracts";
const role=z.enum(["super_admin","catalog_manager","price_manager","content_editor","seo_editor"]);
const roles=z.array(role).min(1).max(5).refine(a=>new Set(a).size===a.length);
const email=z.email().max(180).transform(v=>v.trim().toLowerCase());
const pass=z.string().min(15).max(128).refine(v=>v.trim()===v&&!/[\x00-\x1f]/.test(v));
export const userAction=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("create"),name:requiredLabel(180),email,roles,password:pass}),
 z.strictObject({action:z.literal("update"),id,version:z.string().regex(/^[a-f0-9]{64}$/),name:requiredLabel(180),roles,active:z.boolean()}),
 z.strictObject({action:z.literal("reset"),id,version:z.string().regex(/^[a-f0-9]{64}$/),password:pass}),
 z.strictObject({action:z.literal("revoke"),id,version:z.string().regex(/^[a-f0-9]{64}$/)})
]);
export type UserAction=z.infer<typeof userAction>;
export const auditQuery=z.strictObject({q:z.string().trim().max(100).default(""),actor:z.string().trim().max(100).default(""),action:z.string().trim().max(100).default(""),from:z.union([z.iso.date(),z.literal("")]).default(""),to:z.union([z.iso.date(),z.literal("")]).default(""),page:z.coerce.number().int().min(1).max(100000).default(1)});
export const backupAction=z.discriminatedUnion("action",[z.strictObject({action:z.literal("create")}),z.strictObject({action:z.literal("verify"),id:z.uuid()})]);
