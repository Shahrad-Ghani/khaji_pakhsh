import assert from "node:assert/strict";
import sharp from "sharp";
import {seedP9} from "./cms-http.scenarios.mjs";
export {seedP9};
export async function runPublicHttpScenarios({origin,client,database,user}){
 assert.match(database,/^khaji_p10_[0-9a-f]{12}$/);
 assert.equal((await client.query("SELECT current_database() name")).rows[0].name,database);
 async function publicResponse(path,status=200){const r=await fetch(origin+path,{redirect:"manual",signal:AbortSignal.timeout(60000)});assert.equal(r.status,status,`${path}: expected ${status}, got ${r.status}`);return r;}
 async function html(path,status=200){return (await publicResponse(path,status)).text();}
 const counts=(await client.query("SELECT (SELECT count(*)::int FROM categories) cats,(SELECT count(*)::int FROM brands) brands,(SELECT count(*)::int FROM products) products,(SELECT count(*)::int FROM page_revisions WHERE revision_status='published') pages")).rows[0];
 assert.deepEqual(counts,{cats:8,brands:13,products:0,pages:23});
 const home=await html("/");assert.match(home,/تأمین قطعات الکتریکی/);assert.match(home,/category-brand-card/);assert.match(home,/price-panel/);assert.doesNotMatch(home,/قیمت نمونه|سیم افشان ۱٫۵ میلی‌متر/);
 for(const p of ["/categories/wire-cable","/brands/afratab","/contact"])assert.ok((await html(p)).includes("site-header"));
 const mediaId=(await client.query("SELECT setting_value->>'logo' id FROM site_settings WHERE setting_key='site.profile'")).rows[0].id;
 const logo=await publicResponse("/api/public/media/"+mediaId);assert.equal(logo.headers.get("content-type"),"image/webp");assert.match(logo.headers.get("cache-control"),/no-store/);assert.equal((await sharp(Buffer.from(await logo.arrayBuffer())).metadata()).format,"webp");
 assert.match(await html("/sitemap.xml"),/https:\/\/khaji.example.test\/categories\/wire-cable/);
 assert.match(await html("/robots.txt"),/Sitemap: https:\/\/khaji.example.test\/sitemap.xml/);
 await publicResponse("/p10-missing",404);
 console.log("PASS bootstrap rendered 23 published pages, real WebP, empty live price table and SEO");
 const login=await fetch(origin+"/api/auth/sign-in/email",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({email:user.email,password:user.password}),signal:AbortSignal.timeout(60000)});assert.equal(login.status,200);await login.text();const cookie=login.headers.getSetCookie().map(s=>s.split(";",1)[0]).join("; ");
 async function call(url,method="GET",body,status=200){
  const r=await fetch(origin+url,{method,headers:{cookie,origin,...(body===undefined?{}:{"content-type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body),redirect:"manual",signal:AbortSignal.timeout(60000)});
  const result=await r.json();assert.equal(r.status,status,`${method} ${url}: ${r.status} ${result.error?.code??""} ${JSON.stringify(result.error?.issues??[])}`);return result.data;
 }
 const cms="/api/admin/cms",site="/api/admin/site",products="/api/admin/products";
 const act=v=>call(cms,"POST",v),detail=id=>call(cms+"?pageId="+id),ref=d=>({page:d.page.id,revision:d.revision.id,version:d.revision.version});
 const cat=(await client.query("SELECT k.id::text,k.content_item_id::text FROM categories k JOIN content_items c ON c.id=k.content_item_id WHERE c.slug='wire-cable'")).rows[0];
 const brand=(await client.query("SELECT k.id::text FROM brands k JOIN content_items c ON c.id=k.content_item_id WHERE c.slug='afratab'")).rows[0].id;
 const child=await call("/api/admin/catalog/categories","POST",{name:"P10 Child",slug:"p10-child",parentId:cat.id,mediaId:null,alt:"",sortOrder:90},201);
 await act({action:"open",page:child.contentId,latest:null});await act({action:"publish",...ref(await detail(child.contentId))});
 const extra=(await client.query("SELECT k.id::text FROM categories k JOIN content_items c ON c.id=k.content_item_id WHERE c.slug='lighting'")).rows[0].id;
 const create=async(name,category,initial,extras=[])=>call(products,"POST",{name,category,brand,unit:"عدد",extra:extras,...(initial?{initial}:{})},201);
 const a=await create("P10 price active",cat.id,"123456"),b=await create("P10 unpriced child",child.id),c=await create("P10 secondary active",extra,"555000",[cat.id]),d=await create("P10 inactive secret",cat.id,"987654"),e=await create("P10 unrelated active",extra,"345678");
 const get=async id=>(await call(products+"?q=KHJ-"+id)).items.find(v=>v.id===id);
 await call(products,"PUT",{items:await Promise.all([a,b,c,e].map(async x=>{const r=await get(x.id);return {id:r.id,version:r.version}})),active:true});
 const prices=async(path,block="price_table",more={})=>(await publicResponse("/api/public/prices?"+new URLSearchParams({path,block,...more}))).json();
 let rows=(await prices("/categories/wire-cable")).rows;
 assert.deepEqual(rows.map(x=>[x.code,x.price]),[[a.code,"123456"],[b.code,null],[c.code,"555000"]]);
 assert.equal((await prices("/")).rows.length,4);
 assert.equal((await prices("/brands/afratab")).rows.length,4);
 assert.deepEqual((await prices("/categories/wire-cable","price_table",{q:a.code})).rows.map(x=>x.code),[a.code]);
 assert.deepEqual((await prices("/categories/wire-cable","price_table",{category:extra})).rows.map(x=>x.code),[c.code]);
 assert.deepEqual((await prices("/","price_table",{codes:[a.code,d.code].join(",")})).rows.map(x=>x.code),[a.code]);
 let categoryHTML=await html("/categories/wire-cable");assert.match(categoryHTML,/P10 price active/);assert.match(categoryHTML,/استعلام قیمت/);assert.doesNotMatch(categoryHTML,/P10 inactive secret|P10 unrelated active/);
 await call("/api/admin/pricing","PATCH",{id:a.id,version:(await get(a.id)).version,amount:"222222"});
 assert.equal((await prices("/categories/wire-cable")).rows[0].price,"222222");
 await call("/api/admin/products","PUT",{items:[{id:a.id,version:(await get(a.id)).version}],active:false});
 assert.ok(!(await prices("/")).rows.some(x=>x.code===a.code));
 console.log("PASS live products, exact active visibility, secondary/descendant scope, search, unpriced and price refresh");
 const png=await sharp({create:{width:32,height:32,channels:3,background:"#b9af7c"}}).png().toBuffer();
 const up=await call("/api/admin/media","POST",{filename:"p10-only-draft.png",alt:"P10 image",file:png.toString("base64")},201);
 await publicResponse("/api/public/media/"+up.id,404);
 const article=await act({action:"create",type:"article",title:"P10 draft title",slug:"p10-guide",parent:cat.content_item_id,category:cat.id});
 let v=await detail(article.page);
 const originalPath="/categories/wire-cable/p10-guide",newPath="/categories/wire-cable/p10-guide-new";
 const text={id:"rich-1",type:"text",schemaVersion:1,document:[{kind:"p",runs:[{text:"P10 published text <script>",bold:true,italic:false,underline:false,link:""}]}]};
 const image={id:"image-1",type:"image",schemaVersion:1,caption:"P10 caption"};
 const table={id:"table-1",type:"price_table",schemaVersion:1,title:"P10 price block"};
 await act({action:"save",...ref(v),body:{...v.revision.body,blocks:[text,image,table],media:{"image-1":{mediaId:up.id,alt:"P10 image",decorative:false}},filters:{"table-1":{category:cat.id,brand,descendants:true}}}});
 await publicResponse(originalPath,404);
 await publicResponse("/api/public/prices?"+new URLSearchParams({path:originalPath,block:"table-1"}),404);
 await publicResponse("/api/public/media/"+up.id,404);
 v=await detail(article.page);await act({action:"seo",...ref(v),seo:{...v.revision.seo,seoTitle:"P10 SEO",description:"P10 description",index:true,ogImage:up.id,ogAlt:"P10 OG"}});
 v=await detail(article.page);await act({action:"publish",...ref(v)});
 let page=await html(originalPath);assert.match(page,/P10 published text/);assert.match(page,/&lt;script&gt;/);assert.match(page,/P10 SEO/);assert.match(page,/P10 description/);
 assert.equal((await prices(originalPath,"table-1")).rows.length,2);
 await publicResponse("/api/public/media/"+up.id);
 assert.match(await html("/sitemap.xml"),/p10-guide/);
 v=await detail(article.page);await act({action:"open",page:article.page,latest:v.latest.id});
 v=await detail(article.page);await act({action:"save",...ref(v),body:{...v.revision.body,slug:"p10-guide-new",title:"P10 pending secret",blocks:[{...text,document:[{kind:"p",runs:[{text:"P10 pending secret",bold:false,italic:false,underline:false,link:""}]}]}],media:{},filters:{}}});
 page=await html(originalPath);assert.match(page,/P10 published text/);assert.doesNotMatch(page,/P10 pending secret/);
 await publicResponse(newPath,404);
 v=await detail(article.page);await act({action:"publish",...ref(v)});
 const moved=await publicResponse(originalPath,301);assert.equal(new URL(moved.headers.get("location"),origin).pathname,newPath);
 assert.match(await html(newPath),/P10 pending secret/);
 await publicResponse("/api/public/prices?"+new URLSearchParams({path:newPath,block:"table-1"}),404);
 await call(site,"POST",{action:"redirectCreate",source:"/p10-old",target:newPath,code:308,reason:"P10 test"});
 const redirect=await publicResponse("/p10-old",308);assert.equal(new URL(redirect.headers.get("location"),origin).pathname,newPath);
 console.log("PASS draft isolation, nested CMS page, escaped rich text, publish-only media, metadata, 301 and 308");
 // Site settings and live visibility updates.
 let n=await call(site+"?kind=navigation&menu=header");
 const navItem={menu:"header",label:"P10 public menu",parent:null,target:article.page,external:"",anchor:"",order:11,visible:true};
 const nav=await call(site,"POST",{action:"navCreate",item:navItem,version:n.version});
 assert.match(await html("/"),/P10 public menu/);
 n=await call(site+"?kind=navigation&menu=header");
 await call(site,"POST",{action:"navUpdate",id:nav.id,item:{...navItem,visible:false},version:n.version});
 assert.doesNotMatch(await html("/"),/P10 public menu/);
 const profile=await call(site+"?kind=settings");
 await call(site,"POST",{action:"settings",version:profile.version,value:{...profile.value,siteName:"P10 Site",salesPhone:"09120000000",footerText:"P10 Footer"}});
 assert.match(await html("/"),/P10 Footer/);assert.match(await html("/contact"),/09120000000/);
 n=await call(site+"?kind=navigation&menu=header");
 await call(site,"POST",{action:"navDelete",id:nav.id,menu:"header",version:n.version});
 // Remove the inbound redirect created manually so unpublish will not be blocked by dependencies.
 const redirects=await call(site+"?kind=redirects");
 for(const r of redirects.items.filter(r=>r.target===newPath))await call(site,"POST",{action:"redirectDelete",id:r.id});
 v=await detail(article.page);await act({action:"unpublish",page:article.page,revision:v.published.id,version:v.published.version});
 await publicResponse(newPath,404);
 await client.query("UPDATE content_items SET removed_http_status=410 WHERE id=$1",[article.page]);
 await publicResponse(newPath,410);await publicResponse("/api/public/media/"+up.id,404);
 assert.doesNotMatch(await html("/sitemap.xml"),/p10-guide/);
 console.log("PASS navigation and profile refresh, unpublish 404, removed 410 and media/sitemap removal");
 // Regression: production Next params may retain percent-encoded Persian segments.
 const persianSlug="راهتمای-خرید-کابل",persianPath="/categories/wire-cable/"+persianSlug;
 const fa=await act({action:"create",type:"article",title:"راهنمای خرید کابل آزمایشی",slug:persianSlug,parent:cat.content_item_id,category:cat.id});
 let faDetail=await detail(fa.page);
 const faText={...text,document:[{kind:"p",runs:[{text:"متن آزمایش فارسی",bold:false,italic:false,underline:false,link:""}]}]};
 await act({action:"save",...ref(faDetail),body:{...faDetail.revision.body,blocks:[faText]}});
 faDetail=await detail(fa.page);
 assert.equal(faDetail.revision.path,persianPath);
 await publicResponse(encodeURI(persianPath),404);
 await act({action:"publish",...ref(faDetail)});
 for(const uri of [persianPath,encodeURI(persianPath)]){
  const rendered=await html(uri);assert.match(rendered,/متن آزمایش فارسی/);assert.match(rendered,/<title>راهنمای خرید کابل آزمایشی/);
 }
 await publicResponse("/categories/wire-cable/"+encodeURIComponent(encodeURIComponent(persianSlug)),404);
 await publicResponse("/categories/wire-cable%2F"+encodeURIComponent(persianSlug),404);
 // The category and brand single-segment routes need the same decoding.
 const faCat=await call("/api/admin/catalog/categories","POST",{name:"دسته آزمایشی",slug:"دسته-آزمایشی",parentId:null,mediaId:null,alt:"",sortOrder:99},201);
 await act({action:"open",page:faCat.contentId,latest:null});await act({action:"publish",...ref(await detail(faCat.contentId))});
 assert.match(await html("/categories/دسته-آزمایشی"),/دسته آزمایشی/);
 const faBrand=await call("/api/admin/catalog/brands","POST",{name:"برند آزمایشی",nameEn:"Test brand",slug:"برند-آزمایشی",mediaId:null,alt:"",sortOrder:99},201);
 await act({action:"open",page:faBrand.contentId,latest:null});await act({action:"publish",...ref(await detail(faBrand.contentId))});
 assert.match(await html("/brands/برند-آزمایشی"),/برند آزمایشی/);
 // Ensure redirects keep percent-encoded Location usable and publication guards remain active.
 await call(site,"POST",{action:"redirectCreate",source:"/articles/راهنمای-قدیمی",target:persianPath,code:308,reason:"Persian URL regression"});
 const faRedirect=await publicResponse("/articles/راهنمای-قدیمی",308);
 assert.equal(decodeURI(new URL(faRedirect.headers.get("location"),origin).pathname),persianPath);
 assert.match(await html(new URL(faRedirect.headers.get("location"),origin).pathname),/متن آزمایش فارسی/);
 console.log("PASS Persian nested article and category/brand URLs, metadata and redirects; encoded path abuse rejected");

}
