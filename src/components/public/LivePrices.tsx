"use client";
import {useEffect,useState,useRef} from "react";
import {Icon} from "@/components/Icon";
import {phoneHref,type CatalogLink,type PriceResult,type PriceRow} from "@/server/public/contracts";
const number=(n:string|number)=>new Intl.NumberFormat("fa-IR").format(typeof n==="string"?BigInt(n):n);
export function LivePrices({path,block,initial,categories,brands,phone,initialQuery=""}:{path:string;block:string;initial:PriceResult;categories:CatalogLink[];brands:CatalogLink[];phone:string;initialQuery?:string}){
 const [search,setSearch]=useState(initialQuery),[category,setCategory]=useState(""),[brand,setBrand]=useState(""),[page,setPage]=useState(1),[result,setResult]=useState(initial),[loading,setLoading]=useState(false),[error,setError]=useState(""),[feedback,setFeedback]=useState(""),[selected,setSelected]=useState<PriceRow[]>([]);
 const first=useRef(true);
 const storage="khaji-public-inquiry:"+path+":"+block;
 const url=(opts:Record<string,string>)=>"/api/public/prices?"+new URLSearchParams({path,block,...opts});
 useEffect(()=>{
  let alive=true;
  try{const saved:unknown=JSON.parse(localStorage.getItem(storage)||"[]");if(Array.isArray(saved)){const codes=saved.filter(x=>typeof x==="string"&&/^KHJ-[1-9]\d{0,15}$/.test(x)).slice(0,100);if(codes.length)fetch(url({codes:codes.join(",")}),{cache:"no-store"}).then(r=>r.ok?r.json():null).then(v=>{if(alive&&v)setSelected(v.rows)}).catch(()=>{});}}catch{}
  return()=>{alive=false};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[storage]);
 useEffect(()=>{
  if(first.current){first.current=false;return;}
  const ac=new AbortController();setLoading(true);setError("");
  const timer=setTimeout(async()=>{try{const r=await fetch(url({q:search,category,brand,page:String(page)}),{signal:ac.signal,cache:"no-store"});if(!r.ok)throw Error();setResult(await r.json());}catch{if(!ac.signal.aborted){setResult({rows:[],total:0,page,more:false});setError("دریافت لیست قیمت ممکن نشد. دوباره تلاش کنید.");}}finally{if(!ac.signal.aborted)setLoading(false)}},220);
  return()=>{clearTimeout(timer);ac.abort()};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[search,category,brand,page]);
 function save(rows:PriceRow[]){setSelected(rows);try{localStorage.setItem(storage,JSON.stringify(rows.map(r=>r.code)))}catch{}}
 function toggle(row:PriceRow){setFeedback("");if(selected.some(r=>r.id===row.id))save(selected.filter(r=>r.id!==row.id));else if(selected.length<100)save([...selected,row]);else setFeedback("حداکثر ۱۰۰ کالا در فهرست استعلام قابل انتخاب است.");}
 async function send(share:boolean){
  if(!selected.length){setFeedback("ابتدا کالاهای موردنظر را انتخاب کنید.");return;}
  try{
   const r=await fetch(url({codes:selected.map(x=>x.code).join(",")}),{cache:"no-store"});if(!r.ok)throw Error();const v:PriceResult=await r.json();save(v.rows);
   if(!v.rows.length){setFeedback("کالاهای انتخاب‌شده دیگر در این لیست موجود نیستند.");return;}
   const text=["درخواست استعلام خرید عمده — خاجی پخش",...v.rows.map((r,i)=>`${i+1}. ${r.code} | ${r.product} | ${r.brand} | ${r.unit}`),"لطفاً قیمت روز و شرایط تأمین را اعلام فرمایید."].join("\n");
   if(share&&navigator.share)await navigator.share({title:"فهرست استعلام خرید عمده",text});else await navigator.clipboard.writeText(text);
   setFeedback("فهرست استعلام آماده ارسال است.");
  }catch(e){if(!(e instanceof Error&&e.name==="AbortError"))setFeedback("ارسال فهرست انجام نشد. دوباره تلاش کنید یا با فروش تماس بگیرید.");}
 }
 return <div className="price-panel" data-price-block={block}>
 <div className="price-panel-top price-panel-filters"><div className="price-filter-controls">
 <label className="price-search-field"><Icon name="search" size={18}/><input type="search" maxLength={100} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder="جست‌وجوی نام یا کد کالا، برند..." aria-label="جست‌وجوی کالا، برند یا گروه"/></label>
 <label className="price-select-field"><span>دسته‌بندی</span><select value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}} aria-label="فیلتر دسته‌بندی"><option value="">همه محصولات</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label className="price-select-field"><span>برند</span><select value={brand} onChange={e=>{setBrand(e.target.value);setPage(1)}} aria-label="فیلتر برند"><option value="">همه برندها</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></div><span className="table-counter">{loading?"در حال دریافت…":number(result.total)+" کالا"}</span></div>
 <div className="inquiry-intro"><span className="inquiry-intro-icon"><Icon name="file" size={21}/></span><div><strong>فهرست استعلام خرید عمده</strong><p>کالاهای موردنظر را انتخاب کنید و فهرست را برای واحد فروش ارسال کنید.</p></div></div>
 {error&&<p role="alert" className="price-empty-state">{error}</p>}
 <div className="table-scroll" tabIndex={0} aria-label="جدول قیمت"><table className="price-table"><caption className="sr-only">قیمت جاری محصولات فعال به تومان</caption><thead><tr>{["انتخاب","کد کالا","گروه کالا","نام محصول","برند","واحد","قیمت (تومان)"].map(t=><th key={t} scope="col">{t}</th>)}</tr></thead><tbody>
 {result.rows.map(row=>{const checked=selected.some(r=>r.id===row.id);return <tr key={row.id} className={checked?"is-inquiry-selected":""}><td><button className={"inquiry-select-button "+(checked?"is-selected":"")} aria-pressed={checked} aria-label={(checked?"حذف ":"افزودن ")+row.product} onClick={()=>toggle(row)}><Icon name={checked?"check":"plus"} size={16}/></button></td><td dir="ltr">{row.code}</td><td><span className="group-pill">{row.group}</span></td><td className="table-product">{row.product}</td><td>{row.brand}</td><td>{row.unit}</td><td>{row.price!==null?<span className="table-price">{number(row.price)}</span>:<span className="inquiry-price">استعلام قیمت</span>}</td></tr>})}
 {!result.rows.length&&<tr><td colSpan={7} className="price-empty-state">کالایی با این مشخصات پیدا نشد.</td></tr>}</tbody></table></div>
 {(page>1||result.more)&&<div className="public-price-pages"><button className="button button-outline" disabled={page===1||loading} onClick={()=>setPage(v=>v-1)}>قبلی</button><span>صفحه {number(page)}</span><button className="button button-outline" disabled={!result.more||loading} onClick={()=>setPage(v=>v+1)}>بعدی</button></div>}
 <div className="inquiry-builder"><div className="inquiry-builder-heading"><div><span className="eyebrow">فهرست شما</span><h3>{number(selected.length)} کالا برای استعلام انتخاب شده</h3></div>{!!selected.length&&<button className="inquiry-clear" onClick={()=>save([])}>حذف همه</button>}</div>{selected.length?<ul className="inquiry-selected-list">{selected.map(r=><li key={r.id}><span><strong>{r.product}</strong><small>{r.code} · {r.brand}</small></span><button aria-label={"حذف "+r.product} onClick={()=>toggle(r)}><Icon name="close" size={16}/></button></li>)}</ul>:<p className="inquiry-empty">هنوز کالایی انتخاب نشده است.</p>}
 <div className="inquiry-actions"><button className="button button-gold" onClick={()=>send(true)}><Icon name="external" size={17}/> اشتراک‌گذاری فهرست</button><button className="button button-outline" onClick={()=>send(false)}><Icon name="file" size={17}/> کپی متن استعلام</button><a className="button button-outline" href={phoneHref(phone)}><Icon name="phone" size={17}/> تماس با واحد فروش</a></div>{feedback&&<p role="status" className="inquiry-feedback">{feedback}</p>}<p className="inquiry-disclaimer"><Icon name="shield" size={16}/> قیمت و شرایط نهایی خرید عمده در تماس با فروش تأیید می‌شوند.</p></div>
 </div>;
}
