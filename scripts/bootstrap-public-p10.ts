/**
 * Explicit local-only bootstrap. Never runs at startup/build. Existing data remains authoritative.
 */
import {config} from "dotenv";
import {execFileSync} from "node:child_process";
import pg from "pg";
import {createHash,randomUUID} from "node:crypto";
import {readFile,mkdir,realpath,writeFile,unlink} from "node:fs/promises";
import path from "node:path";
import {homedir} from "node:os";
import sharp from "sharp";
import {categories,brands,categoryBrandSlugs} from "../src/content/site";
import {categoryDetails} from "../src/content/categoryDetails";
import {body,emptySeo,setting,validateLayout,type Body,type Block,type PageType} from "../src/server/cms/contracts";
import {initialBody} from "../src/server/cms/templates";
config({path:".env.local",quiet:true});
const args=process.argv.slice(2),apply=args.includes("--apply"),plan=args.includes("--plan"),dbname=args[args.indexOf("--db")+1],actorArg=args.includes("--actor-id")?args[args.indexOf("--actor-id")+1]:null;
function stop(message:string):never{throw Error(message)}
if(apply===plan||!args.includes("--db")||!dbname||!(dbname==="khaji_test"||/^khaji_p10_[0-9a-f]{12}$/.test(dbname)))stop("Specify --plan or --apply and --db khaji_test (or disposable P10 DB)");
let url:URL;try{url=new URL(process.env.DATABASE_URL??"");}catch{stop("Invalid or missing DATABASE_URL");}
if(!["postgres:","postgresql:"].includes(url.protocol)||url.hostname!=="127.0.0.1"||url.pathname!=="/"+dbname||!url.port||(dbname==="khaji_test"&&url.port!=="55432")||url.search||url.hash)stop("DATABASE_URL must point to the explicitly selected isolated loopback DB");
if(dbname==="khaji_test"){
 let item;try{item=JSON.parse(execFileSync("docker",["inspect","khaji-pg-test"],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}))[0];}catch{stop("Expected khaji-pg-test Docker container running");}
 const binding=item?.NetworkSettings?.Ports?.["5432/tcp"];
 if(item?.Id!=="94794d32e4efb1521802249b8256c7d1e8504e8beab2e711ff9b3c877d827eeb"||item?.State?.Status!=="running"||!Array.isArray(binding)||binding.length!==1||binding[0].HostIp!=="127.0.0.1"||binding[0].HostPort!==url.port)stop("Official local test database container or port differs");
}
const client=new pg.Client({connectionString:url.toString()});
const files:string[]=[];let committed=false,commitStarted=false;
const sum=(v:string|Buffer)=>createHash("sha256").update(v).digest("hex");
const reqId=randomUUID();
const docNode=(text:string,kind:"p"|"h3"="p")=>({kind,runs:[{text,bold:false,italic:false,underline:false,link:""}]});
type Entry={id:string;contentId:string;image:string|null;published:boolean;fresh:boolean;name:string;slug:string};
const drafts:{id:string;type:PageType;path:string;body:Body;publish:boolean;description:string}[]=[];
let actor="";
const mediaCache=new Map<string,string>();
const approvedAssets:Record<string,string>={
 "/images/brands/afratab.webp": "f412013e757813333169b16d7f29da51caf13efdde3ace0251bf4084efea171f",
 "/images/brands/afshar-nejad.webp": "6faa5b35f3b123a4a07a803258b5dc7b8e29b09dc837870d195e0a4bf79551d5",
 "/images/brands/alborz.webp": "e6a7a957b01e6a8b636d1b7d937c801673cc6d4adfbfe1b29dd3f7899b4cb609",
 "/images/brands/damghan-cable.webp": "082bfba853840fa8816ddd3894132b8a25fb7917a3b80d791091c0035304574c",
 "/images/brands/deland.webp": "28285367a620aba11711eb25f6f641fe4cf15dd4c6685c7cf93b317f8eab5db8",
 "/images/brands/dena-electric.webp": "f8bc0323b6c7a9b5f6fa468fd4544ceaea6f953315ca010188fbf70dee869664",
 "/images/brands/iran-electric.webp": "5e228b3525699125b2ac3e203a4e97dc350773807342a3590c0c88feab37e300",
 "/images/brands/mazi-noor.webp": "36ccbc68964a4ceaac51c0aa0dd43e20eeebf08ad3440ad70081dc80e392e56a",
 "/images/brands/pars-fanal.webp": "d971a44c3f2da742d24d59dbed0c545c49aaafc5b40777792380dba1341ec3ac",
 "/images/brands/pars-shahab.webp": "0b6838d96175a0dd13d4aa9b3b88a5b4bd530039f442fea6c413afc49aa2e805",
 "/images/brands/pars-shoa-toos.webp": "de3557cea61b1fcce69b85dbbdab08a442fdd6d01d2fc90d32c934e3ef5d9292",
 "/images/brands/part-electric.webp": "7ec67ff7729220d697fec68804d4ee47d53e51416bc28e26a3e6888b4d1b4aa1",
 "/images/brands/shiva-amvaj.webp": "19f033fa9d3fc1b34ba1558c99c0d695e863683f7ca142ed950d71e7c8fc4ad3",
 "/images/categories/accessories.webp": "800a3e6938460473c0872fbd435d69feb74302e0a558c6f24083e970ca5c6a38",
 "/images/categories/circuit-protection.webp": "17e8f3b4583c29837d8bb60ce2864fbb779bc90d5faebd8c185070f98586fa9d",
 "/images/categories/conduits.webp": "14ea840bf59aab3896f5e2c59ee2b0ed97fbaee10f00b7ba5570222228dd8cfb",
 "/images/categories/industrial.webp": "4505d853e9a6f02fc3b46ed6e2b10eaf849139938e020271a1a8613de841212a",
 "/images/categories/lighting.webp": "c72415780dfee90676333cf5d55618de1070cb03fc81f19f28291c53d29ea348",
 "/images/categories/panels.webp": "9a986448fbb4dc75dcb28a177ff3be84f9de51824aa69c04d72495a4cd3ff324",
 "/images/categories/switches-sockets.webp": "779cac12e89970c26fe4ae09b7458744143f77c9556fc4fb85b3590701fcf7a7",
 "/images/categories/wire-cable.webp": "a0b9dfd16521c2a3b2405d72567be6aaf047c0574d3227b7e3e88f57253b0ae6",
 "/images/hero/khaji-hero-products.webp": "02bc15076c2232113f6d44c53464476524d2b40d3b174faa009f0164e663d382",
 "/images/identity/khaji-logo.jpg": "da93812219af89fbd4c01966530319a22bd36eb441f83eab0196822317d107ba"
};
async function audit(type:string,id:string|null,action:string,after:unknown){await client.query("INSERT INTO audit_logs(actor_type,actor_user_id,entity_type,entity_id,action,after_data,request_id) VALUES('admin',$1,$2,$3,$4,$5::jsonb,$6)",[actor,type,id,action,JSON.stringify(after),reqId]);}
const within=(a:string,b:string)=>{const r=path.relative(b,a);return r===""||(!r.startsWith(".."+path.sep)&&r!==".."&&!path.isAbsolute(r));};
let root="";
async function media(asset:string,alt:string){
 const found=mediaCache.get(asset);if(found)return found;
 const input=await readFile(path.join(process.cwd(),"public",asset));
 // These are approved repository assets. Keep original WebP bytes to preserve appearance.
 const image=sharp(input,{limitInputPixels:20_000_000,failOn:"warning"});const m=await image.metadata();
 if(!["webp","jpeg","png"].includes(m.format??"")||!m.width||!m.height||(m.pages??1)>1)stop("Unsupported approved asset "+asset);
 const data=m.format==="webp"?input:await image.autoOrient().webp({quality:92}).toBuffer();
 const info=await sharp(data).metadata();if(data.length>5*1024*1024)stop("Asset too large");
 const file=randomUUID()+".webp",key="cms-media/"+file,location=path.join(root,file);
 await writeFile(location,data,{flag:"wx",mode:0o600});files.push(location);
 const id=(await client.query("INSERT INTO media_assets(storage_key,original_filename,mime_type,byte_size,sha256_hex,width_px,height_px,default_alt_text,uploaded_by) VALUES($1,$2,'image/webp',$3,$4,$5,$6,$7,$8) RETURNING id::text",[key,path.basename(asset),data.length,sum(data),info.width,info.height,alt,actor])).rows[0].id;
 mediaCache.set(asset,id);await audit("media",id,"p10.bootstrap.media",{source:asset});return id;
}
const slot=(id:string,alt:string)=>({mediaId:id,alt,decorative:!alt});
async function occupied(uri:string){
 return (await client.query("SELECT EXISTS(SELECT 1 FROM content_items WHERE lower(canonical_path)=lower($1)) OR EXISTS(SELECT 1 FROM seo_redirects WHERE lower(source_path)=lower($1)) OR EXISTS(SELECT 1 FROM page_revisions WHERE lower(canonical_path)=lower($1) AND revision_status IN ('draft','review')) blocked",[uri])).rows[0].blocked;
}
async function catalog(kind:"category"|"brand",v:{slug:string;name:string;image:string;description:string},order:number):Promise<Entry|null>{
 const uri="/"+(kind==="category"?"categories/":"brands/")+v.slug;
 const table=kind==="category"?"categories":"brands",imageColumn=kind==="category"?"hero_media_id":"logo_media_id",nameColumn=kind==="category"?"title":"name_fa";
 const old=(await client.query(`SELECT k.id::text,c.id::text "contentId",k.${imageColumn}::text image,k.${nameColumn} name,(c.status='published' AND EXISTS(SELECT 1 FROM page_revisions r WHERE r.page_content_item_id=c.id AND r.revision_status='published' AND r.canonical_path=c.canonical_path)) published FROM content_items c JOIN ${table} k ON k.content_item_id=c.id WHERE lower(c.canonical_path)=lower($1)`,[uri])).rows[0];
 if(old){console.log("KEEP",uri,old.published?"published":"not published; review manually");return {...old,slug:v.slug,fresh:false};}
 if(await occupied(uri)){console.log("SKIP collision",uri);return null;}
 if(!apply){console.log("CREATE",uri);return {id:String(1000+order),contentId:String(2000+order),image:null,published:true,fresh:true,name:v.name,slug:v.slug};}
 const img=await media(v.image,(kind==="category"?"نمای گروه ":"لوگوی ")+v.name);
 const cid=(await client.query("INSERT INTO content_items(content_type,slug,canonical_path) VALUES($1,$2,$3) RETURNING id::text",[kind,v.slug,uri])).rows[0].id;
 await client.query("INSERT INTO pages(content_item_id,content_type,page_type) VALUES($1,$2,$2)",[cid,kind]);
 const alt=(kind==="category"?"نمای گروه ":"لوگوی ")+v.name;
 const id=(await client.query(kind==="category"?"INSERT INTO categories(content_item_id,title,description,hero_media_id,hero_alt_text,sort_order) VALUES($1,$2,$3,$4,$5,$6) RETURNING id::text":"INSERT INTO brands(content_item_id,name_fa,description,logo_media_id,logo_alt_text,sort_order) VALUES($1,$2,$3,$4,$5,$6) RETURNING id::text",[cid,v.name,v.description,img,alt,order])).rows[0].id;
 await audit(kind,id,"p10.bootstrap.catalog",{path:uri});
 console.log("CREATE",uri);
 return {id,contentId:cid,image:img,published:true,fresh:true,name:v.name,slug:v.slug};
}
async function pageIdentity(type:"home"|"contact",uri:string,slug:string){
 const old=(await client.query("SELECT c.id::text id,c.status,c.canonical_path path,EXISTS(SELECT 1 FROM page_revisions r WHERE r.page_content_item_id=c.id AND r.revision_status='published' AND r.canonical_path=c.canonical_path) published FROM pages p JOIN content_items c ON c.id=p.content_item_id WHERE p.page_type=$1 ORDER BY c.id LIMIT 1",[type])).rows[0];
 if(old){console.log("KEEP",type,old.status);return {id:old.id,fresh:false,published:old.status==="published"&&old.published&&old.path===uri};}
 if(await occupied(uri)){console.log("SKIP collision",uri);return null;}
 console.log("CREATE",uri);
 if(!apply)return {id:type==="home"?"3001":"3002",fresh:true,published:true};
 const id=(await client.query("INSERT INTO content_items(content_type,slug,canonical_path) VALUES('page',$1,$2) RETURNING id::text",[slug,uri])).rows[0].id;
 await client.query("INSERT INTO pages(content_item_id,page_type) VALUES($1,$2)",[id,type]);return {id,fresh:true,published:true};
}
async function saveDraft(item:typeof drafts[number]){
 const {id,type,path:uri,publish,description}=item,b=body.parse(item.body);
 validateLayout(type,b,publish);
 const s={...emptySeo,seoTitle:type==="home"?b.title:b.title+" | خاجی پخش",description:description.slice(0,500),index:true,follow:true,ogTitle:b.title,ogDescription:description.slice(0,500)};
 const rid=(await client.query("INSERT INTO page_revisions(page_content_item_id,revision_number,slug,canonical_path,title,h1_override,blocks,seo_title,meta_description,robots_index,robots_follow,og_title,og_description,created_by) VALUES($1,1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13) RETURNING id::text",[id,b.slug,uri,b.title,b.h1||null,JSON.stringify(b.blocks),s.seoTitle,s.description,s.index,s.follow,s.ogTitle,s.ogDescription,actor])).rows[0].id;
 for(const [key,m] of Object.entries(b.media))await client.query("INSERT INTO page_revision_media(revision_id,block_key,media_id,alt_text,is_decorative) VALUES($1,$2,$3,$4,$5)",[rid,key,m.mediaId,m.alt,m.decorative]);
 for(const [key,f] of Object.entries(b.filters))await client.query("INSERT INTO page_revision_price_table_filters(revision_id,block_key,category_id,brand_id,include_descendants) VALUES($1,$2,$3,$4,$5)",[rid,key,f.category,f.brand,f.descendants]);
 if(publish){
 await client.query("UPDATE content_items SET h1_override=$2,seo_title=$3,meta_description=$4,robots_index=$5,robots_follow=$6,og_title=$7,og_description=$8,status='published',published_at=now(),content_updated_at=now() WHERE id=$1",[id,b.h1||null,s.seoTitle,s.description,s.index,s.follow,s.ogTitle,s.ogDescription]);
 await client.query("UPDATE page_revisions SET revision_status='published',published_at=now(),published_by=$2 WHERE id=$1",[rid,actor]);
 }
 await audit("page",id,"p10.bootstrap.page",{path:uri,revision:rid,published:publish});
 console.log(publish?"PUBLISH":"DRAFT",uri);
}
async function main(){
 await client.connect();await client.query(apply?"BEGIN ISOLATION LEVEL SERIALIZABLE":"BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
 const identity=(await client.query("SELECT current_database() name,current_setting('server_version_num') version")).rows[0];
 if(identity.name!==dbname||!/^16\d{4}$/.test(identity.version))stop("Unexpected database or PostgreSQL version");
 const rows=(await client.query("SELECT hash,created_at FROM drizzle.__drizzle_migrations ORDER BY id")).rows;
 const journal=JSON.parse(await readFile("drizzle/migrations/meta/_journal.json","utf8")).entries;
 if(rows.length!==11||journal.length!==11)stop("Expected exactly migrations 0000-0010");
 for(let i=0;i<11;i++){const e=journal[i],r=rows[i],sql=(await readFile("drizzle/migrations/"+e.tag+".sql","utf8")).replace(/\r\n/g,"\n");if(String(r.created_at)!==String(e.when)||![sum(sql),sum(sql.replace(/\n/g,"\r\n"))].includes(r.hash))stop("Migration mismatch "+e.tag);}
 if(apply){
  // Match CMS/SEO/navigation lock order. Protect catalog creation against concurrent operators.
  await client.query("SELECT pg_advisory_xact_lock(20261210,1203)");await client.query("SELECT pg_advisory_xact_lock(20261127,1101)");await client.query("SELECT pg_advisory_xact_lock(20261210,1202)");
  await client.query("LOCK TABLE content_items,categories,brands,pages,page_revisions,media_assets,navigation_menus,navigation_items,site_settings IN SHARE ROW EXCLUSIVE MODE");
 }
 const users=(await client.query(`SELECT u.id::text FROM admin_users u WHERE u.is_active AND EXISTS(SELECT 1 FROM admin_user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.admin_user_id=u.id AND r.code='super_admin') AND NOT EXISTS(SELECT code FROM unnest(ARRAY['pages.read','pages.write','pages.publish','seo.manage','media.read','media.manage','navigation.manage','settings.manage','categories.write','brands.write']) required(code) WHERE NOT EXISTS(SELECT 1 FROM admin_user_roles ur JOIN role_permissions rp ON rp.role_id=ur.role_id JOIN permissions p ON p.id=rp.permission_id WHERE ur.admin_user_id=u.id AND p.code=required.code)) ORDER BY u.id`)).rows;
 const eligible=actorArg?users.filter(u=>u.id===actorArg):users;
 if(eligible.length!==1){console.log("Eligible admin IDs:",users.map(u=>u.id).join(", "));stop("Choose exactly one active authorized super_admin using --actor-id ID");}actor=eligible[0].id;
 // The approved source images must already be in the local repository.
 const assets=[...categories.map(c=>c.image),...brands.map(b=>b.image),"/images/hero/khaji-hero-products.webp","/images/identity/khaji-logo.jpg"];
 for(const a of assets){const bytes=await readFile(path.join(process.cwd(),"public",a));if(sum(bytes)!==approvedAssets[a])stop("Approved repository asset changed: "+a);const m=await sharp(bytes).metadata();if(!m.width||!m.height)stop("Unreadable asset "+a);}
 if(apply){
  const wanted=path.resolve(process.env.KHAJI_PRIVATE_MEDIA_DIR??path.join(homedir(),".khaji-private-media"));
  for(const name of ["public",".next"])if(within(wanted,path.resolve(name)))stop("Unsafe private media path");
  await mkdir(wanted,{recursive:true,mode:0o700});root=await realpath(wanted);
  for(const name of ["public",".next"])if(within(root,await realpath(name).catch(()=>path.resolve(name))))stop("Unsafe resolved private media path");
 }
 const cats=new Map<string,Entry>(),bs=new Map<string,Entry>();
 for(const [i,c] of categories.entries()){const entry=await catalog("category",{slug:c.slug,name:c.title,image:c.image,description:c.subtitle},i+1);if(entry)cats.set(c.slug,entry);}
 for(const [i,b] of brands.entries()){const entry=await catalog("brand",{slug:b.slug,name:b.name,image:b.image,description:b.field},i+1);if(entry)bs.set(b.slug,entry);}
 if(apply)for(const c of categories){
  const e=cats.get(c.slug);if(!e?.fresh)continue;const d=categoryDetails[c.slug];
  const b=initialBody("category","خرید عمده "+c.title,c.slug,null,null,{category:e.id});
  b.blocks=b.blocks.map(x=>{
   if(x.type==="page_hero")return {...x,lead:d.lead,cta:"استعلام از فروش"};
   if(x.type==="price_table")return {...x,title:"لیست قیمت عمده "+c.title};
   if(x.type==="video")return {...x,title:"ویدئوی معرفی محصولات "+c.title};
   if(x.type==="editorial")return {...x,title:"توضیحات و نکات خرید "+c.title,document:[...d.description.filter(p=>!/نمونه|جدول حاضر|این نسخه/u.test(p)).map(p=>docNode(p)),...d.buyingTips.flatMap(t=>[docNode(t.title,"h3"),docNode(t.text)])]};
   if(x.type==="faq")return {...x,title:"پرسش‌های رایج درباره "+c.title,items:d.faqs.map(f=>({question:f.q,answer:/نمونه|این نسخه/u.test(f.a)?"محصولات فعال و قیمت ثبت‌شده در جدول نمایش داده می‌شوند. برای شرایط نهایی خرید و موجودی با فروش تماس بگیرید.":f.a}))};
   if(x.type==="related_categories")return {...x,categories:d.related.map(slug=>{const r=cats.get(slug);return r?.published?r.id:null;})};
   if(x.type==="contact_cta")return {...x,title:"برای استعلام "+c.title+" آماده‌اید؟",description:"برای بررسی قیمت، برند قابل تأمین و شرایط سفارش با واحد فروش تماس بگیرید."};
   return x;
  });
  // Catalog artwork is the default hero; explicit CMS placements can override it later.
  drafts.push({id:e.contentId,type:"category",path:"/categories/"+c.slug,body:b,publish:true,description:d.lead});
 }
 if(apply)for(const v of brands){const e=bs.get(v.slug);if(!e?.fresh)continue;const b=initialBody("brand","محصولات برند "+v.name,v.slug,null,null,{brand:e.id});b.blocks=b.blocks.map(x=>x.type==="page_hero"?{...x,lead:"حوزه فعالیت: "+v.field+". برای بررسی محصولات و شرایط خرید عمده با فروش تماس بگیرید."}:x.type==="editorial"?{...x,title:"درباره برند "+v.name,document:[docNode("حوزه فعالیت: "+v.field+". نمایش لوگو به معنی نمایندگی رسمی نیست.")]}:x);drafts.push({id:e.contentId,type:"brand",path:"/brands/"+v.slug,body:b,publish:true,description:"محصولات و استعلام خرید عمده برند "+v.name});}
 const home=await pageIdentity("home","/","home"),contact=await pageIdentity("contact","/contact","contact");
 const allCards=categories.every(c=>cats.get(c.slug)?.published&&categoryBrandSlugs[c.slug].every(slug=>bs.get(slug)?.published));
 if(home?.fresh&&!allCards)console.log("Home will stay DRAFT: some required categories/brands not published");
 if(apply&&home?.fresh){
  const b=initialBody("home","خاجی پخش | فروش عمده تجهیزات الکتریکی","home",null,null);
  b.blocks=b.blocks.map(x=>{
   if(x.type==="category_brand_cards")return {...x,cards:categories.map(c=>({category:cats.get(c.slug)?.published?cats.get(c.slug)!.id:null,brands:brands.filter(v=>categoryBrandSlugs[c.slug].includes(v.slug)).map(v=>bs.get(v.slug)?.published?bs.get(v.slug)!.id:null)}))};
   if(x.type==="why_khaji")return {...x,description:"ساختار این وب‌سایت برای ساده‌تر کردن مسیر بررسی کالا، مقایسه و تماس با فروش طراحی شده است.",items:[{title:"دسته‌بندی تخصصی",description:"دسترسی یک‌جا به گروه‌های اصلی کالای برق ساختمانی و صنعتی."},{title:"بررسی برندهای متنوع",description:"انتخاب آسان محصولات از میان برندهای شناخته‌شده این حوزه."},{title:"نمایش منظم لیست قیمت",description:"مقایسه اطلاعات کالا و مشاهده لیست قیمت در یک جدول روشن و خوانا."},{title:"ارتباط مستقیم با فروش",description:"مسیر مشخص برای تماس و هماهنگی سفارش‌های عمده."}]};
   if(x.type==="how_to_order")return {...x,description:"یک فرآیند سه‌مرحله‌ای روشن برای پیدا کردن کالای موردنظر و شروع هماهنگی سفارش.",items:[{title:"انتخاب محصول",description:"از طریق دسته‌بندی‌ها و برندها، کالای موردنظر خود را پیدا کنید."},{title:"بررسی لیست قیمت",description:"اطلاعات کالا و جدول قیمت را مرور کرده و گزینه مناسب را مشخص کنید."},{title:"تماس و هماهنگی",description:"برای دریافت شرایط واقعی، موجودی و هماهنگی سفارش با فروش تماس بگیرید."}]};
   if(x.type==="faq")return {...x,title:"پاسخ پرسش‌های شما"};
   return x;
  });
  b.media["hero_slider-1"]=slot(await media("/images/hero/khaji-hero-products.webp",""),"");
  b.media["hero_slider-2"]=slot(await media("/images/categories/wire-cable.webp","نمای گروه سیم و کابل"),"");
  b.media["hero_slider-3"]=slot(await media("/images/categories/circuit-protection.webp","نمای گروه تجهیزات حفاظتی"),"");
  drafts.push({id:home.id,type:"home",path:"/",body:b,publish:allCards,description:"فروش عمده تجهیزات الکتریکی ساختمانی، صنعتی و روشنایی؛ بررسی محصولات و استعلام قیمت."});home.published=allCards;
 }
 if(apply&&contact?.fresh){
  const b=initialBody("contact","تماس با خاجی پخش","contact",null,null);
  b.blocks=b.blocks.map(x=>x.type==="page_hero"?{...x,lead:"خاجی پخش با ۱۰ سال سابقه فعالیت در حوزه کالای برق، بر فروش عمده تجهیزات الکتریکی ساختمانی، روشنایی و برق صنعتی تمرکز دارد. هدف ما کمک به انتخاب کالا، استعلام قیمت و هماهنگی سفارش از طریق ارتباط مستقیم با واحد فروش است."}:x.type==="contact_benefits"?{...x,items:[{title:"تنوع گروه‌های کالایی",description:"امکان بررسی سیم و کابل، کلید و پریز، روشنایی، تجهیزات حفاظتی و برق صنعتی."},{title:"ارتباط مستقیم و مشاوره خرید",description:"پیش از سفارش عمده درباره مشخصات محصول و شرایط تأمین با فروش هماهنگ کنید."},{title:"هماهنگی ارسال سفارش",description:"شرایط ارسال و شیوه تحویل را هنگام استعلام با فروشگاه هماهنگ کنید."},{title:"خرید عمده و حضوری",description:"برای مراجعه حضوری از نشانی و مسیریابی صفحه استفاده کنید."}]}:x);
  drafts.push({id:contact.id,type:"contact",path:"/contact",body:b,publish:true,description:"راه‌های ارتباط با خاجی پخش و موقعیت فروشگاه."});
 }
 if(apply)for(const d of drafts)await saveDraft(d);
 const existingProfile=(await client.query("SELECT 1 FROM site_settings WHERE setting_key='site.profile'")).rowCount;
 console.log(existingProfile?"KEEP site.profile":"CREATE site.profile");
 if(apply&&!existingProfile){
  const logo=await media("/images/identity/khaji-logo.jpg","لوگوی اصلی خاجی");
  const val=setting.parse({siteName:"خاجی پخش",salesPhone:"09124718654",address:"تهران، خیابان انقلاب اسلامی، حوالی تقاطع خیابان لاله‌زار نو، نزدیک ایستگاه مترو دروازه دولت",mapUrl:"https://maps.app.goo.gl/fDaBz9vXBcHYxNeQ6",footerText:"فروش عمده تجهیزات برق ساختمانی، صنعتی و روشنایی با تمرکز بر انتخاب سریع و ارتباط آسان.",email:"",logo,logoAlt:"لوگوی اصلی خاجی"});
  await client.query("INSERT INTO site_settings(setting_key,setting_value,updated_by) VALUES('site.profile',$1::jsonb,$2)",[JSON.stringify(val),actor]);await audit("settings",null,"p10.bootstrap.settings",{key:"site.profile"});
 }
 for(const code of ["header","footer"]){
  const exists=(await client.query("SELECT 1 FROM navigation_menus WHERE code=$1",[code])).rowCount;
  if(exists){console.log("KEEP",code,"menu");continue;}
  if(!home?.published||!allCards){console.log("SKIP",code,"menu: required pages not published");continue;}
  console.log("CREATE",code,"menu");
  if(!apply)continue;
  const mid=(await client.query("INSERT INTO navigation_menus(code,label) VALUES($1,$2) RETURNING id::text",[code,code==="header"?"منوی سربرگ":"منوی پابرگ"])).rows[0].id;
  async function nav(label:string,target:string,anchor:string|null,order:number,parent:string|null=null){return (await client.query("INSERT INTO navigation_items(menu_id,parent_item_id,label,target_content_item_id,target_anchor,sort_order,is_visible) VALUES($1,$2,$3,$4,$5,$6,true) RETURNING id::text",[mid,parent,label,target,anchor,order])).rows[0].id;}
  if(code==="header"){
   await nav("صفحه اصلی",home.id,"home",0);
   const cid=await nav("دسته‌بندی‌ها",home.id,"categories",1),bid=await nav("برندها",home.id,"brands",2);
   for(const [i,c] of categories.entries()){const e=cats.get(c.slug);if(e?.published)await nav(c.shortTitle,e.contentId,null,i,cid);}
   for(const [i,b] of brands.entries()){const e=bs.get(b.slug);if(e?.published)await nav(b.name,e.contentId,null,i,bid);}
   await nav("لیست قیمت",home.id,"price-lists",3);if(contact?.published)await nav("تماس با ما",contact.id,null,4);
  }else{
   await nav("دسته‌بندی محصولات",home.id,"categories",0);await nav("برندها",home.id,"brands",1);await nav("لیست قیمت",home.id,"price-lists",2);await nav("پرسش‌های متداول",home.id,"faq",3);
   const group=await nav("گروه‌های اصلی",home.id,"categories",4);for(const [i,c] of categories.slice(0,4).entries()){const e=cats.get(c.slug);if(e?.published)await nav(c.shortTitle,e.contentId,null,i,group);}
   if(contact?.published)await nav("آدرس و اطلاعات تماس",contact.id,null,5);
  }
  await audit("navigation",mid,"p10.bootstrap.menu",{code});
 }
 if(apply){commitStarted=true;await client.query("COMMIT");committed=true;console.log("PASS bootstrap committed; existing records retained; no products or prices inserted");}
 else{await client.query("ROLLBACK");console.log("PASS plan only; no records or media files written");}
}
async function run(){try{await main()}catch(e){if(!commitStarted)await client.query("ROLLBACK").catch(()=>{});if(!commitStarted)for(const file of files)await unlink(file).catch(()=>{});console.error("STOP bootstrap:",e instanceof Error?e.message.slice(0,240):"failed");if(commitStarted&&!committed)console.error("Commit outcome uncertain; files retained. Verify database before retry.");process.exitCode=1;}finally{await client.end().catch(()=>{});}
}
void run();
