"use client";
import {useState,useEffect} from "react";
import {type Row,money} from "@/server/products/contracts";
import {AdminErrorDialog} from "../common/admin-error-dialog";
import {Lookup} from "../products/products";
import {ImportPanel} from "./import-panel";
import {api,errorMessage,fmt,Confirmation} from "./shared";
import shell from "@/app/admin/admin.module.css";
import s from "../products/products.module.css";
type Result={items:Row[];more:boolean;prices:boolean};
type Edit={row:Row;value:string;clear:boolean};
type Pending={row:Row;next:string|null};
export function Prices({write,canImport,readProducts,categories,brands}:{write:boolean;canImport:boolean;readProducts:boolean;categories:boolean;brands:boolean}){
 const [q,Q]=useState(""),[term,T]=useState(""),[page,G]=useState(1),[tick,R]=useState(0),[data,D]=useState<Result>(),[editing,J]=useState<Edit>(),[pending,P]=useState<Pending>(),[busy,W]=useState(false),[error,E]=useState(""),[message,M]=useState(""),[failed,F]=useState(false),[cat,C]=useState<{id:string;name:string}|null>(null),[brand,B]=useState<{id:string;name:string}|null>(null),[active,A]=useState(""),[priced,Pr]=useState("");
 const filters={q:term,...(cat?{category:cat.id}:{}),...(brand?{brand:brand.id}:{}),...(active?{active}:{}),...(priced?{priced}:{})};
 const reload=()=>R(x=>x+1);
 useEffect(()=>{if(!readProducts)return;const c=new AbortController();D(undefined);F(false);api<Result>("/api/admin/products?"+new URLSearchParams({...filters,page:String(page)}),"GET",undefined,c.signal).then(r=>{if(!c.signal.aborted)D(r);}).catch(e=>{if(!c.signal.aborted){F(true);E(errorMessage(e));}});return()=>c.abort();},[term,page,tick,readProducts,cat,brand,active,priced]);
 function prepare(){if(!editing)return;if(editing.clear){P({row:editing.row,next:null});return;}const p=money.safeParse(editing.value);if(!p.success){E("قیمت صحیح و مثبت را به تومان وارد کنید.");return;}P({row:editing.row,next:p.data});}
 async function apply(){W(true);try{await api("/api/admin/pricing","PATCH",{id:pending!.row.id,version:pending!.row.version,amount:pending!.next});M("قیمت ثبت شد.");J(undefined);reload();}catch(e){E(errorMessage(e));}finally{W(false);P(undefined);}}
 return <div className={s.root}><div className={shell.pageHead}><h1>قیمت‌ها و ورود گروهی</h1></div>
 {message&&<p role="status" className={s.ok}>{message}</p>}
 {readProducts&&<section className={shell.card}><form className={s.line} onSubmit={e=>{e.preventDefault();T(q.trim());G(1);}}><input aria-label="جست‌وجوی کالا" value={q} maxLength={100} onChange={e=>Q(e.target.value)} placeholder="کد یا نام کالا"/><button>جست‌وجو</button><button type="button" onClick={reload}>تازه‌سازی</button></form>
 <div className={s.grid}>{categories&&<Lookup kind="categories" label="دسته" value={cat} choose={v=>{C(v);G(1);}} fail={E}/>}{brands&&<Lookup kind="brands" label="برند" value={brand} choose={v=>{B(v);G(1);}} fail={E}/>}<label>وضعیت<select value={active} onChange={e=>{A(e.target.value);G(1);}}><option value="">همه</option><option value="yes">فعال</option><option value="no">غیرفعال</option></select></label><label>قیمت<select value={priced} onChange={e=>{Pr(e.target.value);G(1);}}><option value="">همه</option><option value="yes">دارای قیمت</option><option value="no">بدون قیمت</option></select></label></div>
 {editing&&<form onSubmit={e=>{e.preventDefault();prepare();}} className={s.grid}><h3>{editing.row.name} · <bdi>{editing.row.code}</bdi></h3><p>قیمت فعلی {fmt(editing.row.amount)} / {editing.row.unit}</p><label>مبلغ جدید به تومان<input inputMode="numeric" dir="ltr" disabled={editing.clear} value={editing.value} onChange={e=>J({...editing,value:e.target.value})}/></label><label><input type="checkbox" checked={editing.clear} onChange={e=>J({...editing,clear:e.target.checked})}/> حذف قیمت و نمایش استعلام</label><div className={s.line}><button className={shell.primaryButton}>بررسی تغییر</button><button type="button" onClick={()=>J(undefined)}>انصراف</button></div></form>}
 {failed?<p>دریافت فهرست انجام نشد.</p>:!data?<p>در حال دریافت…</p>:<div className={s.wrap}><table><thead><tr>{["نام و کد","واحد","قیمت (تومان)","وضعیت","عملیات"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{data.items.map(row=><tr key={row.id}><td>{row.name} <bdi>{row.code}</bdi></td><td data-label="واحد">{row.unit}</td><td data-label="قیمت">{fmt(row.amount)}</td><td data-label="وضعیت">{row.active?"فعال":"غیرفعال"}</td><td>{write&&<button onClick={()=>{J({row,value:row.amount??"",clear:false});window.scrollTo(0,0);}}>تغییر قیمت</button>}</td></tr>)}</tbody></table>{!data.items.length&&<p>کالایی پیدا نشد.</p>}</div>}
 <div className={s.line}><button disabled={page===1} onClick={()=>G(page-1)}>قبلی</button>صفحه {page.toLocaleString("fa-IR")}<button disabled={!data?.more} onClick={()=>G(page+1)}>بعدی</button></div></section>}
 {canImport&&<ImportPanel mode="price_update" brands={false} onApplied={reload} filters={filters}/>}
 {pending&&<Confirmation title="تأیید تغییر قیمت" busy={busy} cancel={()=>P(undefined)} apply={apply}><p>{pending.row.name} · {pending.row.unit}</p><p>{fmt(pending.row.amount)} ← {fmt(pending.next)} تومان</p><p>تغییر برای جدول‌های قیمت پویا ثبت می‌شود.</p></Confirmation>}
 {error&&<AdminErrorDialog notice={{title:"خطای قیمت",message:error}} onDismiss={()=>E("")}/>}</div>;
}
