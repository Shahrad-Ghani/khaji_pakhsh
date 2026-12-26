"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {AdminErrorDialog} from "../common/admin-error-dialog";
import shell from "@/app/admin/admin.module.css";
import s from "./cms.module.css";
export {shell,s};
const messages:Record<string,string>={FORBIDDEN:"دسترسی لازم را ندارید.",UNAUTHENTICATED:"نشست پایان یافته؛ دوباره وارد شوید.",VALIDATION_FAILED:"اطلاعات واردشده معتبر نیست.",CONFLICT:"اطلاعات تغییر کرده یا وابستگی / آدرس تکراری وجود دارد. دوباره بررسی کنید.",NOT_FOUND:"اطلاعات پیدا نشد.",PAYLOAD_TOO_LARGE:"حجم فایل یا محتوا بیش از حد مجاز است.",RETRYABLE_CONFLICT:"عملیات هم‌زمان رخ داده است؛ دوباره تلاش کنید.",INTERNAL:"عملیات تأیید نشد."};
export const issues:Record<string,string>={stale_version:"نسخه شما قدیمی است. پس از حفظ تغییرات خود فهرست را تازه‌سازی کنید.",single_template:"این قالب از قبل وجود دارد.",fixed_template:"ترتیب و نوع سکشن‌های این قالب ثابت است.",fixed_count:"تعداد آیتم‌های این سکشن باید ثابت باشد.",home_cards_required:"برای انتشار، دسته و شش برند هر هشت کارت را انتخاب کنید.",duplicate_cards:"دسته یا برند تکراری انتخاب شده است.",duplicate_related:"دسته مرتبط تکراری است.",image_required:"تصویر یک بلوک انتخاب نشده است.",orphan_media:"تصویر به جایگاه نامعتبر متصل است.",filter_mismatch:"برای هر جدول قیمت دقیقاً یک فیلتر لازم است.",category_scope:"جدول این صفحه باید محدود به دسته خودش باشد.",brand_scope:"جدول این صفحه باید محدود به برند خودش باشد.",slug_taken:"این آدرس از قبل استفاده یا برای ریدایرکت رزرو شده است.",catalog_slug_locked:"آدرس دسته و برند در این بخش قابل تغییر نیست.",parent_unpublished:"ابتدا صفحه والد را منتشر کنید.",parent_cycle:"والد انتخابی چرخه ایجاد می‌کند.",parent_path_changed:"آدرس والد تغییر کرده است؛ پیش‌نویس را دوباره ذخیره کنید.",published_children:"این صفحه فرزند منتشرشده دارد؛ ابتدا وابستگی آن‌ها را تعیین تکلیف کنید.",page_dependencies:"این صفحه در منو، صفحات دیگر یا ریدایرکت استفاده شده است.",reference_missing:"رسانه، دسته یا برند انتخاب‌شده حذف شده یا هنوز منتشر نشده است.",legacy_revision:"این نسخه با قرارداد پیشین ذخیره شده و نیاز به انتقال کنترل‌شده دارد.",empty_page:"حداقل یک بلوک محتوا اضافه کنید.",image_invalid:"فایل معتبر PNG، JPG یا WebP انتخاب کنید؛ حداکثر ۵ مگابایت."};
export class ApiError extends Error{constructor(public code:string,public details:{path:string;code:string}[]){super(messages[code]??messages.INTERNAL);}}
export async function api<T>(url:string,method="GET",data?:unknown,signal?:AbortSignal):Promise<T>{
 const res=await fetch(url,{method,signal,cache:"no-store",...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})});
 const j=await res.json();if(!res.ok)throw new ApiError(j.error?.code??"INTERNAL",j.error?.issues??[]);return j.data;
}
export function ErrorDialog({error,close}:{error:unknown;close:()=>void}){
 if(!error)return null;
 const e=error instanceof ApiError?error:null;
 return <AdminErrorDialog notice={{title:"عملیات انجام نشد",message:typeof error==="string"?error:e?.message??messages.INTERNAL,details:e?.details.map(x=>issues[x.code]??(x.path?x.path+" — اطلاعات نامعتبر":"اطلاعات نامعتبر"))}} onDismiss={close}/>;
}
export function Confirm({title,children,busy,apply,close}:{title:string;children:ReactNode;busy:boolean;apply:()=>void;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close();},[]);
 return <dialog ref={ref} dir="rtl" aria-label={title} className={s.dialog} onCancel={e=>{e.preventDefault();if(!busy)close();}}><h2>{title}</h2><div>{children}</div><div className={s.line}><button type="button" className={shell.primaryButton} disabled={busy} onClick={apply}>تأیید نهایی</button><button type="button" disabled={busy} onClick={close}>انصراف</button></div></dialog>;
}
export type Option={id:string;name:string};
export function Picker({kind,label,value,onChange,disabled=false,site=false,initialLabel}:{kind:"category"|"brand"|"page"|"target"|"image";label:string;value:string|null;onChange:(v:string|null)=>void;disabled?:boolean;site?:boolean;initialLabel?:string}){
 const [open,O]=useState(false),[q,Q]=useState(""),[data,D]=useState<Option[]>(),[chosen,C]=useState<Option|null>(),[error,E]=useState(false);
 useEffect(()=>{if(!open)return;const c=new AbortController();D(undefined);E(false);const timer=setTimeout(()=>api<{items:Option[]}>("/api/admin/"+(site?"site":"cms")+"?lookup="+kind+"&q="+encodeURIComponent(q),"GET",undefined,c.signal).then(x=>{if(!c.signal.aborted)D(x.items);}).catch(()=>{if(!c.signal.aborted)E(true);}),100);return()=>{c.abort();clearTimeout(timer);};},[open,q,kind,site]);
 const selected=chosen?.id===value?chosen?.name:initialLabel??(value?"#"+value:"انتخاب نشده");
 return <div className={s.picker}><span>{label}</span><div className={s.line}><button type="button" aria-label={label+"، انتخاب"} disabled={disabled} onClick={()=>O(!open)}>{selected}</button>{value&&!disabled&&<button type="button" aria-label={label+"، پاک کردن"} onClick={()=>{onChange(null);C(null);O(false);}}>×</button>}</div>{kind==="image"&&value&&<img className={s.thumb} src={"/api/admin/media/"+value} alt="" onError={e=>{e.currentTarget.style.display="none"}} key={value}/>}
 {open&&!disabled&&<div className={s.options}><input aria-label={"جست‌وجوی "+label} value={q} onChange={e=>Q(e.target.value)} placeholder="نام یا شناسه"/>{error?<p>دسترسی یا دریافت فهرست ممکن نیست.</p>:data?data.length?data.map(x=><button type="button" key={x.id} onClick={()=>{C(x);onChange(x.id);O(false);}}>{x.name} · #{x.id}</button>):<p>نتیجه‌ای یافت نشد.</p>:<p>در حال دریافت…</p>}</div>}</div>;
}
export function Text({label,value,onChange,multi=false,disabled=false,max=180,dir}:{label:string;value:string;onChange:(v:string)=>void;multi?:boolean;disabled?:boolean;max?:number;dir?:"ltr"|"rtl"}){
 return <label className={s.field}>{label}{multi?<textarea rows={3} value={value} maxLength={max} disabled={disabled} dir={dir} onChange={e=>onChange(e.target.value)}/>:<input value={value} maxLength={max} disabled={disabled} dir={dir} onChange={e=>onChange(e.target.value)}/>}</label>;
}
export function Check({label,value,onChange,disabled=false}:{label:string;value:boolean;onChange:(v:boolean)=>void;disabled?:boolean}){
 return <label className={s.check}><input type="checkbox" checked={value} disabled={disabled} onChange={e=>onChange(e.target.checked)}/>{label}</label>;
}
export async function encodeFile(file:File,max=5*1024*1024){if(!file.size||file.size>max)throw new Error("حجم فایل نامعتبر");const arr=new Uint8Array(await file.arrayBuffer());let out="";for(let i=0;i<arr.length;i+=8192)out+=String.fromCharCode(...arr.subarray(i,i+8192));return btoa(out);}
