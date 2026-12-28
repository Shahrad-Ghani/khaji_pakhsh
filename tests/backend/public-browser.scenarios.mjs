import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import fs from "node:fs/promises";
import path from "node:path";
import {setTimeout as sleep} from "node:timers/promises";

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
export async function runPublicBrowserScenarios({origin,client,database,tmp}){
 assert.match(database,/^khaji_p10_[0-9a-f]{12}$/);
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 assert.equal((await client.query("SELECT current_database() name")).rows[0].name,database);
 const exe=await browserExecutable(),profile=path.join(tmp,"p10-browser-profile");
 await fs.mkdir(profile,{recursive:true});
 const args=["--headless=new","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--disable-sync","--no-first-run","--no-default-browser-check","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"--window-size=1440,1000","about:blank"];
 if(process.platform==="linux")args.push("--no-sandbox","--no-zygote","--single-process");
 const browser=spawn(exe,args,{stdio:"ignore",windowsHide:true});let c;
 try{
  const port=await waitFor(async()=>{const line=(await fs.readFile(path.join(profile,"DevToolsActivePort"),"utf8")).split(/\r?\n/)[0];return /^\d+$/.test(line)?Number(line):null;},"Browser failed to start",30000);
  const target=await waitFor(async()=>{const r=await fetch("http://127.0.0.1:"+port+"/json/list");return (await r.json()).find(x=>x.type==="page"&&x.webSocketDebuggerUrl);},"No browser tab");
  c=await connect(target.webSocketDebuggerUrl);
  await c.send("Page.enable");await c.send("Runtime.enable");await c.send("Network.enable");
  await c.send("Network.setBlockedURLs",{urls:["https://*","http://localhost:*"]});
  const ev=async expression=>{const r=await c.send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error("Browser evaluation failed: "+expression.slice(0,100));return r.result.value;};
  const until=async(expr,msg,timeout=20000)=>waitFor(()=>ev(expr),msg,timeout);
  const goto=async(p)=>{await c.send("Page.navigate",{url:origin+p});await until(`location.pathname===${JSON.stringify(p.split("?")[0])}&&document.readyState!=="loading"`,"Page not ready "+p);await sleep(600);};
  const click=async(sel)=>{await until(`!!document.querySelector(${JSON.stringify(sel)})`,"Element missing "+sel);await ev(`document.querySelector(${JSON.stringify(sel)}).click()`);};
  const input=async(sel,value)=>{await until(`!!document.querySelector(${JSON.stringify(sel)})`,"Field missing");await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event("input",{bubbles:true}));})()`);};
  await c.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await c.send("Emulation.setDeviceMetricsOverride",{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await goto("/");
  await until("document.querySelector('.header-logo img')?.naturalWidth>0","Logo not loaded");
  await until("document.querySelector('.hero-slider-image')?.naturalWidth>0","Carousel image not loaded");
  assert.equal(await ev("document.querySelectorAll('.category-brand-card').length"),8);
  await click(".hero-slider-next");
  await until("document.querySelectorAll('.hero-slider-dot')[1]?.getAttribute('aria-pressed')==='true'","Carousel navigation failed");
  await click(".header-search");await until("!!document.querySelector('.public-search-form input')","Search dialog missing");
  await input(".public-search-form input","P10 unpriced child");
  await click(".public-search-form button");
  await until("location.search.includes('P10')&&document.querySelector('.price-table tbody').innerText.includes('P10 unpriced child')","Search form failed");
  assert.equal(await ev("document.querySelectorAll('.price-table tbody tr').length"),1);
  await input(".price-search-field input","P10 secondary active");
  await until("document.querySelector('.price-table tbody').innerText.includes('P10 secondary active')","Live price search failed");
  await click(".inquiry-select-button");await until("document.querySelector('.inquiry-selected-list')?.innerText.includes('P10 secondary active')","Inquiry selection failed");
  await goto("/");await until("document.querySelector('.inquiry-selected-list')?.innerText.includes('P10 secondary active')","Inquiry selection not restored");
  await click(".inquiry-clear");await until("!document.querySelector('.inquiry-selected-list')","Clear inquiry failed");
  console.log("PASS browser: original hero assets, carousel, header search, live search and persistent inquiry");
  await c.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  for(const p of ["/","/categories/wire-cable","/brands/afratab","/contact"]){
   await goto(p);assert.equal(await ev("document.documentElement.scrollWidth>innerWidth+2"),false,"Mobile horizontal overflow at "+p);
  }
  await goto("/");await click(".mobile-menu-toggle");await until("!!document.querySelector('.mobile-nav')","Mobile menu failed");
  await click(".mobile-nav-group button");await until("!!document.querySelector('.mobile-subnav.is-expanded')","Mobile submenu failed");
  await ev("document.querySelector('.mobile-subnav.is-expanded a[href=\"/categories/wire-cable\"]').click()");
  await until("location.pathname==='/categories/wire-cable'","Mobile category link failed");
  console.log("PASS browser: responsive home, category, brand, contact and navigation");
 }finally{if(c){await c.send("Browser.close").catch(()=>{});c.close();}if(browser.exitCode===null){browser.kill();await Promise.race([once(browser,"exit"),sleep(3000)]);}}
}
