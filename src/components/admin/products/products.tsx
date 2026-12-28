"use client";
import {downloadFile} from "../common/download";
import {useEffect,useRef,useState} from "react";
import {create,edit,money,type Row} from "@/server/products/contracts";
import {AdminErrorDialog} from "../common/admin-error-dialog";
import shell from "@/app/admin/admin.module.css";
import s from "./products.module.css";
type Access={write:boolean;initial:boolean;replace:boolean;categories:boolean;brands:boolean};
type Option={id:string;name:string};
type Result={items:Row[];more:boolean;prices:boolean};
const api="/api/admin/products";
const reasons:Record<string,string>={
 stale:"اطلاعات کالا تغییر کرده است. تغییرات خود را یادداشت کنید و پس از تازه‌سازی دوباره ویرایش کنید.",
 similar:"کالایی با همین نام وجود دارد. اگر این کالا متفاوت است، گزینه ثبت کالای جداگانه را انتخاب کنید.",
 missingCategory:"دسته انتخابی موجود نیست. دسته دیگری انتخاب کنید.",missingBrand:"برند موجود نیست. برند دیگری انتخاب کنید.",
 unitPrice:"برای تغییر واحد کالای قیمت‌دار باید قیمت واحد جدید را هم ثبت کنید.",unchanged:"وضعیت کالاهای انتخابی از قبل همین است.",
 FORBIDDEN:"اجازه انجام این عملیات را ندارید.",UNAUTHENTICATED:"نشست پایان یافته است. دوباره وارد پنل شوید.",
 NOT_FOUND:"کالا یافت نشد. فهرست را تازه‌سازی کنید.",VALIDATION_FAILED:"اطلاعات واردشده را بررسی کنید.",
 INTERNAL:"عملیات تأیید نشد. پیش از تلاش مجدد فهرست را تازه‌سازی کنید."
};
class Failure extends Error{constructor(readonly reason:string){super(Object.hasOwn(reasons,reason)?reasons[reason]:reasons.INTERNAL);}}
async function request<T>(url:string,method="GET",body?:unknown,signal?:AbortSignal):Promise<T>{
 const res=await fetch(url,{method,signal,cache:"no-store",...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const json=await res.json();
 if(!res.ok)throw new Failure(json.error?.issues?.[0]?.code??json.error?.code);
 return json.data;
}
export function Lookup({kind,label,value,choose,fail}:{kind:"categories"|"brands";label:string;value:Option|null;choose:(x:Option|null)=>void;fail:(m:string)=>void}){
 const [open,setOpen]=useState(false),[q,setQ]=useState(""),[page,setPage]=useState(1),[data,setData]=useState<{items:Option[];hasMore:boolean}>();
 useEffect(()=>{if(!open)return;const c=new AbortController();setData(undefined);
 const t=setTimeout(()=>request<{items:Option[];hasMore:boolean}>("/api/admin/catalog/"+kind+"?q="+encodeURIComponent(q)+"&page="+page,"GET",undefined,c.signal).then(d=>{if(!c.signal.aborted)setData(d);}).catch(e=>{if(!c.signal.aborted){setOpen(false);fail(e instanceof Failure?e.message:reasons.INTERNAL);}}),180);
 return()=>{clearTimeout(t);c.abort();};},[open,q,page,kind,fail]);
 return <div className={s.lookup}><span>{label}</span><div className={s.line}><button type="button" aria-expanded={open} aria-label={label+"، "+(value?.name??"انتخاب")} onClick={()=>{setOpen(!open);setPage(1);setQ("");}}>{value?.name??"انتخاب"} ▾</button>{value&&<button type="button" onClick={()=>{choose(null);setOpen(false);}}>پاک کردن</button>}</div>
 {open&&<div className={s.options}><input autoFocus aria-label={"جست‌وجوی "+label} maxLength={100} value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/>
 {!data?"در حال دریافت…":<>{!data.items.length&&"گزینه‌ای یافت نشد"}{data.items.map(o=><button type="button" key={o.id} onClick={()=>{choose({id:o.id,name:o.name});setOpen(false);}}>{o.name} · {o.id}</button>)}<div className={s.line}><button type="button" disabled={page===1} onClick={()=>setPage(page-1)}>قبلی</button><button type="button" disabled={!data.hasMore} onClick={()=>setPage(page+1)}>بعدی</button></div></>}</div>}</div>;
}
const format=(v:string)=>BigInt(v).toLocaleString("fa-IR");
function Form({row,a,close,done}:{row:Row|null;a:Access;close:()=>void;done:(m:string)=>void}){
 const [name,N]=useState(row?.name??""),[unit,U]=useState(row?.unit??"عدد"),[amount,A]=useState(""),[cat,C]=useState<Option|null>(row?{id:row.category,name:row.categoryName}:null),[brand,B]=useState<Option|null>(row?.brand?{id:row.brand,name:row.brandName!}:null);
 const [extra,X]=useState<Option[]>((row?.extra??[]).map((id,i)=>({id,name:row?.extraNames[i]??"دسته "+id}))),[busy,lock]=useState(false),[error,E]=useState(""),[field,F]=useState(""),[similar,S]=useState(false),[confirm,K]=useState(false);
 const lastError=useRef("");const form=useRef<HTMLFormElement>(null);
 const change=!!row?.priced&&unit.trim()!==row.unit;
 const price=money.safeParse(amount);
 function invalid(key:string,msg:string){F(key);E(msg);}
 async function save(){
 if(busy)return;
 const fields={name,unit,category:cat?.id??"",brand:brand?.id??null,extra:extra.map(x=>x.id)};
 const input=row?{...fields,id:row.id,version:row.version,...(change?{replacement:amount}:{})}:{...fields,confirmSimilar:confirm,...(amount.trim()?{initial:amount}:{})};
 const validation=(row?edit:create).safeParse(input);
 if(!validation.success){
 const key=String(validation.error.issues[0].path[0]);
 return invalid(key,({name:"نام معتبر کالا را تا ۲۴۰ نویسه وارد کنید.",unit:"واحد فروش را تا ۴۰ نویسه وارد کنید.",category:"دسته اصلی را انتخاب کنید.",extra:"دسته‌های فرعی باید متمایز از دسته اصلی و حداکثر ۳۰ مورد باشند."} as Record<string,string>)[key]??"مبلغ صحیح و مثبت را به تومان وارد کنید. برای استعلام، قیمت اولیه را خالی بگذارید.");
 }
 lock(true);F("");
 try{const r=await request<{code:string}>(api,row?"PATCH":"POST",validation.data);done(row?"تغییرات "+r.code+" ذخیره شد.":"کالا با کد "+r.code+" غیرفعال ثبت شد.");}
 catch(e){const code=e instanceof Failure?e.reason:"INTERNAL";if(code==="similar")S(true);invalid(code==="similar"?"name":code==="missingCategory"?"category":code==="missingBrand"?"brand":"",e instanceof Failure?e.message:reasons.INTERNAL);}
 finally{lock(false);}
 }
 return <form className={shell.card} noValidate ref={form} onSubmit={e=>{e.preventDefault();void save();}}>
 <h2>{row?"ویرایش "+row.code:"افزودن محصول"}</h2>
 <fieldset disabled={busy} className={s.grid}>
 <label>نام کالا<input name="name" aria-invalid={field==="name"} maxLength={240} value={name} onChange={e=>{N(e.target.value);S(false);K(false);F("");}}/></label>
 <label>واحد فروش<input name="unit" list="units" aria-invalid={field==="unit"} disabled={row?.priced&&!a.replace} value={unit} maxLength={40} onChange={e=>{U(e.target.value);A("");F("");}}/><datalist id="units">{["عدد","متر","حلقه","بسته","کارتن"].map(v=><option key={v}>{v}</option>)}</datalist></label>
 <div data-field="category"><Lookup fail={E} kind="categories" label="دسته اصلی" value={cat} choose={o=>{C(o);F("");}}/></div>
 {a.brands&&<div data-field="brand"><Lookup fail={E} kind="brands" label="برند اختیاری" value={brand} choose={B}/></div>}
 <div data-field="extra"><Lookup fail={E} kind="categories" label="افزودن دسته فرعی" value={null} choose={o=>{if(o&&!extra.some(x=>x.id===o.id))X([...extra,o]);}}/><div className={s.line}>{extra.map(o=><button key={o.id} type="button" onClick={()=>X(extra.filter(x=>x.id!==o.id))}>{o.name} ×</button>)}</div></div>
 {((!row&&a.initial)||change)&&<label>{change?"قیمت جایگزین (الزامی)":"قیمت اولیه (اختیاری)"} به تومان<input name={change?"replacement":"initial"} aria-invalid={field==="initial"||field==="replacement"} dir="ltr" inputMode="numeric" value={amount} onChange={e=>{A(e.target.value);F("");}}/>{price.success&&<small>{format(price.data)} تومان برای هر {unit}</small>}</label>}
 {similar&&<label><input type="checkbox" checked={confirm} onChange={e=>K(e.target.checked)}/> ثبت کالای جداگانه با همین نام</label>}
 </fieldset>
 {row?.priced&&!a.replace&&<p>تغییر واحد این کالا به مجوز تغییر قیمت نیاز دارد.</p>}
 {field&&<p className={s.err} tabIndex={-1}>{error||lastError.current}</p>}
 <div className={s.line}><button className={shell.primaryButton} disabled={busy}>ذخیره</button><button type="button" disabled={busy} onClick={close}>انصراف</button></div>
 {error&&<AdminErrorDialog notice={{title:"ذخیره اطلاعات انجام نشد",message:error}} onDismiss={()=>{lastError.current=error;E("");if(field)form.current?.querySelector<HTMLElement>('[name="'+field+'"],[data-field="'+field+'"] button')?.focus();}}/>}
 </form>;
}
export function Products(a:Access & {children?:React.ReactNode;initialActive?:string;initialPriced?:string}){
 const [data,D]=useState<Result>(),[q,Q]=useState(""),[term,T]=useState(""),[cat,C]=useState<Option|null>(null),[brand,B]=useState<Option|null>(null),[active,H]=useState(a.initialActive==="yes"?"yes":""),[priced,P]=useState(a.initialPriced==="no"?"no":""),[page,G]=useState(1),[tick,R]=useState(0);
 const [editing,J]=useState<Row|null|undefined>(),[selected,L]=useState<Row[]>([]),[pending,Y]=useState<{items:Row[];active:boolean}>(),[busy,W]=useState(false),[error,E]=useState(""),[msg,M]=useState(""),[failed,Z]=useState(false);
 useEffect(()=>{const c=new AbortController();D(undefined);L([]);Z(false);
 const params=new URLSearchParams({q:term,page:String(page)});if(active)params.set("active",active);if(priced)params.set("priced",priced);if(cat)params.set("category",cat.id);if(brand)params.set("brand",brand.id);
 request<Result>(api+"?"+params,"GET",undefined,c.signal).then(d=>{if(!c.signal.aborted)D(d);}).catch(e=>{if(!c.signal.aborted){Z(true);E(e instanceof Failure?e.message:reasons.INTERNAL);}});return()=>c.abort();},[page,term,active,priced,cat,brand,tick]);
 useEffect(()=>{const refresh=()=>{G(1);R(x=>x+1);};window.addEventListener("khaji-products-imported",refresh);return()=>window.removeEventListener("khaji-products-imported",refresh);},[]);
 function done(m:string){J(undefined);M(m);R(x=>x+1);}
 async function apply(){if(!pending||busy)return;W(true);try{const result=await request<{count:number}>(api,"PUT",{active:pending.active,items:pending.items.map(({id,version})=>({id,version}))});done("وضعیت "+result.count.toLocaleString("fa-IR")+" کالا تغییر کرد.");}catch(e){E(e instanceof Failure?e.message:reasons.INTERNAL);}finally{W(false);Y(undefined);}}
 const canEdit=a.write&&a.categories;
 async function exportData(format:"csv"|"xlsx"){const params=new URLSearchParams({q:term,format});if(active)params.set("active",active);if(priced)params.set("priced",priced);if(cat)params.set("category",cat.id);if(brand)params.set("brand",brand.id);W(true);try{await downloadFile(api+"/export?"+params,"khaji-products."+format);M("فایل فهرست محصولات دریافت شد.");}catch(e){E(e instanceof Error&&e.message==="VALIDATION_FAILED"?"تعداد محصولات بیش از ۱۰٬۰۰۰ است؛ فیلتر محدودتری انتخاب کنید.":"دریافت فایل انجام نشد.");}finally{W(false);}}

 return <div className={s.root}><div className={shell.pageHead}><h1>محصولات</h1>{canEdit&&editing===undefined&&<button className={shell.primaryButton} onClick={()=>{M("");J(null);}}>+ محصول جدید</button>}</div>
 {msg&&<p role="status" className={s.ok}>{msg}</p>}
 {editing===undefined&&a.children}
 {editing!==undefined?<Form row={editing} a={a} close={()=>J(undefined)} done={done}/>:<section className={shell.card}>
 <form className={s.line} onSubmit={e=>{e.preventDefault();T(q.trim());G(1);}}><input aria-label="جست‌وجوی محصولات" placeholder="نام یا کد کالا" maxLength={100} value={q} onChange={e=>Q(e.target.value)}/><button>جست‌وجو</button><button type="button" onClick={()=>R(tick+1)}>تازه‌سازی</button></form>
 <div className={s.grid}>
 {a.categories&&<Lookup kind="categories" fail={E} label="دسته" value={cat} choose={o=>{C(o);G(1);}}/>}
 {a.brands&&<Lookup kind="brands" fail={E} label="برند" value={brand} choose={o=>{B(o);G(1);}}/>}
 <label>وضعیت<select value={active} onChange={e=>{H(e.target.value);G(1);}}><option value="">همه</option><option value="yes">فعال</option><option value="no">غیرفعال</option></select></label>
 {(data?.prices||priced)&&<label>قیمت<select value={priced} onChange={e=>{P(e.target.value);G(1);}}><option value="">همه</option><option value="yes">دارای قیمت</option><option value="no">بدون قیمت</option></select></label>}</div>
 <div className={s.line}><button disabled={busy} onClick={()=>exportData("csv")}>خروجی CSV محصولات و کدها</button><button disabled={busy} onClick={()=>exportData("xlsx")}>خروجی Excel</button>{a.write&&data?.items.length?<button onClick={()=>L(selected.length===data.items.length?[]:data.items)}>{selected.length===data.items.length?"لغو انتخاب همه":"انتخاب همه این صفحه"}</button>:null}</div>
 {selected.length>0&&<div className={s.line}>{selected.length.toLocaleString("fa-IR")} کالا<button onClick={()=>Y({items:selected,active:true})}>فعال‌سازی</button><button onClick={()=>Y({items:selected,active:false})}>غیرفعال‌سازی</button></div>}
 {pending&&<Confirm items={pending.items} active={pending.active} cancel={()=>Y(undefined)} apply={apply} busy={busy}/>}
 {failed?<p>دریافت فهرست انجام نشد. دوباره تازه‌سازی کنید.</p>:!data?<p>در حال دریافت…</p>:!data.items.length?<p>کالایی پیدا نشد.</p>:<div className={s.wrap}><table><thead><tr>{["کالا","دسته اصلی","برند","واحد","قیمت (تومان)","وضعیت","عملیات"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
 {data.items.map(r=><tr key={r.id}><td>{a.write&&<input type="checkbox" aria-label={"انتخاب "+r.code} checked={selected.some(x=>x.id===r.id)} onChange={e=>L(e.target.checked?[...selected,r]:selected.filter(x=>x.id!==r.id))}/>} <strong>{r.name}</strong><br/><bdi>{r.code}</bdi> <button type="button" onClick={()=>navigator.clipboard.writeText(r.code).then(()=>M("کد کالا کپی شد.")).catch(()=>E("کپی کد انجام نشد."))}>کپی کد</button></td><td data-label="دسته">{r.categoryName}</td><td data-label="برند">{r.brandName??"—"}</td><td data-label="واحد">{r.unit}</td><td data-label="تومان">{data.prices?r.amount?format(r.amount):"استعلام قیمت":"محدود"}</td><td data-label="وضعیت"><span className={r.active?s.on:s.off}>{r.active?"فعال":"غیرفعال"}</span></td><td>{canEdit&&<button onClick={()=>{M("");J(r);window.scrollTo(0,0);}}>ویرایش</button>} {a.write&&<button onClick={()=>{Y({items:[r],active:!r.active});window.scrollTo(0,0);}}>{r.active?"غیرفعال کردن":"فعال کردن"}</button>}</td></tr>)}</tbody></table></div>}
 <div className={s.line}><button disabled={page===1} onClick={()=>G(page-1)}>قبلی</button>صفحه {page.toLocaleString("fa-IR")}<button disabled={!data?.more} onClick={()=>G(page+1)}>بعدی</button></div></section>}
 {error&&<AdminErrorDialog notice={{title:"عملیات انجام نشد",message:error}} onDismiss={()=>E("")}/>}</div>;
}

function Confirm({items,active,cancel,apply,busy}:{items:Row[];active:boolean;cancel:()=>void;apply:()=>void;busy:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close();},[]);
 return <dialog ref={ref} dir="rtl" className={s.confirm} aria-label="تغییر وضعیت محصولات" onCancel={e=>{e.preventDefault();if(!busy)cancel();}}>
 <h2>{active?"فعال‌سازی":"غیرفعال‌سازی"} {items.length.toLocaleString("fa-IR")} کالا</h2>
 <ul>{items.map(r=><li key={r.id}>{r.name} · <bdi>{r.code}</bdi></li>)}</ul>
 <div className={s.line}><button type="button" disabled={busy} className={shell.primaryButton} onClick={apply}>تأیید تغییر</button><button type="button" autoFocus disabled={busy} onClick={cancel}>انصراف</button></div></dialog>;
}
