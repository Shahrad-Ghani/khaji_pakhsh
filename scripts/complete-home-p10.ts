/** Complete missing image and card selections in the existing local P10 home draft. No publishing. */
import {config} from "dotenv";
import {execFileSync} from "node:child_process";
import pg from "pg";
import {createHash,randomUUID} from "node:crypto";
import {readFile,mkdir,realpath,writeFile,unlink,lstat} from "node:fs/promises";
import path from "node:path";
import {homedir} from "node:os";
import sharp from "sharp";
import {categories,brands,categoryBrandSlugs} from "../src/content/site";
import {body,validateLayout} from "../src/server/cms/contracts";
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

let actor="";
const assets=[
 {key:"hero_slider-1",source:"/images/hero/khaji-hero-products.webp",hash:"02bc15076c2232113f6d44c53464476524d2b40d3b174faa009f0164e663d382"},
 {key:"hero_slider-2",source:"/images/categories/wire-cable.webp",hash:"a0b9dfd16521c2a3b2405d72567be6aaf047c0574d3227b7e3e88f57253b0ae6"},
 {key:"hero_slider-3",source:"/images/categories/circuit-protection.webp",hash:"17e8f3b4583c29837d8bb60ce2864fbb779bc90d5faebd8c185070f98586fa9d"}
];
const within=(a:string,b:string)=>{const r=path.relative(b,a);return r===""||(!r.startsWith(".."+path.sep)&&r!==".."&&!path.isAbsolute(r));};
let root="";
async function privateRoot(){
 const wanted=path.resolve(process.env.KHAJI_PRIVATE_MEDIA_DIR??path.join(homedir(),".khaji-private-media"));
 for(const p of ["public",".next"])if(within(wanted,path.resolve(p)))stop("Unsafe private media path");
 // P10 catalog bootstrap already created this directory. Do not create it or guess a replacement.
 root=await realpath(wanted);
 for(const p of ["public",".next"])if(within(root,await realpath(p).catch(()=>path.resolve(p))))stop("Unsafe resolved private media path");
}
type MediaRow={id:string;storage_key:string;sha256_hex:string;byte_size:string;mime_type:string;width_px:number|null;height_px:number|null};
async function validMedia(r:MediaRow|undefined){
 if(!r||r.mime_type!=="image/webp"||!/^cms-media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/.test(r.storage_key))return false;
 try{
  const file=path.join(root,r.storage_key.slice("cms-media/".length)),stat=await lstat(file);
  if(!stat.isFile()||String(stat.size)!==String(r.byte_size)||stat.size>5*1024*1024)return false;
  const bytes=await readFile(file);if(sum(bytes)!==r.sha256_hex)return false;
  const m=await sharp(bytes,{limitInputPixels:20_000_000,failOn:"warning"}).metadata();
  return m.format==="webp"&&m.width===r.width_px&&m.height===r.height_px;
 }catch{return false;}
}
const mediaSQL="SELECT id::text,storage_key,sha256_hex,byte_size::text,mime_type,width_px,height_px FROM media_assets";
const verified=new Set<string>();
async function requireMedia(id:string|null,label:string){
 if(!id)stop("Missing catalog artwork: "+label);
 if(verified.has(id))return;
 const r=(await client.query(mediaSQL+" WHERE id=$1",[id])).rows[0];
 if(!await validMedia(r))stop("Existing managed media missing or invalid: "+label+" (ID "+id+"); review manually");
 verified.add(id);
}
async function audit(type:string,id:string,action:string,before:unknown,after:unknown){
 await client.query("INSERT INTO audit_logs(actor_type,actor_user_id,entity_type,entity_id,action,before_data,after_data,request_id) VALUES('admin',$1,$2,$3,$4,$5::jsonb,$6::jsonb,$7)",[actor,type,id,action,JSON.stringify(before),JSON.stringify(after),reqId]);
}
type Catalog={id:string;slug:string;uri:string;image:string|null};
async function catalog(kind:"category"|"brand"){
 const table=kind==="category"?"categories":"brands",col=kind==="category"?"hero_media_id":"logo_media_id";
 return (await client.query(`SELECT k.id::text,i.slug,i.canonical_path uri,k.${col}::text image FROM ${table} k JOIN content_items i ON i.id=k.content_item_id WHERE i.status='published' AND EXISTS(SELECT 1 FROM page_revisions r WHERE r.page_content_item_id=i.id AND r.revision_status='published' AND r.canonical_path=i.canonical_path)`)).rows as Catalog[];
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
  await client.query("LOCK TABLE content_items,categories,brands,pages,page_revisions,page_revision_media,page_revision_price_table_filters,media_assets IN SHARE ROW EXCLUSIVE MODE");
 }
 const users=(await client.query(`SELECT u.id::text FROM admin_users u WHERE u.is_active AND EXISTS(SELECT 1 FROM admin_user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.admin_user_id=u.id AND r.code='super_admin') AND NOT EXISTS(SELECT code FROM unnest(ARRAY['pages.read','pages.write','media.read','media.manage']) required(code) WHERE NOT EXISTS(SELECT 1 FROM admin_user_roles ur JOIN role_permissions rp ON rp.role_id=ur.role_id JOIN permissions p ON p.id=rp.permission_id WHERE ur.admin_user_id=u.id AND p.code=required.code)) ORDER BY u.id`)).rows;
 const eligible=actorArg?users.filter(u=>u.id===actorArg):users;
 if(eligible.length!==1){console.log("Eligible admin IDs:",users.map(u=>u.id).join(", "));stop("Choose exactly one active authorized super_admin using --actor-id ID");}actor=eligible[0].id;

 await privateRoot();
 const homes=(await client.query("SELECT c.id::text,c.status FROM pages p JOIN content_items c ON c.id=p.content_item_id WHERE p.page_type='home'")).rows;
 if(homes.length!==1||homes[0].status!=="draft")stop("Expected exactly one unpublished Home in draft; no changes made");
 const home=homes[0];
 const r=(await client.query("SELECT id::text,revision_status,lock_version,slug,canonical_path,title,COALESCE(h1_override,'') h1,category_id::text category,parent_content_item_id::text parent,blocks FROM page_revisions WHERE page_content_item_id=$1 ORDER BY revision_number DESC LIMIT 1",[home.id])).rows[0];
 if(!r||r.revision_status!=="draft"||r.canonical_path!=="/")stop("Expected latest editable Home draft with proposed path /");
 const placements=(await client.query('SELECT block_key key,media_id::text "mediaId",alt_text alt,is_decorative decorative FROM page_revision_media WHERE revision_id=$1',[r.id])).rows;
 if(new Set(placements.map(m=>m.key)).size!==placements.length)stop("Duplicate media slots; review manually");
 const filters=(await client.query("SELECT block_key key,category_id::text category,brand_id::text brand,include_descendants descendants FROM page_revision_price_table_filters WHERE revision_id=$1",[r.id])).rows;
 const b=body.parse({title:r.title,h1:r.h1,slug:r.slug,category:r.category,parent:r.parent,blocks:r.blocks,media:Object.fromEntries(placements.map(({key,...rest})=>[key,rest])),filters:Object.fromEntries(filters.map(({key,...rest})=>[key,rest]))});
 validateLayout("home",b);
 // Modify only empty card IDs, never the existing text or any other block.
 const original=structuredClone(r.blocks);
 const cardBlock=b.blocks.find(x=>x.type==="category_brand_cards");
 if(!cardBlock)stop("Expected Home category/brand block");
 const rawCard=r.blocks.find((x:{type:string})=>x.type==="category_brand_cards");
 const allCats=await catalog("category"),allBrands=await catalog("brand");
 const cats=categories.map(c=>{const found=allCats.find(k=>k.uri==="/categories/"+c.slug);if(!found)stop("Required category not published: "+c.slug);return found;});
 const bs=new Map(brands.map(v=>{const found=allBrands.find(k=>k.uri==="/brands/"+v.slug);if(!found)stop("Required brand not published: "+v.slug);return [v.slug,found];}));
 const selected=new Set(cardBlock.cards.map(c=>c.category).filter(Boolean));
 let categoriesFilled=0,brandsFilled=0;
 for(const [i,c] of cardBlock.cards.entries()){
  if(!c.category){
   if(c.brands.some(Boolean))stop("Card "+(i+1)+" has brands but no category; review manually");
   const next=(!selected.has(cats[i].id)?cats[i]:cats.find(v=>!selected.has(v.id)));
   if(!next)stop("No unambiguous default category for card "+(i+1));
   c.category=next.id;selected.add(next.id);categoriesFilled++;console.log("FILL card",i+1,"category",next.slug);
  }
  const cat=allCats.find(v=>v.id===c.category);
  if(!cat)stop("Existing category not published on card "+(i+1));
  await requireMedia(cat.image,"category "+cat.slug);
  const approved=categories.find(v=>"/categories/"+v.slug===cat.uri);
  if(c.brands.includes(null)&&!approved)stop("Custom category has empty brand slots on card "+(i+1)+"; review manually");
  const defaults=approved?brands.filter(v=>categoryBrandSlugs[approved.slug].includes(v.slug)).map(v=>bs.get(v.slug)!):[];
  const existing=new Set(c.brands.filter(Boolean));
  for(let n=0;n<c.brands.length;n++){
   if(!c.brands[n]){const next=defaults.find(v=>!existing.has(v.id));if(!next)stop("No unambiguous default brand on card "+(i+1));c.brands[n]=next.id;existing.add(next.id);brandsFilled++;}
   const brand=allBrands.find(v=>v.id===c.brands[n]);
   if(!brand)stop("Existing brand not published on card "+(i+1));
   await requireMedia(brand.image,"brand "+brand.slug);
  }
  rawCard.cards[i].category=c.category;rawCard.cards[i].brands=[...c.brands];
 }
 validateLayout("home",b,true);
 const created:string[]=[],filled:string[]=[];
 for(const a of assets){
  if(b.media[a.key]){await requireMedia(b.media[a.key].mediaId,a.key);console.log("KEEP",a.key);continue;}
  const bytes=await readFile(path.join(process.cwd(),"public",a.source));
  const m=await sharp(bytes,{limitInputPixels:20_000_000,failOn:"warning"}).metadata();
  if(sum(bytes)!==a.hash||m.format!=="webp"||!m.width||!m.height||bytes.length>5*1024*1024)stop("Approved repository image changed: "+a.source);
  const candidates=(await client.query(mediaSQL+" WHERE sha256_hex=$1 ORDER BY id",[a.hash])).rows as MediaRow[];
  let mediaId:string|undefined;
  for(const candidate of candidates)if(await validMedia(candidate)){mediaId=candidate.id;break;}
  console.log("FILL",a.key,mediaId?"reuse media "+mediaId:"import original WebP",a.source);
  if(apply){
   if(!mediaId){
    const filename=randomUUID()+".webp",location=path.join(root,filename);
    await writeFile(location,bytes,{flag:"wx",mode:0o600});files.push(location);
    mediaId=(await client.query("INSERT INTO media_assets(storage_key,original_filename,mime_type,byte_size,sha256_hex,width_px,height_px,default_alt_text,uploaded_by) VALUES($1,$2,'image/webp',$3,$4,$5,$6,'',$7) RETURNING id::text",["cms-media/"+filename,path.basename(a.source),bytes.length,a.hash,m.width,m.height,actor])).rows[0].id as string;
    await audit("media",mediaId,"p10.home.media",null,{source:a.source});created.push(mediaId);
   }
   await client.query("INSERT INTO page_revision_media(revision_id,block_key,media_id,alt_text,is_decorative) VALUES($1,$2,$3,'',true)",[r.id,a.key,mediaId]);
  }
  filled.push(a.key);
 }
 const changes=categoriesFilled+brandsFilled+filled.length;
 console.log("SUMMARY",categoriesFilled,"category slots,",brandsFilled,"brand slots,",filled.length,"hero images; existing choices retained");
 if(apply&&changes){
  const u=await client.query("UPDATE page_revisions SET blocks=$2::jsonb,lock_version=lock_version+1 WHERE id=$1 AND revision_status='draft' AND lock_version=$3",[r.id,JSON.stringify(r.blocks),r.lock_version]);
  if(u.rowCount!==1)stop("Draft changed concurrently");
  await audit("page",home.id,"p10.home.complete",{revision:r.id,version:r.lock_version,cards:original.find((x:{type:string})=>x.type==="category_brand_cards").cards},{revision:r.id,version:r.lock_version+1,cards:rawCard.cards,filled,created});
 }
 if(apply){commitStarted=true;await client.query("COMMIT");committed=true;console.log(changes?"PASS Home draft completed; still unpublished; text, SEO, filters and other records retained":"PASS no changes needed; Home still draft");}
 else{await client.query("ROLLBACK");console.log("PASS plan only; no database or files written");}
}
async function run(){try{await main()}catch(e){if(!commitStarted)await client.query("ROLLBACK").catch(()=>{});if(!commitStarted)for(const file of files)await unlink(file).catch(()=>{});console.error("STOP Home completion:",e instanceof Error?e.message.slice(0,320):"failed");if(commitStarted&&!committed)console.error("Commit outcome uncertain; files retained. Verify database before retry.");process.exitCode=1;}finally{await client.end().catch(()=>{});}}
void run();
