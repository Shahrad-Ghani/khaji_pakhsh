"use client";
import {useState,useEffect} from "react";
import type {Row} from "@/server/products/contracts";
import {api,errorMessage,fmt,Confirmation} from "./shared";
import {AdminErrorDialog} from "../common/admin-error-dialog";
import shell from "@/app/admin/admin.module.css";
import s from "../products/products.module.css";
type Event={id:string;productId:string;code:string;name:string;old:string|null;next:string|null;oldUnit:string;newUnit:string;source:string;batch:string|null;actor:string;stamp:string};
const labels:Record<string,string>={manual:"دستی",excel:"اکسل",rollback:"بازگردانی",clear:"حذف قیمت"};
export function History({write}:{write:boolean}){
 const [q,Q]=useState(""),[term,T]=useState(""),[page,G]=useState(1),[data,D]=useState<{items:Event[];more:boolean}>(),[tick,R]=useState(0),[error,E]=useState(""),[pending,P]=useState<{event:Event;row:Row}>(),[busy,W]=useState(false);
 useEffect(()=>{const c=new AbortController();D(undefined);api<{items:Event[];more:boolean}>("/api/admin/pricing?"+new URLSearchParams({q:term,page:String(page)}),"GET",undefined,c.signal).then(r=>{if(!c.signal.aborted)D(r);}).catch(e=>{if(!c.signal.aborted){E(errorMessage(e));D({items:[],more:false});}});return()=>c.abort();},[term,page,tick]);
 async function select(event:Event){W(true);try{const data=await api<{items:Row[]}>("/api/admin/products?q="+encodeURIComponent(event.code));const row=data.items.find(r=>r.code===event.code);if(!row||row.unit!==event.oldUnit){E("واحد فعلی با واحد تاریخی یکسان نیست. مبلغ بازگردانی نمی‌شود.");return;}P({event,row});}catch(e){E(errorMessage(e));}finally{W(false);}}
 async function apply(){W(true);try{await api("/api/admin/pricing","POST",{id:pending!.row.id,version:pending!.row.version,historyId:pending!.event.id});R(x=>x+1);}catch(e){E(errorMessage(e));}finally{W(false);P(undefined);}}
 return <div className={s.root}><div className={shell.pageHead}><h1>تاریخچه قیمت</h1></div><section className={shell.card}><form className={s.line} onSubmit={e=>{e.preventDefault();T(q.trim());G(1);}}><input value={q} maxLength={100} onChange={e=>Q(e.target.value)} placeholder="نام یا کد کالا" aria-label="جست‌وجوی تاریخچه"/><button>جست‌وجو</button><button type="button" onClick={()=>R(x=>x+1)}>تازه‌سازی</button></form>
 {!data?<p>در حال دریافت…</p>:<div className={s.wrap}><table><thead><tr>{["کالا","قیمت و واحد قبلی","قیمت و واحد جدید","منبع","مدیر و زمان","عملیات"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{data.items.map(event=><tr key={event.id}><td>{event.name}<br/><bdi>{event.code}</bdi></td><td data-label="قبلی">{fmt(event.old)} / {event.oldUnit}</td><td data-label="جدید">{fmt(event.next)} / {event.newUnit}</td><td data-label="منبع">{labels[event.source]??event.source}{event.batch&&" #"+event.batch}</td><td data-label="مدیر">{event.actor}<br/>{new Date(event.stamp).toLocaleString("fa-IR",{timeZone:"Asia/Tehran"})}</td><td>{write&&<button disabled={busy} onClick={()=>select(event)}>بازگردانی به قیمت قبلی</button>}</td></tr>)}</tbody></table>{!data.items.length&&<p>تاریخچه‌ای یافت نشد.</p>}</div>}
 <div className={s.line}><button disabled={page===1} onClick={()=>G(page-1)}>قبلی</button>صفحه {page.toLocaleString("fa-IR")}<button disabled={!data?.more} onClick={()=>G(page+1)}>بعدی</button></div></section>
 {pending&&<Confirmation title="بازگردانی قیمت" busy={busy} cancel={()=>P(undefined)} apply={apply}><p>{pending.row.name}</p><p>{fmt(pending.row.amount)} ← {fmt(pending.event.old)} / {pending.row.unit}</p><p>رویداد جدید ثبت می‌شود و سابقه قبلی حفظ خواهد شد.</p></Confirmation>}
 {error&&<AdminErrorDialog notice={{title:"خطای تاریخچه",message:error}} onDismiss={()=>E("")}/>}</div>;
}
