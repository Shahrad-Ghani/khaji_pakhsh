import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import fs from "node:fs/promises";
import path from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import sharp from "sharp";
import {seedP9} from "./cms-http.scenarios.mjs";

async function browserExecutable(){
 const candidates=[process.env.KHAJI_BROWSER_EXE,
 ...[process.env.PROGRAMFILES,process.env["PROGRAMFILES(X86)"],process.env.LOCALAPPDATA].filter(Boolean).flatMap(d=>[path.join(d,"Microsoft","Edge","Application","msedge.exe"),path.join(d,"Google","Chrome","Application","chrome.exe")]),
 "/usr/bin/chromium","/usr/bin/google-chrome"].filter(Boolean);
 for(const p of candidates)try{await fs.access(p);return p;}catch{}
 throw Error("No Chrome/Edge found. Set KHAJI_BROWSER_EXE to installed browser path.");
}
async function waitFor(fn,message,timeout=20000){
 const end=Date.now()+timeout;let reason;
 while(Date.now()<end){try{const result=await fn();if(result)return result;}catch(e){reason=e.message;}await sleep(125);}
 throw Error(message+(reason?" ("+reason.slice(0,100)+")":""));
}
async function connect(url){
 const ws=new WebSocket(url);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
 let seq=0;const pending=new Map();
 ws.addEventListener("message",ev=>{const m=JSON.parse(String(ev.data)),job=pending.get(m.id);if(!job)return;pending.delete(m.id);m.error?job.reject(Error(m.error.message)):job.resolve(m.result);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const t=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout "+method));},20000);pending.set(id,{resolve:x=>{clearTimeout(t);resolve(x);},reject:x=>{clearTimeout(t);reject(x);}});ws.send(JSON.stringify({id,method,params}));});
 return {send,close:()=>ws.close()};
}
export async function runCmsBrowserScenarios({origin,client,database,tmp}){
 assert.match(database,/^khaji_p9_[a-f0-9]{12}$/);
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 assert.equal((await client.query("select current_database() name")).rows[0].name,database);
 const exe=await browserExecutable(),profile=path.join(tmp,"browser-profile");
 await fs.mkdir(profile,{recursive:true});
 const imgFile=path.join(tmp,"p9-ui-image.png");
 await sharp({create:{width:40,height:30,channels:3,background:"#b9af7c"}}).png().toFile(imgFile);
 const user=await seedP9(client,"super_admin","p9-ui");
 const args=["--headless=new","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--disable-sync","--no-first-run","--no-default-browser-check","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"--window-size=1440,1000","about:blank"];
 if(process.platform==="linux")args.push("--no-sandbox","--no-zygote","--single-process");
 const browser=spawn(exe,args,{stdio:"ignore",windowsHide:true});
 let c;
 try{
 const port=await waitFor(async()=>{const line=(await fs.readFile(path.join(profile,"DevToolsActivePort"),"utf8")).split(/\r?\n/)[0];return /^\d+$/.test(line)?Number(line):null;},"Browser failed to start",30000);
 const target=await waitFor(async()=>{const r=await fetch("http://127.0.0.1:"+port+"/json/list");return (await r.json()).find(x=>x.type==="page"&&x.webSocketDebuggerUrl);},"No browser tab");
 c=await connect(target.webSocketDebuggerUrl);
 await c.send("Page.enable");await c.send("Runtime.enable");await c.send("DOM.enable");
 const ev=async expression=>{const result=await c.send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error("Browser evaluation failed");return result.result.value;};
 const j=JSON.stringify;
 const until=async(expr,msg,timeout=20000)=>waitFor(()=>ev(expr),msg,timeout);
 const goto=async(p)=>{await c.send("Page.navigate",{url:origin+p});await until(`location.pathname===${j(p)}&&document.readyState!=="loading"`,"Page not ready "+p);};
 const visible="e=>!!(e.offsetWidth||e.offsetHeight||e.getClientRects().length)";
 const buttons=(name)=>`Array.from(document.querySelectorAll("button")).filter(${visible}).find(e=>!e.disabled&&e.textContent.trim()===${j(name)})`;
 const click=async name=>{await until(`!!(${buttons(name)})`,"Button not available "+name);assert.equal(await ev(`(()=>{const e=${buttons(name)};if(!e)return false;e.scrollIntoView({block:"center"});e.click();return true;})()`),true);};
 const findLabel=(name)=>`Array.from(document.querySelectorAll("label")).filter(${visible}).find(e=>e.childNodes[0]?.textContent?.trim()===${j(name)})?.querySelector("input,textarea,select")`;
 const fillExpr=async(expr,value)=>{await until(`!!(${expr})`,"Field not found");assert.equal(await ev(`(()=>{const e=${expr};if(!e||e.matches(":disabled"))return false;e.focus();const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(e,${j(value)});e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));return true;})()`),true);};
 const fill=(label,value)=>fillExpr(findLabel(label),value);
 const has=async text=>until(`document.body?.innerText.includes(${j(text)})`,"Expected visible "+text);
 const clear=async()=>{await until('!document.querySelector("dialog[open]")',"Dialog did not close");};
 await goto("/admin/login");await fillExpr('document.querySelector("input[type=email]")',user.email);await fillExpr('document.querySelector("input[type=password]")',user.password);await click("ورود به پنل");await until('location.pathname==="/admin"',"Login failed",30000);
 await goto("/admin/media");await has("کتابخانه رسانه");await until('!!document.querySelector("input[type=file]")',"Upload control");
 const doc=await c.send("DOM.getDocument"),inp=await c.send("DOM.querySelector",{nodeId:doc.root.nodeId,selector:"input[type=file]"});await c.send("DOM.setFileInputFiles",{nodeId:inp.nodeId,files:[imgFile]});
 await fill("Alt پیش‌فرض","تصویر مرورگر");await click("بارگذاری تصویر");await has("رسانه بارگذاری شد.");await has("p9-ui-image.png");await clear();
 const mediaId=(await client.query("select id::text from media_assets where original_filename='p9-ui-image.png' order by id desc limit 1")).rows[0].id;
 console.log("PASS browser: real login, file chooser, image upload and library");
 await goto("/admin/pages");await has("صفحات و صفحه‌ساز");await click("+ صفحه جدید");await fill("عنوان صفحه","مقاله مرورگر P9");await fill("Slug","p9-ui-article");await click("ایجاد پیش‌نویس");await has("پیش‌نویس ایجاد شد.");
 await fill("متن","محتوای آزمایشی مرورگر");await click("+ تصویر");
 const imagePicker=`Array.from(document.querySelectorAll("button")).filter(${visible}).find(e=>e.getAttribute("aria-label")==="تصویر، انتخاب")`;
 await until(`!!(${imagePicker})`,"Image picker missing");await ev(`(${imagePicker}).click()`);
 await until(`Array.from(document.querySelectorAll("button")).some(e=>e.textContent.trim().includes("p9-ui-image.png"))`,"Media lookup did not load");
 await ev(`Array.from(document.querySelectorAll("button")).find(e=>e.textContent.trim().includes("p9-ui-image.png")).click()`);
 await fill("Alt تصویر","تصویر مقاله مرورگر");await click("+ جدول قیمت پویا");await click("ذخیره پیش‌نویس");await has("پیش‌نویس ذخیره شد.");
 await click("SEO و Snippet");await fill("عنوان SEO","SEO مرورگر P9");await fill("Meta Description","توضیحات متا مرورگر");await click("ذخیره SEO");await has("اطلاعات SEO ذخیره شد.");
 await click("پیش‌نمایش نسخه ذخیره‌شده");await has("پیش‌نمایش خصوصی");await has("محتوای آزمایشی مرورگر");
 await click("انتشار");await click("تأیید نهایی");await clear();await has("عملیات انجام شد.");await has("منتشرشده");
 const added=(await client.query("select id::text,seo_title,status from content_items where canonical_path='/articles/p9-ui-article'")).rows[0];assert.equal(added?.status,"published");assert.equal(added.seo_title,"SEO مرورگر P9");
 assert.equal((await client.query("select count(*) n from page_revision_media m join page_revisions r on r.id=m.revision_id where r.page_content_item_id=$1 and m.media_id=$2",[added.id,mediaId])).rows[0].n,"1");
 console.log("PASS browser: create article, rich content, image, price block, SEO, preview and publication");
 await goto("/admin/home");await has("مدیریت صفحه اصلی");await click("مدیریت صفحه");await click("ایجاد / بازکردن پیش‌نویس");await has("پیش‌نویس آماده است.");await has("اسلایدر اصلی");
 assert.equal(await ev('Array.from(document.querySelectorAll("button")).some(e=>e.textContent.trim()==="حذف بلوک")'),false);
 await fill("عنوان","عنوان اسلاید تست");await click("ذخیره پیش‌نویس");await has("پیش‌نویس ذخیره شد.");
 console.log("PASS browser: locked Home editor and draft save");
 await goto("/admin/navigation");await has("مدیریت منوها");await click("+ آیتم منو");await fill("عنوان منو","منوی مرورگر");await fill("آدرس خارجی HTTPS","https://example.test/");await click("ذخیره آیتم");await has("منو ذخیره شد.");await has("منوی مرورگر");
 await goto("/admin/seo");await click("ریدایرکت‌ها");await fill("مسیر قدیمی","/browser-legacy");await fill("مسیر مقصد منتشرشده","/articles/p9-ui-article");await click("ثبت ریدایرکت");await has("ریدایرکت ذخیره شد.");
 await goto("/admin/settings");await fill("نام سایت","خاجی مرورگر P9");await click("ذخیره تنظیمات");await has("تنظیمات ذخیره شد.");
 console.log("PASS browser: navigation, redirects, settings");
 await c.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
 for(const route of ["/admin/pages","/admin/home","/admin/media","/admin/navigation","/admin/seo","/admin/settings"]){await goto(route);await sleep(450);assert.equal(await ev("document.documentElement.scrollWidth>innerWidth+2"),false,"Mobile horizontal overflow at "+route);}
 console.log("PASS browser: mobile viewport on all P9 sections");
 }finally{if(c){await c.send("Browser.close").catch(()=>{});c.close();}if(browser.exitCode===null){browser.kill();await Promise.race([once(browser,"exit"),sleep(3000)]);}}
}
