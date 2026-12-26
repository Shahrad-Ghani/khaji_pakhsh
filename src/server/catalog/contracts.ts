import { z } from "zod";
import { positiveSafeInteger } from "@/server/core/contracts";

export const kindSchema = z.enum(["categories", "brands"]);
export type Kind = z.infer<typeof kindSchema>;
const id = z.string().refine(v => { try { positiveSafeInteger(v); return true; } catch { return false; } }, "Invalid identifier");
const label = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v));
const optionalLabel = (max: number) => z.string().trim().max(max).refine(v => !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v));
const slugSegment = /^[a-z0-9\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]+(?:-[a-z0-9\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]+)*$/u;
export const slugSchema = z.string().trim().min(1).max(120).transform(v => v.normalize("NFC").toLowerCase().replace(/ي|ى/g,"ی").replace(/ك/g,"ک")).refine(v => slugSegment.test(v), "Invalid slug");
const common = { name: label(180), sortOrder: z.number().int().min(0).max(2147483647), mediaId: id.nullable(), alt: optionalLabel(350) };
const category = z.strictObject({...common, parentId: id.nullable()});
const brand = z.strictObject({...common, nameEn: optionalLabel(180)});
const mediaCheck = (v: {mediaId: string|null, alt: string},ctx: z.RefinementCtx) => {
  if ((v.mediaId === null && v.alt !== "") || (v.mediaId !== null && v.alt === "")) ctx.addIssue({code:"custom",path:["alt"],message:"Alt required for image, empty without image"});
};
const version = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);
export const categoryCreate = category.extend({slug:slugSchema}).superRefine(mediaCheck);
export const brandCreate = brand.extend({slug:slugSchema}).superRefine(mediaCheck);
export const categoryUpdate = category.extend({id,version}).superRefine(mediaCheck);
export const brandUpdate = brand.extend({id,version}).superRefine(mediaCheck);
export const removeInput = z.strictObject({id,version});
export const listInput = z.strictObject({q:z.string().trim().max(100),page:z.coerce.number().int().min(1).max(10000),mode:z.enum(["items","media"])});
export type CreateInput = z.infer<typeof categoryCreate> | z.infer<typeof brandCreate>;
export type UpdateInput = z.infer<typeof categoryUpdate> | z.infer<typeof brandUpdate>;
export type RemoveInput = z.infer<typeof removeInput>;
export type ListInput = z.infer<typeof listInput>;
export type CatalogItem = {id:string; contentId:string; name:string; nameEn:string|null; parentId:string|null; parentName:string|null; mediaId:string|null; alt:string; sortOrder:number; slug:string; path:string; status:string; version:string; hasPage:boolean; hasRevision:boolean; canDeleteDraft:boolean};
export type MediaOption = { id:string; name:string };
export function permissionsFor(kind:Kind) {return {read: `${kind}.read`,write:`${kind}.write`};}
export function canonicalPath(kind:Kind, slug:string):string {return `/${kind}/${slugSchema.parse(slug)}`;}

/** Optional suggestion only. The operator may choose any structurally valid slug. */
export function suggestSlug(name:string):string {
  const proposed=name.normalize("NFC").toLowerCase().replace(/ي|ى/g,"ی").replace(/ك/g,"ک").replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)-(d.charCodeAt(0)>=0x6f0?0x6f0:0x660))).replace(/[^a-z0-9\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,120).replace(/-+$/g,"");
  const result=slugSchema.safeParse(proposed);return result.success?result.data:"";
}
