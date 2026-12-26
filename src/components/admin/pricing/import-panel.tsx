"use client";
import {useState,useEffect} from "react";
import {Lookup} from "../products/products";
import {AdminErrorDialog} from "../common/admin-error-dialog";
import {api,errorMessage,fmt,Confirmation} from "./shared";
import {templates} from "./templates";
import shell from "@/app/admin/admin.module.css";
import s from "../products/products.module.css";
type Mode=keyof typeof templates;
type Option={id:string;name:string};
type Preview={number:number;key:string;unit:string|null;amount:string|null;current:string|null;error:string|null;code?:string|null};
type Batch={id:string;ready:boolean;status?:string;rows:Preview[]};
type Summary={id:string;status:string;total:number;valid:number;errors:number};
const statuses:Record<string,string>={validated:"آماده اجرا",rejected:"نامعتبر",applied:"اجراشده",uploaded:"بارگذاری",failed:"ناموفق"};
export function ImportPanel({mode,brands,initial=true,onApplied}:{mode:Mode;brands:boolean;initial?:boolean;onApplied?:()=>void}){
 const [open,O]=useState(false),[file,F]=useState<File|null>(null),[category,C]=useState<Option|null>(null),[brand,B]=useState<Option|null>(null),[unit,U]=useState("عدد"),[batch,S]=useState<Batch|null>(null),[busy,W]=useState(false),[error,E]=useState(""),[confirm,K]=useState(false),[list,L]=useState<Summary[]>([]),[tick,T]=useState(0);
 useEffect(()=>{if(!open)return;const controller=new AbortController();api<{items:Summary[]}>("/api/admin/imports?mode="+mode,"GET",undefined,controller.signal).then(r=>{if(!controller.signal.aborted)L(r.items);}).catch(e=>{if(!controller.signal.aborted)E(errorMessage(e));});return()=>controller.abort();},[open,mode,tick]);
 async function validate(){
 if(busy)return;
 if(!file||!file.name.toLowerCase().endsWith(".xlsx")||file.size<1||file.size>512*1024){E("فایل XLSX تا ۵۱۲ کیلوبایت انتخاب کنید.");return;}
 if(mode==="product_create"&&!category){E("دسته اصلی را انتخاب کنید.");return;}
 W(true);S(null);
 try{
 const arr=new Uint8Array(await file.arrayBuffer());let encoded="";
 for(let i=0;i<arr.length;i+=8192)encoded+=String.fromCharCode(...arr.subarray(i,i+8192));
 const data=btoa(encoded);
 S(await api<Batch>("/api/admin/imports","POST",{mode,file:data,...(mode==="product_create"?{category:category?.id,brand:brand?.id??null,unit}:{})}));T(x=>x+1);
 }catch(e){E(errorMessage(e));}finally{W(false);}
 }
 async function view(id:string){W(true);try{S(await api<Batch>("/api/admin/imports?id="+id));}catch(e){E(errorMessage(e));}finally{W(false);}}
 async function apply(){W(true);try{await api("/api/admin/imports","PUT",{id:batch!.id});S(await api<Batch>("/api/admin/imports?id="+batch!.id));T(x=>x+1);if(mode==="product_create")window.dispatchEvent(new Event("khaji-products-imported"));onApplied?.();}catch(e){E("اجرای گروهی تأیید نشد. "+errorMessage(e)+" در صورت تغییر داده‌ها فایل را دوباره اعتبارسنجی کنید.");}finally{K(false);W(false);}}
 function download(){if(!batch)return;const text="row_number,product_code\r\n"+batch.rows.map(r=>r.number+","+r.code).join("\r\n");const url=URL.createObjectURL(new Blob([text],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="khaji-import-"+batch.id+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <section className={`${shell.card} ${s.root}`}><div className={s.line}><button type="button" disabled={busy} onClick={()=>O(!open)}>{open?"بستن ورود گروهی":"ورود گروهی "+(mode==="product_create"?"محصولات جدید":"قیمت‌ها")}</button><a download={mode+".xlsx"} href={"data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,"+templates[mode]}>دانلود الگوی XLSX</a></div>
 {open&&<>
 <fieldset disabled={busy} className={s.grid}>
 <label>فایل اکسل<input type="file" accept=".xlsx" onChange={e=>{F(e.target.files?.[0]??null);S(null);}}/></label>
 {mode==="product_create"&&<><Lookup kind="categories" label="دسته اصلی" value={category} choose={o=>{C(o);S(null);}} fail={E}/>{brands&&<Lookup kind="brands" label="برند اختیاری" value={brand} choose={o=>{B(o);S(null);}} fail={E}/>}<label>واحد پیش‌فرض (اگر سلول واحد خالی باشد)<input value={unit} maxLength={40} onChange={e=>{U(e.target.value);S(null);}}/></label></>}
 </fieldset>
 <p>حداکثر ۲۵۰ ردیف، یک شیت، بدون فرمول. {mode==="product_create"?(initial?"قیمت اولیه اختیاری است. نام تکراری رد می‌شود.":"ستون قیمت را خالی بگذارید."):"هر کد KHJ فقط یک بار در فایل باشد. تمام مبلغ‌ها به تومان."}</p>
 <div className={s.line}><button type="button" disabled={busy} onClick={validate} className={shell.primaryButton}>اعتبارسنجی و پیش‌نمایش</button></div>
 {batch&&<><h3>بسته {batch.id} · {batch.status?statuses[batch.status]??batch.status:batch.ready?"آماده اجرا":"دارای خطا"}</h3>
 <div className={s.wrap}><table><thead><tr>{["ردیف","کالا / کد","واحد","قیمت قبلی","قیمت جدید","نتیجه"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{batch.rows.map(r=><tr key={r.number}><td>{r.number}</td><td>{r.key}</td><td data-label="واحد">{r.unit??"—"}</td><td data-label="قبلی">{mode==="product_create"?"—":fmt(r.current)}</td><td data-label="جدید">{fmt(r.amount)}</td><td>{r.error?<span className={s.err}>{r.error}</span>:r.code&&batch.status==="applied"?r.code:"معتبر"}</td></tr>)}</tbody></table></div>
 {batch.ready&&<button type="button" disabled={busy} className={shell.primaryButton} onClick={()=>K(true)}>اعمال کل بسته</button>}
 {batch.status==="applied"&&<button type="button" onClick={download}>دریافت کدهای نهایی (CSV)</button>}
 </>}
 <h3>۵۰ بسته اخیر شما</h3>
 {list.length===0?<p>بسته‌ای وجود ندارد.</p>:<div className={s.wrap}><table><thead><tr><th>شناسه</th><th>وضعیت</th><th>ردیف معتبر / کل</th><th>عملیات</th></tr></thead><tbody>{list.map(b=><tr key={b.id}><td>{b.id}</td><td>{statuses[b.status]??b.status}</td><td>{b.valid} / {b.total}</td><td><button type="button" disabled={busy} onClick={()=>view(b.id)}>مشاهده</button></td></tr>)}</tbody></table></div>}
 </>}
 {confirm&&batch&&<Confirmation title="تأیید ورود گروهی" busy={busy} cancel={()=>K(false)} apply={apply}><p>{batch.rows.length.toLocaleString("fa-IR")} ردیف در یک تراکنش اعمال می‌شوند. {mode==="product_create"?"محصولات جدید غیرفعال خواهند بود.":"قیمت کالاهای فعال در جدول‌های پویا تغییر می‌کند."}</p></Confirmation>}
 {error&&<AdminErrorDialog notice={{title:"ورود گروهی انجام نشد",message:error}} onDismiss={()=>E("")}/>}
 </section>;
}
