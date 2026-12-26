import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import argon2 from "argon2";
import sharp from "sharp";
export async function seedP9(client,role,prefix="p9"){
 const password="Synthetic-"+randomUUID(),email=prefix+"-"+role+"-"+randomUUID().slice(0,8)+"@example.test";
 const id=(await client.query("INSERT INTO admin_users(email,display_name) VALUES($1,$2) RETURNING id::text",[email,role])).rows[0].id;
 const hash=await argon2.hash(password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1});
 await client.query("INSERT INTO auth_accounts(account_id,provider_id,user_id,password) VALUES($1,'credential',$2,$3)",[id,id,hash]);
 await client.query("INSERT INTO admin_user_roles(admin_user_id,role_id) SELECT $1,id FROM roles WHERE code=$2",[id,role]);
 return {id,email,password};
}
export async function runCmsHttpScenarios({origin,client,database}){
 assert.match(database,/^khaji_p9_[a-f0-9]{12}$/);assert.equal((await client.query("select current_database() name")).rows[0].name,database);
 const users=[];for(const r of ["super_admin","content_editor","seo_editor","price_manager"])users.push(await seedP9(client,r));
 async function login(user){const r=await fetch(origin+"/api/auth/sign-in/email",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({email:user.email,password:user.password}),signal:AbortSignal.timeout(60000)});assert.equal(r.status,200);await r.text();return r.headers.getSetCookie().map(s=>s.split(";",1)[0]).join("; ");}
 const cookies=[];for(const u of users)cookies.push(await login(u));const [s,c,e,p]=cookies;
 const cms="/api/admin/cms",media="/api/admin/media",site="/api/admin/site";
 async function call(url,method,cookie,body,status=200,requestOrigin=origin){
 const r=await fetch(origin+url,{method,headers:{...(cookie?{cookie}:{}),origin:requestOrigin,...(body===undefined?{}:{"content-type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"manual",signal:AbortSignal.timeout(60000)});const result=await r.json();assert.equal(r.status,status,`${method} ${url}: expected ${status}, got ${r.status} ${result.error?.code??""} ${JSON.stringify(result.error?.issues??[])}`);assert.match(r.headers.get("cache-control")??"",/no-store/);assert.ok(result.requestId);if(status>=400)assert.ok(!JSON.stringify(result).includes("SELECT"));return result.data;
 }
 const act=(v,cookie=c,status=200)=>call(cms,"POST",cookie,v,status);
 const details=(id,cookie=c,rev=undefined)=>call(cms+"?pageId="+id+(rev?"&revision="+rev:""),"GET",cookie);
 const ref=d=>({page:d.page.id,revision:d.revision.id,version:d.revision.version});
 const cat="/api/admin/catalog/categories",brand="/api/admin/catalog/brands";
 const cats=[],brands=[];
 const ca=await call(cat,"POST",s,{name:"P9 Category",slug:"p9-category",parentId:null,mediaId:null,alt:"",sortOrder:0},201);
 cats.push(ca);
 const br=await call(brand,"POST",s,{name:"P9 Brand",slug:"p9-brand",nameEn:"P9",mediaId:null,alt:"",sortOrder:0},201);
 brands.push(br);
 // Use P8 product service for priced and unpriced rows and a second category for scope.
 const child=await call(cat,"POST",s,{name:"P9 Child",slug:"p9-child",parentId:ca.id,mediaId:null,alt:"",sortOrder:0},201);
 const prod=async(name,category,brand,initial)=>call("/api/admin/products","POST",s,{name,category,brand,unit:"عدد",extra:[],...(initial?{initial}:{})},201);
 const x=await prod("P9 priced",ca.id,br.id,"100000"),y=await prod("P9 unpriced",child.id,br.id),z=await prod("P9 hidden",ca.id,br.id,"60000");
 let pr=(await call("/api/admin/products","GET",s)).items;
 await call("/api/admin/products","PUT",s,{items:pr.filter(r=>[x.id,y.id].includes(r.id)).map(({id,version})=>({id,version})),active:true});
 await call(cms,"GET",null,undefined,401);
 await call(cms,"GET",p,undefined,403);
 await call(cms,"POST",c,{action:"create",type:"article",title:"no",slug:"no",parent:null,category:null},403,"https://foreign.invalid");
 const png=await sharp({create:{width:24,height:24,channels:3,background:"#b9af7c"}}).png().toBuffer();
 await call(media,"POST",c,{filename:"fake.svg",alt:"",file:Buffer.from("<svg/>").toString("base64")},422);
 const m=(await call(media,"POST",c,{filename:"sample.png",alt:"تصویر",file:png.toString("base64")},201)).id;
 const img=await fetch(origin+media+"/"+m,{headers:{cookie:c}});assert.equal(img.status,200);assert.equal(img.headers.get("content-type"),"image/webp");assert.ok((await img.arrayBuffer()).byteLength>0);
 assert.equal((await fetch(origin+media+"/"+m)).status,401);
 await call(media,"PATCH",c,{id:m,alt:"تصویر جدید",previous:"تصویر"});
 await call(media,"PATCH",c,{id:m,alt:"قدیمی",previous:"تصویر"},409);
 const unused=(await call(media,"POST",c,{filename:"unused.png",alt:"تصویر",file:png.toString("base64")},201)).id;
 await call(media,"DELETE",c,{id:unused});
 assert.equal((await fetch(origin+media+"/"+unused,{headers:{cookie:c}})).status,404);
 console.log("PASS media normalization, MIME verification, auth, safe Alt and unused deletion");
 // Publish catalog pages with fixed scope.
 for(const item of [ca,br]){
  await act({action:"open",page:item.contentId,latest:null});const d=await details(item.contentId);
  assert.equal(d.revision.body.filters.price_table[ item===ca?"category":"brand"],item.id);
  await act({action:"publish",...ref(d)});
 }
 const created=await act({action:"create",type:"article",title:"P9 guide",slug:"p9-guide",parent:ca.contentId,category:ca.id});
 let d=await details(created.page);const initial=d.revision;
 assert.equal(d.revision.path,"/categories/p9-category/p9-guide");
 const text={id:"rich-1",type:"text",schemaVersion:1,document:[{kind:"h2",runs:[{text:"عنوان آزمایشی",bold:true,italic:false,underline:false,link:""}]},{kind:"p",runs:[{text:"متن امن <script>",bold:false,italic:true,underline:true,link:"/contact"}]}]};
 const image={id:"image-1",type:"image",schemaVersion:1,caption:"نمونه"};
 const table={id:"table-1",type:"price_table",schemaVersion:1,title:"قیمت‌ها"};
 const b={...initial.body,blocks:[text,image,table],media:{"image-1":{mediaId:m,alt:"تصویر مقاله",decorative:false},featured:{mediaId:m,alt:"شاخص",decorative:false}},filters:{"table-1":{category:ca.id,brand:br.id,descendants:true}}};
 await act({action:"save",...ref(d),body:b},e,403);
 await act({action:"save",...ref(d),body:{...b,blocks:[...b.blocks,{...table,id:"table-2",amount:123}]}},c,422);
 await act({action:"save",...ref(d),body:b});
 await act({action:"save",...ref(d),body:b},c,409);
 d=await details(created.page);
 const pricePreview=await call(cms+"?preview=1&page="+created.page+"&revision="+d.revision.id,"GET",c);
 assert.deepEqual(pricePreview["table-1"].items.map(x=>[x.name,x.amount]),[["P9 priced","100000"],["P9 unpriced",null]]);
 await call(cms+"?preview=1&page="+created.page+"&revision="+d.revision.id,"GET",e,undefined,403);
 await call(media,"DELETE",c,{id:m},409);
 await act({action:"seo",...ref(d),seo:{...d.revision.seo,seoTitle:"P9 SEO Title",description:"P9 Meta",index:true}},c,403);
 await act({action:"seo",...ref(d),seo:{...d.revision.seo,seoTitle:"P9 SEO Title",description:"P9 Meta",index:true}},e);
 d=await details(created.page);await act({action:"publish",...ref(d)},e,403);
 const samePublish={action:"publish",...ref(d)};
 const raced=await Promise.all([0,1].map(()=>fetch(origin+cms,{method:"POST",headers:{cookie:c,origin,"content-type":"application/json"},body:JSON.stringify(samePublish),signal:AbortSignal.timeout(60000)})));
 assert.deepEqual(raced.map(r=>r.status).sort(),[200,409]);await Promise.all(raced.map(r=>r.text()));
 const published=await details(created.page);assert.equal(published.page.status,"published");
 const cs=(await client.query("select canonical_path,seo_title,robots_index from content_items where id=$1",[created.page])).rows[0];
 assert.deepEqual(cs,{canonical_path:"/categories/p9-category/p9-guide",seo_title:"P9 SEO Title",robots_index:true});
 const clash=await act({action:"create",type:"article",title:"P9 duplicate",slug:"p9-guide",parent:ca.contentId,category:null});
 await act({action:"publish",...ref(await details(clash.page))},c,409);
 const priced=(await call("/api/admin/products?"+new URLSearchParams({q:x.code}),"GET",s)).items.find(v=>v.id===x.id);
 await call("/api/admin/pricing","PATCH",p,{id:x.id,version:priced.version,amount:"120000"});
 assert.equal((await call(cms+"?preview=1&page="+created.page+"&revision="+published.revision.id,"GET",c))["table-1"].items[0].amount,"120000");
 await act({action:"open",page:created.page,latest:published.latest.id});
 d=await details(created.page);assert.equal(d.page.status,"published");assert.equal(d.revision.body.media["image-1"].mediaId,m);
 // Draft URL collision leaves published state untouched; save can stage, publish cannot.
 await act({action:"save",...ref(d),body:{...d.revision.body,slug:"p9-renamed"}});
 d=await details(created.page);
 const oldPath=published.page.path;assert.equal(d.page.path,oldPath);
 await act({action:"publish",...ref(d)});
 d=await details(created.page);assert.equal(d.page.path,"/categories/p9-category/p9-renamed");
 assert.equal((await client.query("select target_path from seo_redirects where source_path=$1",[oldPath])).rows[0].target_path,d.page.path);
 assert.equal((await client.query("select count(*) n from page_revisions where page_content_item_id=$1 and revision_status='published'",[created.page])).rows[0].n,"1");
 await act({action:"restore",page:created.page,revision:published.revision.id,latest:d.latest.id,latestVersion:d.latest.version});
 d=await details(created.page);assert.equal(d.revision.status,"draft");assert.equal(d.revision.body.slug,"p9-renamed");assert.equal(d.page.status,"published");
 await act({action:"save",...ref(d),body:{...d.revision.body,parent:created.page}},c,409);
 assert.equal((await call(cms+"?preview=1&page="+created.page+"&revision="+d.revision.id,"GET",c))["table-1"].items[0].amount,"120000");
 console.log("PASS CMS revisions, live scoped price preview, SEO rights, concurrent publication, URL collision, redirect and restore");
 // fixed homepage can draft but not reorder or publish incomplete cards
 const h=await act({action:"create",type:"home",title:"خانه",slug:"home",parent:null,category:null});
 let hd=await details(h.page);await act({action:"save",...ref(hd),body:{...hd.revision.body,blocks:[...hd.revision.body.blocks].reverse()}},c,422);
 await act({action:"publish",...ref(hd)},c,422);
 await act({action:"create",type:"home",title:"دوم",slug:"home",parent:null,category:null},c,409);
 // Synthetic catalog rows to match the fixed 8 cards × 6 logos, valid published catalog identities.
 for(let i=1;i<8;i++){const ci=(await client.query("insert into content_items(content_type,slug,canonical_path,status,published_at) values('category',$1,$2,'published',now()) returning id::text",["p9-home-cat-"+i,"/categories/p9-home-cat-"+i])).rows[0].id;cats.push((await client.query("insert into categories(content_item_id,title) values($1,$2) returning id::text",[ci,"Category "+i])).rows[0]);}
 for(let i=1;i<6;i++){const ci=(await client.query("insert into content_items(content_type,slug,canonical_path,status,published_at) values('brand',$1,$2,'published',now()) returning id::text",["p9-home-brand-"+i,"/brands/p9-home-brand-"+i])).rows[0].id;brands.push((await client.query("insert into brands(content_item_id,name_fa) values($1,$2) returning id::text",[ci,"Brand "+i])).rows[0]);}
 const homeBody=structuredClone(hd.revision.body);homeBody.blocks.find(x=>x.type==="category_brand_cards").cards=cats.map(x=>({category:x.id,brands:brands.map(y=>y.id)}));
 await act({action:"save",...ref(hd),body:homeBody});hd=await details(h.page);await act({action:"publish",...ref(hd)});
 const home=await details(h.page);assert.equal(home.page.path,"/");
 const contact=await act({action:"create",type:"contact",title:"تماس",slug:"contact",parent:null,category:null});await act({action:"publish",...ref(await details(contact.page))});
 console.log("PASS locked home and contact templates; complete card layout and incomplete publication gate");
 // Navigation graph, dependencies, URL safety and settings
 const getNav=()=>call(site+"?kind=navigation&menu=header","GET",c);
 const nav=async(item,version)=>call(site,"POST",c,{action:"navCreate",item,version});
 let n=await getNav();const item={menu:"header",label:"خانه",parent:null,target:h.page,external:"",anchor:"price-lists",order:0,visible:true};
 const n1=await nav(item,n.version);
 await call(site,"POST",c,{action:"navCreate",item,version:n.version},409);
 n=await getNav();const n2=await nav({...item,label:"مقاله",target:created.page,parent:n1.id,anchor:"",order:1},n.version);
 n=await getNav();await call(site,"POST",c,{action:"navUpdate",id:n1.id,item:{...item,parent:n2.id},version:n.version},409);
 await call(site,"POST",c,{action:"navDelete",id:n1.id,menu:"header",version:n.version},409);
 await call(site,"POST",c,{action:"navCreate",item:{...item,anchor:"random"},version:n.version},422);
 await act({action:"unpublish",page:created.page,revision:d.published.id,version:d.published.version},c,409);
 const rd=await call(site,"POST",e,{action:"redirectCreate",source:"/old-page",target:"/contact",code:308,reason:"legacy"});
 await call(site,"POST",e,{action:"redirectCreate",source:"/old-other",target:"/old-page",code:301,reason:"chain"},409);
 await call(site,"POST",e,{action:"redirectDelete",id:rd.id});
 const set=await call(site+"?kind=settings","GET",s);
 await call(site+"?kind=settings","GET",c,undefined,403);
 await call(site,"POST",s,{action:"settings",version:set.version,value:{...set.value,siteName:"خاجی تست P9",logo:m,logoAlt:"لوگو"}});
 await call(site,"POST",s,{action:"settings",version:set.version,value:set.value},409);
 assert.equal((await call(site+"?kind=settings","GET",s)).value.siteName,"خاجی تست P9");
 assert.ok(Number((await client.query("select count(*) n from audit_logs where action like 'cms.%' or action like 'media.%' or action like 'navigation.%'")).rows[0].n)>10);
 console.log("PASS navigation graph and references, SEO redirects, settings optimistic locking and audit");
 // disposable-only remove grants mid-session
 await client.query("DELETE FROM admin_user_roles WHERE admin_user_id=$1",[users[1].id]);await call(cms,"GET",c,undefined,403);
 console.log("PASS live revoked permissions");
}
