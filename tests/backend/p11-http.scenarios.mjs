import assert from "node:assert/strict";
import {seedP9} from "./cms-http.scenarios.mjs";
import sharp from "sharp";
import {randomUUID} from "node:crypto";
export async function runP11HttpScenarios({origin,client,database,browser=false,backup=false}){
 assert.match(database,/^khaji_p11_(?:[a-f0-9]{12}|local)$/);
 assert.equal((await client.query("SELECT current_database() name")).rows[0].name,database);
 const token=randomUUID().slice(0,8),admin=await seedP9(client,"super_admin","p11"),price=await seedP9(client,"price_manager","p11");
 const login=async u=>{const r=await fetch(origin+"/api/auth/sign-in/email",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({email:u.email,password:u.password})});assert.equal(r.status,200,"login");return r.headers.getSetCookie().map(s=>s.split(";")[0]).join("; ");};
 const a=await login(admin),p=await login(price);
 const call=async(path,method="GET",body,cookie=a,expected=200)=>{
 const r=await fetch(origin+path,{method,headers:{origin,...(cookie?{cookie}:{}),...(body===undefined?{}:{"content-type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"manual",signal:AbortSignal.timeout(60000)});const result=await r.json();assert.equal(r.status,expected,method+" "+path+" "+r.status+" "+(result.error?.code??"")+" "+JSON.stringify(result.error?.issues??[]));return result.data;
 };
 const users="/api/admin/system?kind=users",audit="/api/admin/system?kind=audit",cms="/api/admin/cms",media="/api/admin/media",site="/api/admin/site";
 await call(users,"GET",undefined,null,401);await call(users,"GET",undefined,p,403);
 const temp={email:"p11-"+token+"@example.test",name:"مدیر آزمایشی",password:"Synthetic-"+randomUUID(),roles:["price_manager"]};
 const created=await call(users,"POST",{action:"create",...temp});
 const user=async id=>(await call(users+"&q="+encodeURIComponent(id===created.id?temp.email:admin.email))).items.find(x=>x.id===id);
 let u=await user(created.id);assert.ok(u);assert.equal(u.active,true);assert.ok(!JSON.stringify(u).includes(temp.password));
 let cookie=await login(temp);
 await call(users,"POST",{action:"reset",id:u.id,version:u.version,password:"Synthetic-"+randomUUID()});
 await call("/api/admin/pricing","GET",undefined,cookie,401);
 u=await user(created.id);await call(users,"POST",{action:"update",id:u.id,version:u.version,name:u.name,roles:["price_manager"],active:false});
 assert.equal((await user(created.id)).active,false);
 const me=await user(admin.id);await call(users,"POST",{action:"update",id:me.id,version:me.version,name:me.name,roles:me.roles,active:false},a,422);
 const log=await call(audit+"&action=admin.");assert.ok(log.items.some(x=>x.action==="admin.create"));assert.ok(!JSON.stringify(log).includes(temp.password));
 assert.equal((await call("/api/admin/system?kind=backups")).configured,backup);
 console.log("PASS user management, permission checks, reset/session invalidation, self-lockout and audit redaction");
 const ca=await call("/api/admin/catalog/categories","POST",{name:"دسته P11 "+token,slug:"p11-"+token,parentId:null,mediaId:null,alt:"",sortOrder:0},a,201);
 const br=await call("/api/admin/catalog/brands","POST",{name:"برند P11 "+token,slug:"p11-"+token,nameEn:"P11",mediaId:null,alt:"",sortOrder:0},a,201);
 const prod=await call("/api/admin/products","POST",{name:"کابل P11 "+token,category:ca.id,brand:br.id,unit:"متر",extra:[],initial:"123000"},a,201);
 const csv=await fetch(origin+"/api/admin/products/export?format=csv&q="+encodeURIComponent(prod.code),{headers:{cookie:a}});assert.equal(csv.status,200);assert.ok((await csv.text()).includes(prod.code));
 const xlsx=await fetch(origin+"/api/admin/products/export?format=price&q="+encodeURIComponent(prod.code),{headers:{cookie:a}});assert.equal(xlsx.status,200);const file=Buffer.from(await xlsx.arrayBuffer());assert.equal(file.subarray(0,2).toString(),"PK");
 const validated=await call("/api/admin/imports","POST",{mode:"price_update",file:file.toString("base64")},a,201);assert.equal(validated.ready,true);assert.equal(validated.rows[0].key,prod.code);assert.equal(validated.rows[0].amount,"123000");
 await call("/api/admin/imports","PUT",{id:validated.id});
 assert.equal((await client.query("SELECT amount_toman::text amount FROM product_prices WHERE product_id=$1",[prod.id])).rows[0].amount,"123000");
 console.log("PASS populated Excel round trip, product code CSV and exact price");
 const png=await sharp({create:{width:24,height:24,channels:3,background:"#b9af7c"}}).png().toBuffer();
 const m=await call(media,"POST",{filename:"p11-"+token+".png",alt:"تصویر تست",file:png.toString("base64")},a,201);
 const img=await fetch(origin+media+"/"+m.id,{headers:{cookie:a}});assert.equal(img.headers.get("content-type"),"image/webp");
 const detail=id=>call(cms+"?pageId="+id),ref=d=>({page:d.page.id,revision:d.revision.id,version:d.revision.version});
 for(const item of [ca,br]){await call(cms,"POST",{action:"open",page:item.contentId,latest:null});const d=await detail(item.contentId);await call(cms,"POST",{action:"publish",...ref(d)});}
 const article=await call(cms,"POST",{action:"create",type:"article",title:"راهنمای خرید "+token,slug:"راهنمای-خرید-"+token,parent:ca.contentId,category:ca.id});
 let d=await detail(article.page);
 const text={id:"rich-1",type:"text",schemaVersion:1,document:[{kind:"p",direction:"rtl",align:"center",runs:[{text:"P11_FORMAT_"+token,bold:true,italic:false,underline:true,link:"",font:"mono",size:"large",color:"blue"}]},{kind:"ul",runs:[{text:"تست فهرست",bold:false,italic:false,underline:false,link:""}]}]};
 const body={...d.revision.body,blocks:[text,{id:"video-1",type:"video",schemaVersion:1,title:"ویدئو",aparatId:"abc123"},{id:"image-1",type:"image",schemaVersion:1,caption:"نمونه"}],media:{"image-1":{mediaId:m.id,alt:"تصویر تست",decorative:false}},filters:{}};
 await call(cms,"POST",{action:"save",...ref(d),body});d=await detail(article.page);
 const draftUrl=d.revision.path;assert.equal((await fetch(origin+draftUrl)).status,404);
 const privatePreview=await fetch(origin+"/admin/preview/"+article.page+"/"+d.revision.id,{headers:{cookie:a},redirect:"manual"});assert.equal(privatePreview.status,200);assert.ok((await privatePreview.text()).includes("P11_FORMAT_"+token));
 await call(cms,"POST",{action:"publish",...ref(d)});
 const live=await fetch(origin+draftUrl);assert.equal(live.status,200);const html=await live.text();assert.ok(html.includes("P11_FORMAT_"+token));assert.ok(html.includes("abc123"));assert.ok(html.includes("font-size:20px"));
 const parent=await fetch(origin+"/categories/p11-"+token);assert.equal(parent.status,200);assert.ok((await parent.text()).includes("راهنمای خرید "+token));
 await call(media,"DELETE",{id:m.id},a,409);
 console.log("PASS protected preview, draft isolation, Persian article, rich formatting, Aparat, publication and category discovery");
 let nav=await call(site+"?kind=navigation&menu=header");
 const first=await call(site,"POST",{action:"navCreate",item:{menu:"header",label:"P11 first",parent:null,target:ca.contentId,external:"",anchor:"",order:0,visible:true},version:nav.version});
 nav=await call(site+"?kind=navigation&menu=header");
 const second=await call(site,"POST",{action:"navCreate",item:{menu:"header",label:"P11 second",parent:null,target:br.contentId,external:"",anchor:"",order:1,visible:true},version:nav.version});
 nav=await call(site+"?kind=navigation&menu=header");
 await call(site,"POST",{action:"navMove",menu:"header",id:second.id,direction:"up",version:nav.version});
 const latest=await call(site+"?kind=navigation&menu=header");assert.equal(latest.items[0].id,second.id);assert.equal(latest.items[1].id,first.id);
 console.log("PASS transactionally reordered menu");
 if(backup){
  const route="/api/admin/system?kind=backups",made=await call(route,"POST",{action:"create"});
  assert.ok(made.id);assert.ok(made.files>=3);assert.ok(made.verified);
  const verified=await call(route,"POST",{action:"verify",id:made.id});assert.equal(verified.id,made.id);
  assert.ok((await call(route)).items.some(x=>x.id===made.id));
  console.log("PASS actual pg_dump, private file manifest, checksum and pg_restore --list");
 }
 if(browser){
  const {chromium}=await import(process.env.KHAJI_P11_PLAYWRIGHT_MODULE||"playwright");
  const b=await chromium.launch({headless:true,...((process.env.KHAJI_P11_CHROMIUM||process.env.KHAJI_BROWSER_EXE)?{executablePath:process.env.KHAJI_P11_CHROMIUM||process.env.KHAJI_BROWSER_EXE,args:process.platform==="linux"?["--no-sandbox"]:[]}:{})});
  try{const ctx=await b.newContext({viewport:{width:1366,height:900}});const page=await ctx.newPage();await page.goto(origin+"/admin/login");await page.locator("#admin-email").fill(admin.email);await page.locator("#admin-password").fill(admin.password);await page.getByRole("button",{name:"ورود به پنل"}).click();await page.waitForURL(origin+"/admin");await page.goto(origin+"/admin/pages?open="+article.page);await page.getByRole("button",{name:"ایجاد / بازکردن پیش‌نویس"}).click();
   const editor=page.getByRole("textbox",{name:"ویرایشگر متن"}).first();await editor.waitFor();await editor.fill("P11_BROWSER_"+token);
   const selectText=async()=>{await editor.evaluate(el=>{el.focus();const r=document.createRange();r.selectNodeContents(el);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);});await editor.dispatchEvent("mouseup");};
   await selectText();
   if(await page.evaluate(()=>document.queryCommandState("bold"))){await page.getByRole("button",{name:"ضخیم",exact:true}).first().click();await selectText();}
   await page.getByRole("button",{name:"ضخیم",exact:true}).first().click();
   await selectText();await page.getByRole("combobox",{name:"اندازه فونت"}).first().selectOption("5");
   await page.waitForTimeout(4300);
   const saved=await detail(article.page);assert.ok(JSON.stringify(saved.revision.body).includes("P11_BROWSER_"+token));assert.ok(saved.revision.body.blocks[0].document.some(n=>n.runs.some(r=>r.bold)));assert.ok(saved.revision.body.blocks[0].document.some(n=>n.runs.some(r=>r.size==="xlarge")));
   await page.getByRole("button",{name:"تصویر شاخص (کاور صفحه)، انتخاب"}).click();
   await page.getByRole("dialog",{name:"تصویر شاخص (کاور صفحه)"}).getByText("p11-"+token+".png",{exact:true}).waitFor();
   await page.waitForFunction(()=>Array.from(document.querySelectorAll("dialog img")).some(x=>x.naturalWidth>0));
   await page.getByRole("dialog",{name:"تصویر شاخص (کاور صفحه)"}).getByRole("button",{name:"بستن",exact:true}).click();
   await page.goto(origin+"/admin/media");await page.getByText("p11-"+token+".png",{exact:true}).waitFor();await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+3));
   console.log("PASS browser rich editor, autosave, visual media and responsive layout");
  }finally{await b.close();}
 }
}
