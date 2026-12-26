"use client";
import {useEffect,useRef} from "react";
import shell from "@/app/admin/admin.module.css";
import s from "../products/products.module.css";
export const fmt=(p:string|null)=>p===null?"استعلام قیمت":BigInt(p).toLocaleString("fa-IR");
const errors:Record<string,string>={FORBIDDEN:"اجازه این عملیات را ندارید.",UNAUTHENTICATED:"نشست پایان یافته است.",CONFLICT:"اطلاعات تغییر کرده، مبلغ بدون تغییر است یا دسته / واحد دیگر معتبر نیست. فهرست را تازه‌سازی کنید و دوباره بررسی کنید.",VALIDATION_FAILED:"اطلاعات یا ساختار فایل معتبر نیست. از الگوی اکسل استفاده کنید و مبلغ و فیلدها را بررسی کنید.",PAYLOAD_TOO_LARGE:"حجم ورودی بیش از حد مجاز است.",NOT_FOUND:"اطلاعات یافت نشد.",RETRYABLE_CONFLICT:"عملیات هم‌زمان رخ داده است. دوباره بررسی کنید."};
export const errorMessage=(e:unknown)=>e instanceof Error&&Object.hasOwn(errors,e.message)?errors[e.message]:"عملیات تأیید نشد. قبل از تلاش دوباره وضعیت را تازه‌سازی کنید.";
export async function api<T>(url:string,method="GET",body?:unknown,signal?:AbortSignal):Promise<T>{
 const response=await fetch(url,{method,signal,cache:"no-store",...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
 const json=await response.json();if(!response.ok)throw Error(json.error?.code);return json.data;
}
export function Confirmation({title,children,busy,apply,cancel}:{title:string;children:React.ReactNode;busy:boolean;apply:()=>void;cancel:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close();},[]);
 return <dialog ref={ref} dir="rtl" className={s.confirm} aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)cancel();}}>
 <h2>{title}</h2><div>{children}</div><div className={s.line}><button type="button" className={shell.primaryButton} disabled={busy} onClick={apply}>تأیید نهایی</button><button type="button" autoFocus disabled={busy} onClick={cancel}>انصراف</button></div></dialog>;
}
