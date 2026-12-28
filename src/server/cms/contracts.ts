import {z} from "zod";
import {positiveSafeInteger,ServiceError} from "@/server/core/contracts";
import {slugSchema} from "../catalog/contracts";

export const id=z.string().refine(v=>{try{positiveSafeInteger(v);return true;}catch{return false;}});
const safe=(max:number)=>z.string().max(max).refine(v=>!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(v));
export const label=(max:number)=>safe(max).transform(v=>v.trim()).refine(v=>!/[\r\n\t]/.test(v));
export const requiredLabel=(max:number)=>label(max).refine(v=>v.length>0);
export const https=z.string().max(2048).refine(v=>{try{const u=new URL(v);return /^https:\/\//i.test(v)&&u.protocol==="https:"&&!!u.hostname&&!u.username&&!u.password&&!/[\s\\]/u.test(v);}catch{return false;}});
export const pathSchema=z.string().max(600).refine(v=>v==="/"||(/^\/[a-z0-9\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc-]+(?:\/[a-z0-9\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc-]+)*$/iu.test(v)&&!/^\/(?:admin|api|_next|internal|images|fonts|uploads|media)(?:\/|$)/i.test(v)));
const link=z.union([https,pathSchema,z.literal("")]);
export const run=z.strictObject({text:safe(2000),bold:z.boolean(),italic:z.boolean(),underline:z.boolean(),link,font:z.enum(["site","sans","serif","mono"]).optional(),size:z.enum(["small","normal","large","xlarge","display"]).optional(),color:z.enum(["default","black","gold","red","blue","green"]).optional()});
export const doc=z.array(z.strictObject({kind:z.enum(["p","h2","h3","h4","ul","ol"]),runs:z.array(run).min(1).max(100),align:z.enum(["right","center","left","justify"]).optional(),direction:z.enum(["rtl","ltr"]).optional()})).max(150);
export const placement=z.strictObject({mediaId:id,alt:label(350),decorative:z.boolean()}).refine(v=>v.decorative?v.alt==="":!!v.alt,{path:["alt"]});
export const filter=z.strictObject({category:id.nullable(),brand:id.nullable(),descendants:z.boolean()}).refine(v=>!!v.category||!v.descendants);
const key=z.string().regex(/^[a-z][a-z0-9_-]{0,80}$/);
const base={id:key,schemaVersion:z.literal(1)};
const text=z.strictObject({...base,type:z.literal("text"),document:doc});
const image=z.strictObject({...base,type:z.literal("image"),caption:label(350)});
const price=z.strictObject({...base,type:z.literal("price_table"),title:label(180)});
const pair=z.strictObject({title:label(180),description:safe(1500)});
const faq=z.strictObject({question:label(300),answer:safe(1800)});
const hero=z.strictObject({...base,type:z.literal("hero_slider"),slides:z.array(z.strictObject({overline:label(180),title:label(180),highlight:label(180),description:safe(1500),primaryLabel:label(100),secondaryLabel:label(100)})).length(3)});
const cards=z.strictObject({...base,type:z.literal("category_brand_cards"),title:label(180),description:safe(1500),cards:z.array(z.strictObject({category:id.nullable(),brands:z.array(id.nullable()).length(6)})).length(8)});
const why=z.strictObject({...base,type:z.literal("why_khaji"),title:label(180),description:safe(1500),items:z.array(pair).length(4)});
const steps=z.strictObject({...base,type:z.literal("how_to_order"),title:label(180),description:safe(1500),items:z.array(pair).length(3)});
const faqs=z.strictObject({...base,type:z.literal("faq"),title:label(180),items:z.array(faq).min(1).max(5)});
const cta=z.strictObject({...base,type:z.literal("contact_cta"),title:label(180),description:safe(1500),button:label(100)});
const pageHero=z.strictObject({...base,type:z.literal("page_hero"),lead:safe(2500),cta:label(100)});
const editorial=z.strictObject({...base,type:z.literal("editorial"),title:label(180),document:doc});
const video=z.strictObject({...base,type:z.literal("video"),title:label(180),aparatId:z.string().regex(/^[a-zA-Z0-9_-]{0,50}$/)});
const related=z.strictObject({...base,type:z.literal("related_categories"),title:label(180),categories:z.array(id.nullable()).length(3)});
const benefits=z.strictObject({...base,type:z.literal("contact_benefits"),title:label(180),items:z.array(pair).length(4)});
const gallery=z.strictObject({...base,type:z.literal("gallery"),title:label(180),count:z.number().int().min(2).max(6)});
const contentTable=z.strictObject({...base,type:z.literal("content_table"),title:label(180),headers:z.array(label(100)).min(2).max(6),rows:z.array(z.array(safe(350)).min(2).max(6)).min(1).max(25)}).refine(v=>v.rows.every(r=>r.length===v.headers.length));
const linkCard=z.strictObject({...base,type:z.literal("link_card"),title:requiredLabel(180),description:safe(1000),href:z.union([https,pathSchema])});
export const block=z.discriminatedUnion("type",[text,image,price,hero,cards,why,steps,faqs,cta,pageHero,editorial,video,related,benefits,gallery,contentTable,linkCard]);
export type Block=z.infer<typeof block>;
export const pageType=z.enum(["home","category","brand","contact","static","landing","article"]);
export type PageType=z.infer<typeof pageType>;
export const newType=z.enum(["home","contact","static","landing","article"]);
export const fixed:Partial<Record<PageType,readonly string[]>>={
 home:["hero_slider","category_brand_cards","price_table","why_khaji","how_to_order","faq","contact_cta"],
 category:["page_hero","price_table","video","editorial","faq","related_categories","contact_cta"],
 brand:["page_hero","price_table","editorial"],
 contact:["page_hero","contact_benefits","contact_cta"]
};
export const body=z.strictObject({
 title:requiredLabel(180),h1:label(180),slug:slugSchema,category:id.nullable(),parent:id.nullable(),
 blocks:z.array(block).max(30),media:z.record(key,placement),filters:z.record(key,filter)
});
export type Body=z.infer<typeof body>;
export const seo=z.strictObject({seoTitle:label(180),description:label(500),canonical:z.union([https,z.literal("")]),index:z.boolean(),follow:z.boolean(),ogTitle:label(180),ogDescription:label(500),ogImage:id.nullable(),ogAlt:label(350)}).refine(v=>v.ogImage?!(!v.ogAlt):!v.ogAlt,{path:["ogAlt"]});
export type Seo=z.infer<typeof seo>;
export const emptySeo:Seo={seoTitle:"",description:"",canonical:"",index:false,follow:true,ogTitle:"",ogDescription:"",ogImage:null,ogAlt:""};
export const ref={page:id,revision:id,version:z.number().int().min(1).max(2147483647)};
export const mutations=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("create"),type:newType,title:requiredLabel(180),slug:slugSchema,parent:id.nullable(),category:id.nullable()}),
 z.strictObject({action:z.literal("open"),page:id,latest:id.nullable()}),
 z.strictObject({action:z.literal("save"),...ref,body}),
 z.strictObject({action:z.literal("seo"),...ref,seo,slug:slugSchema.optional()}),
 z.strictObject({action:z.literal("restore"),page:id,revision:id,latest:id.nullable(),latestVersion:z.number().int().positive().nullable()}),
 z.strictObject({action:z.literal("publish"),...ref}),
 z.strictObject({action:z.literal("unpublish"),page:id,revision:id,version:z.number().int().positive()})
]);
export type Mutation=z.infer<typeof mutations>;
const issue=(path:string,code:string)=>{throw new ServiceError("VALIDATION_FAILED",[{path,code}]);};
export function mediaKeys(blocks:Block[]){
 const keys=new Set<string>(["featured"]);
 for(const b of blocks){if(b.type==="image"||b.type==="page_hero")keys.add(b.id);if(b.type==="hero_slider")for(let i=0;i<3;i++)keys.add(b.id+"-"+(i+1));if(b.type==="gallery")for(let i=0;i<b.count;i++)keys.add(b.id+"-"+(i+1));}
 return keys;
}
export function validateLayout(type:PageType,b:Body, publishing=false){
 const ids=b.blocks.map(x=>x.id);
 if(new Set(ids).size!==ids.length||ids.includes("featured"))issue("blocks","duplicate_block");
 const slots=fixed[type];
 if(slots){if(b.blocks.length!==slots.length||b.blocks.some((x,i)=>x.type!==slots[i]||x.id!==slots[i]))issue("blocks","fixed_template");}
 else if(b.blocks.some(x=>!["text","image","price_table","video","faq","contact_cta","gallery","content_table","link_card"].includes(x.type)))issue("blocks","block_type");
 const allowed=mediaKeys(b.blocks);
 if(Object.keys(b.media).some(k=>!allowed.has(k)))issue("media","orphan_media");
 const filters=b.blocks.filter(x=>x.type==="price_table").map(x=>x.id);
 if(filters.length!==Object.keys(b.filters).length||filters.some(k=>!Object.hasOwn(b.filters,k)))issue("filters","filter_mismatch");
 if((type!=="article"&&type!=="landing"&&type!=="static")&&(b.parent||b.category))issue("parent","fixed_parent");
 if(type==="home"&&b.slug!=="home"||type==="contact"&&b.slug!=="contact")issue("slug","fixed_slug");
 for(const x of b.blocks){
  if(x.type==="category_brand_cards"){
   const assigned=x.cards.map(y=>y.category).filter(Boolean);
   if(new Set(assigned).size!==assigned.length||x.cards.some(y=>new Set(y.brands.filter(Boolean)).size!==y.brands.filter(Boolean).length))issue("blocks","duplicate_cards");
   if(publishing&&x.cards.some(y=>!y.category||y.brands.some(k=>!k)))issue("blocks","home_cards_required");
  }
  if(slots&&x.type==="faq"&&x.items.length!==(type==="home"?5:3))issue("blocks","fixed_count");
  if(publishing&&x.type==="gallery"&&Array.from({length:x.count},(_,i)=>x.id+"-"+(i+1)).some(k=>!b.media[k]))issue("media","image_required");
  if(publishing&&!slots&&x.type==="video"&&!x.aparatId)issue("blocks","video_required");
  if(publishing&&x.type==="image"&&!b.media[x.id])issue("media","image_required");
  if(x.type==="related_categories"&&new Set(x.categories.filter(Boolean)).size!==x.categories.filter(Boolean).length)issue("blocks","duplicate_related");
 }
 if(publishing&&!slots&&!b.blocks.length)issue("blocks","empty_page");
}
export function proposePath(type:PageType,slug:string,parentPath:string|null){
 if(type==="home")return "/";
 if(type==="contact")return "/contact";
 if(type==="category")return "/categories/"+slug;
 if(type==="brand")return "/brands/"+slug;
 const result=(parentPath&&parentPath!=="/"?parentPath: type==="article"?"/articles":type==="landing"?"/landing":"/pages")+"/"+slug;
 if(!pathSchema.safeParse(result).success)issue("slug","invalid_path");
 return result;
}
export const listQuery=z.strictObject({q:z.string().trim().max(100).default(""),page:z.coerce.number().int().min(1).max(100000).default(1)});
export const pagesQuery=listQuery.extend({type:z.union([pageType,z.literal("")]).default(""),status:z.enum(["","draft","published","unpublished","archived","deleted","redirected"]).default(""),category:z.union([id,z.literal("")]).default(""),author:z.string().trim().max(100).default(""),sort:z.enum(["recent","oldest"]).default("recent")});
export const lookType=z.enum(["category","brand","page","target","image"]);
export const menuCode=z.enum(["header","footer"]);
export const navItem=z.strictObject({menu:menuCode,label:requiredLabel(180),parent:id.nullable(),target:id.nullable(),external:z.union([https,z.literal("")]),anchor:z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,79}$|^$/),order:z.number().int().min(0).max(100000),visible:z.boolean()}).refine(v=>!!v.target!==!!v.external&&(!v.anchor||!!v.target));
export const anchorHome=["home","categories","brands","price-lists","why-khaji","how-to-order","faq","contact"];
export const setting=z.strictObject({siteName:requiredLabel(180),salesPhone:label(80),address:safe(1000),mapUrl:z.union([https,z.literal("")]),footerText:safe(2000),email:z.union([z.email().max(180),z.literal("")]),logo:id.nullable(),logoAlt:label(350)}).refine(v=>!!v.logo===!!v.logoAlt);
export type Settings=z.infer<typeof setting>;
export const siteActions=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("navCreate"),item:navItem,version:z.string()}),
 z.strictObject({action:z.literal("navUpdate"),id,item:navItem,version:z.string()}),
 z.strictObject({action:z.literal("navDelete"),id,menu:menuCode,version:z.string()}),
 z.strictObject({action:z.literal("navMove"),id,menu:menuCode,direction:z.enum(["up","down"]),version:z.string()}),
 z.strictObject({action:z.literal("redirectCreate"),source:pathSchema,target:pathSchema,code:z.union([z.literal(301),z.literal(308)]),reason:label(400)}),
 z.strictObject({action:z.literal("redirectDelete"),id}),
 z.strictObject({action:z.literal("settings"),value:setting,version:z.string()})
]);
export const upload=z.strictObject({filename:requiredLabel(180),file:z.string().max(7000000),alt:label(350)});
