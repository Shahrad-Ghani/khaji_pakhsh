"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { categoryCreate, brandCreate, categoryUpdate, brandUpdate, slugSchema, suggestSlug, type Kind, type CatalogItem, type MediaOption } from "@/server/catalog/contracts";
import shell from "@/app/admin/admin.module.css";
import css from "./catalog.module.css";
import { catalogFeedback, type Feedback, type Field } from "./feedback";
import { AdminErrorDialog, type AdminErrorNotice } from "../common/admin-error-dialog";
type QueuedNotice = AdminErrorNotice & { key:number; afterDismiss?:()=>void };
type ReportError = (notice:AdminErrorNotice, afterDismiss?:()=>void)=>void;

type Page<T>={items:T[];page:number;hasMore:boolean};
const statusNames:Record<string,string>={draft:"پیش‌نویس",review:"در بازبینی",published:"منتشرشده",unpublished:"منتشرنشده",deleted:"حذف‌شده",redirected:"تغییرمسیر داده‌شده"};
class CatalogRequestError extends Error {
  constructor(readonly feedback:Feedback){super(feedback.message);}
}
async function request<T>(url:string,options?:RequestInit):Promise<T>{
  const kind:Kind=url.includes("/brands")?"brands":"categories";
  let res:Response;try{res=await fetch(url,{cache:"no-store",credentials:"same-origin",...options});}catch{throw new CatalogRequestError(catalogFeedback(kind,"NETWORK",null));}
  let body;try{body=await res.json();}catch{throw new CatalogRequestError(catalogFeedback(kind,"INTERNAL",null));}
  if(!res.ok)throw new CatalogRequestError(catalogFeedback(kind,body?.error?.code,body?.error?.issues));
  return body.data as T;
}
function Pager({page,hasMore,go}:{page:number;hasMore:boolean;go:(page:number)=>void}){return <div className={css.pager}><button className={shell.outlineButton} disabled={page<=1} onClick={()=>go(page-1)} type="button">قبلی</button><span>صفحه {page.toLocaleString("fa-IR")}</span><button className={shell.outlineButton} disabled={!hasMore} onClick={()=>go(page+1)} type="button">بعدی</button></div>;}
function Search({value,commit,placeholder}:{value:string;commit:(q:string)=>void;placeholder:string}){
  const [text,setText]=useState(value);
  return <form className={css.search} onSubmit={e=>{e.preventDefault();commit(text.trim());}}><input aria-label={placeholder} placeholder={placeholder} value={text} maxLength={100} onChange={e=>setText(e.target.value)}/><button type="submit" className={shell.outlineButton}>جست‌وجو</button>{value&&<button type="button" className={shell.outlineButton} onClick={()=>{setText("");commit("");}}>پاک کردن</button>}</form>;
}
function Picker({kind,media,selected,self,choose,close,reportError}:{kind:Kind;media:boolean;selected:string|null;self?:string;choose:(id:string,name:string)=>void;close:()=>void;reportError:ReportError}){
  const [q,setQ]=useState(""),[page,setPage]=useState(1),[data,setData]=useState<Page<CatalogItem|MediaOption>|null>(null),[error,setError]=useState("");
  useEffect(()=>{const c=new AbortController();setError("");setData(null);request<Page<CatalogItem|MediaOption>>(`/api/admin/catalog/${kind}?mode=${media?"media":"items"}&page=${page}&q=${encodeURIComponent(q)}`,{signal:c.signal}).then(d=>{if(!c.signal.aborted)setData(d);}).catch(e=>{if(!c.signal.aborted){const message=e instanceof CatalogRequestError?e.feedback.message:catalogFeedback(kind,"INTERNAL",null).message;setError(message);reportError({title:"دریافت گزینه‌ها انجام نشد",message});}});return()=>c.abort();},[kind,media,q,page,reportError]);
  return <section className={css.picker}><div className={css.pickerHead}><strong>{media?"انتخاب تصویر از رسانه‌های موجود":"انتخاب دسته والد"}</strong><button type="button" className={shell.outlineButton} onClick={close}>بستن</button></div><div className={css.search}><input aria-label="جست‌وجوی گزینه‌ها" value={q} maxLength={100} onChange={e=>{setQ(e.target.value);setPage(1);}} placeholder="نام یا شناسه"/></div>{error&&<p role="alert" className={css.error}>{error}</p>}{!data&&!error&&<p>در حال بارگذاری…</p>}{data&&<><div className={media?css.mediaOptions:css.options}>{data.items.filter(item=>item.id!==self).map(item=><button type="button" key={item.id} className={shell.outlineButton} onClick={()=>choose(item.id,item.name)}>{media&&<img src={"/api/admin/media/"+item.id} alt="" loading="lazy"/>}<span>{item.id===selected?"✓ ":""}{item.name}</span></button>)}{data.items.length===0&&<p>{media?"تصویری ثبت نشده است؛ از کتابخانه رسانه تصویر اضافه کنید.":"دسته‌ای یافت نشد."}</p>}</div><Pager page={page} hasMore={data.hasMore} go={setPage}/></>}</section>;
}
function Editor({kind,item,canMedia,close,complete,reportError}:{kind:Kind;item:CatalogItem|null;canMedia:boolean;close:()=>void;complete:(message:string)=>void;reportError:ReportError}){
  const category=kind==="categories";
  const [name,setName]=useState(item?.name??""),[slug,setSlug]=useState(""),[nameEn,setNameEn]=useState(item?.nameEn??""),[sort,setSort]=useState(String(item?.sortOrder??0)),[parent,setParent]=useState(item?.parentId??null),[parentLabel,setParentLabel]=useState(item?.parentName??""),[media,setMedia]=useState(item?.mediaId??null),[mediaLabel,setMediaLabel]=useState(""),[alt,setAlt]=useState(item?.alt??""),[picker,setPicker]=useState<"parent"|"media"|null>(null),[busy,setBusy]=useState(false),[failure,setFailure]=useState<Feedback|null>(null);
  const form=useRef<HTMLFormElement>(null);
  const slugCheck=slugSchema.safeParse(slug);
  const proposedPath=slugCheck.success?`/${kind}/${slugCheck.data}`:null;
  function fail(feedback:Feedback){
    setFailure(feedback);
    reportError({title:"ذخیره اطلاعات انجام نشد",message:feedback.message,details:Object.values(feedback.fields).filter((value):value is string=>typeof value==="string")},()=>{
      const target=form.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)')??form.current?.querySelector<HTMLElement>('[role="alert"]');
      target?.focus();
    });
  }
  function clear(field:Field){setFailure(previous=>{if(!previous?.fields[field])return previous;const next={...previous.fields};delete next[field];return Object.keys(next).length?{...previous,fields:next}:null;});}
  const problem=(field:Field)=>failure?.fields[field];
  const attrs=(field:Field)=>({"aria-invalid":!!problem(field),"aria-describedby":problem(field)?`catalog-error-${field}`:undefined});
  const fieldError=(field:Field)=>problem(field)?<span className={css.fieldError} id={`catalog-error-${field}`}>{problem(field)}</span>:null;
  async function submit(e:FormEvent){e.preventDefault();if(busy)return;setFailure(null);
    const body={name,sortOrder:sort.trim()===""?Number.NaN:Number(sort),mediaId:media,alt,...(category?{parentId:parent}:{nameEn}),...(item?{id:item.id,version:item.version}:{slug})};
    const schema=item?(category?categoryUpdate:brandUpdate):(category?categoryCreate:brandCreate);
    const checked=schema.safeParse(body);
    if(!checked.success){fail(catalogFeedback(kind,"VALIDATION_FAILED",checked.error.issues.map(i=>({path:i.path.join("."),code:i.code}))));return;}
    setBusy(true);
    try{await request(`/api/admin/catalog/${kind}`,{method:item?"PATCH":"POST",headers:{"content-type":"application/json"},body:JSON.stringify(checked.data)});complete(item?"تغییرات ذخیره شد.":"رکورد و هویت پیش‌نویس صفحه ایجاد شد.");}catch(e){fail(e instanceof CatalogRequestError?e.feedback:catalogFeedback(kind,"INTERNAL",null));}finally{setBusy(false);}}
  return <section className={`${shell.card} ${css.editor}`}><div className={css.pickerHead}><h2>{item?"ویرایش":"افزودن"} {category?"دسته‌بندی":"برند"}</h2><button className={shell.outlineButton} onClick={close} disabled={busy}>انصراف</button></div>
    <form noValidate ref={form} onSubmit={submit} className={css.form}>
      {failure&&<div role="alert" tabIndex={-1} className={css.errorSummary}><strong>عملیات ذخیره ناموفق بود</strong><span>{failure.message}</span></div>}
      <label>{category?"عنوان دسته":"نام فارسی برند"}<input required maxLength={180} value={name} {...attrs("name")} onChange={e=>{setName(e.target.value);clear("name");}}/>{fieldError("name")}</label>
      {!category&&<label>نام انگلیسی (اختیاری)<input dir="ltr" maxLength={180} value={nameEn} {...attrs("nameEn")} onChange={e=>{setNameEn(e.target.value);clear("nameEn");}}/>{fieldError("nameEn")}</label>}
      {item?<label>آدرس ثبت‌شده<input dir="ltr" readOnly value={item.path}/><small>تغییر URL و انتشار از مدیریت صفحات در P9 انجام می‌شود.</small></label>:<div className={css.field}><label htmlFor="catalog-slug">Slug اولیه</label><div className={css.slugInput}><input id="catalog-slug" dir="ltr" required maxLength={120} value={slug} {...attrs("slug")} onChange={e=>{setSlug(e.target.value);clear("slug");}} placeholder="wire-cable"/><button type="button" className={shell.outlineButton} disabled={!suggestSlug(name)} onClick={()=>{setSlug(suggestSlug(name));clear("slug");}}>پیشنهاد از نام</button></div>{fieldError("slug")}<small>نامی کوتاه و مرتبط انتخاب کنید. فقط حروف فارسی یا انگلیسی، اعداد 0 تا 9 و خط تیره تکی.</small>{proposedPath&&<small className={css.pathPreview}>پیش‌نمایش مسیر: <bdi dir="ltr">{proposedPath}</bdi></small>}</div>}
      <label>ترتیب نمایش<input type="number" min="0" max="2147483647" step="1" required dir="ltr" value={sort} {...attrs("sortOrder")} onChange={e=>{setSort(e.target.value);clear("sortOrder");}}/>{fieldError("sortOrder")}</label>
      {category&&<div className={css.field}><strong>دسته والد</strong><div className={css.selection}><span>{parent?(parentLabel||`#${parent}`):"بدون والد"}</span><button type="button" className={shell.outlineButton} {...attrs("parentId")} onClick={()=>setPicker(picker==="parent"?null:"parent")}>انتخاب</button>{parent&&<button type="button" className={shell.outlineButton} onClick={()=>{setParent(null);setParentLabel("");clear("parentId");}}>حذف انتخاب</button>}</div>{fieldError("parentId")}</div>}
      <div className={css.field}><strong>{category?"تصویر کارت دسته":"لوگوی برند"}</strong><div className={css.selection}><span>{media?(mediaLabel||"تصویر انتخاب‌شده"):"بدون تصویر"}</span>{media&&canMedia&&<img className={css.mediaThumb} src={"/api/admin/media/"+media} alt=""/>}{canMedia&&<button type="button" className={shell.outlineButton} {...attrs("mediaId")} onClick={()=>setPicker(picker==="media"?null:"media")}>انتخاب از رسانه‌ها</button>}{media&&<button type="button" className={shell.outlineButton} onClick={()=>{setMedia(null);setAlt("");setMediaLabel("");clear("mediaId");clear("alt");}}>حذف انتخاب</button>}</div>{fieldError("mediaId")}{!canMedia&&<small>برای انتخاب یا ذخیره تصویر به مجوز مشاهده رسانه نیاز دارید.</small>}</div>
      <label>متن جایگزین تصویر (Alt)<input value={alt} disabled={!media} required={!!media} maxLength={350} {...attrs("alt")} onChange={e=>{setAlt(e.target.value);clear("alt");}}/>{fieldError("alt")}</label>
      {picker&&<Picker reportError={reportError} kind={kind} media={picker==="media"} selected={picker==="media"?media:parent} self={picker==="parent"?item?.id:undefined} close={()=>setPicker(null)} choose={(id,label)=>{if(picker==="media"){if(media!==id)setAlt("");setMedia(id);setMediaLabel(label);clear("mediaId");clear("alt");}else{setParent(id);setParentLabel(label);clear("parentId");}setPicker(null);}}/>}
      <p className={css.note}>توضیحات صفحه، Hero محتوایی و SEO در صفحه‌ساز کنترل‌شده قرار می‌گیرند. محتوای عمومی فعلی بدون تغییر است.</p>
      <button className={shell.primaryButton} type="submit" disabled={busy||(!canMedia&&!!media)}>{busy?"در حال ذخیره…":"ذخیره"}</button>
    </form></section>;
}
export function CatalogManager({kind,canWrite,canMedia,canPages=false}:{kind:Kind;canWrite:boolean;canMedia:boolean;canPages?:boolean}){
  const category=kind==="categories",title=category?"دسته‌بندی‌ها":"برندها";
  const [q,setQ]=useState(""),[page,setPage]=useState(1),[data,setData]=useState<Page<CatalogItem>|null>(null),[error,setError]=useState(""),[deleteError,setDeleteError]=useState(""),[message,setMessage]=useState(""),[refresh,setRefresh]=useState(0),[editor,setEditor]=useState<CatalogItem|null|undefined>(undefined),[deleting,setDeleting]=useState<CatalogItem|null>(null),[busy,setBusy]=useState(false);
  const [notices,setNotices]=useState<QueuedNotice[]>([]),nextNotice=useRef(0);
  const reportError=useCallback<ReportError>((notice,afterDismiss)=>{
    const entry={...notice,key:++nextNotice.current,afterDismiss};
    setNotices(previous=>[...previous,entry]);
  },[]);
  const notice=notices[0];
  function dismissNotice(){
    if(!notice)return;
    setNotices(previous=>previous.filter(entry=>entry.key!==notice.key));
    if(notices.length===1&&notice.afterDismiss)notice.afterDismiss();
  }
  useEffect(()=>{const c=new AbortController();setData(null);setError("");request<Page<CatalogItem>>(`/api/admin/catalog/${kind}?q=${encodeURIComponent(q)}&page=${page}`,{signal:c.signal}).then(d=>{if(!c.signal.aborted)setData(d);}).catch(e=>{if(!c.signal.aborted){const message=e instanceof CatalogRequestError?e.feedback.message:catalogFeedback(kind,"INTERNAL",null).message;setError(message);reportError({title:"دریافت فهرست انجام نشد",message});}});return()=>c.abort();},[kind,q,page,refresh,reportError]);
  function complete(msg:string){setEditor(undefined);setDeleting(null);setDeleteError("");setMessage(msg);setRefresh(r=>r+1);}
  async function remove(){if(!deleting||busy)return;setBusy(true);setDeleteError("");setMessage("");try{await request(`/api/admin/catalog/${kind}`,{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({id:deleting.id,version:deleting.version})});complete("پیش‌نویس بدون وابستگی حذف شد.");}catch(e){const message=e instanceof CatalogRequestError?e.feedback.message:catalogFeedback(kind,"INTERNAL",null).message;setDeleteError(message);reportError({title:"حذف رکورد انجام نشد",message});}finally{setBusy(false);}}
  return <>{notice&&<AdminErrorDialog key={notice.key} notice={notice} onDismiss={dismissNotice}/>}<div className={shell.pageHead}><div><h1>{title}</h1><p>مدیریت اطلاعات کاتالوگ؛ انتشار و محتوای صفحه در بخش CMS انجام می‌شود.</p></div>{canWrite&&editor===undefined&&<button className={shell.primaryButton} onClick={()=>{setEditor(null);setDeleting(null);setDeleteError("");setMessage("");}}>+ {category?"دسته‌بندی جدید":"برند جدید"}</button>}</div>
    {message&&<p role="status" className={css.success}>{message}</p>}
    {editor!==undefined&&<Editor reportError={reportError} key={editor?.id??"new"} kind={kind} item={editor} canMedia={canMedia} close={()=>setEditor(undefined)} complete={complete}/>}
    {deleting&&<section className={`${shell.card} ${css.confirm}`}><strong>حذف پیش‌نویس «{deleting.name}»؟</strong><p>این عملیات فقط برای رکوردی است که هرگز منتشر نشده، Revision و وابستگی ندارد. در صورت وجود وابستگی، عملیات رد می‌شود.</p>{deleteError&&<p role="alert" className={css.errorSummary}>{deleteError}</p>}<div className={css.selection}><button className={css.danger} disabled={busy} onClick={remove}>تأیید حذف</button><button className={shell.outlineButton} disabled={busy} onClick={()=>{setDeleting(null);setDeleteError("");}}>انصراف</button></div></section>}
    {error&&<p role="alert" className={css.error}>{error}</p>}
    <section className={shell.card}><div className={css.tools}><Search value={q} commit={next=>{setQ(next);setPage(1);}} placeholder={category?"جست‌وجوی دسته‌بندی":"جست‌وجوی برند"}/><button className={shell.outlineButton} onClick={()=>setRefresh(r=>r+1)}>تازه‌سازی</button></div>
      {!data&&!error&&<p className={shell.empty}>در حال بارگذاری…</p>}{data&&<><div className={css.tableWrap}><table className={css.table}><thead><tr><th>نام</th><th>{category?"والد":"نام انگلیسی"}</th><th>Slug</th><th>ترتیب</th><th>وضعیت صفحه</th>{canWrite&&<th>عملیات</th>}</tr></thead><tbody>{data.items.map(item=><tr key={item.id}><td data-label="نام"><strong>{item.name}</strong>{canMedia&&item.mediaId&&<img className={css.mediaThumb} src={"/api/admin/media/"+item.mediaId} alt=""/>}</td><td data-label={category?"والد":"نام انگلیسی"}>{category?(item.parentName??"—"):(item.nameEn??"—")}</td><td data-label="Slug"><bdi>{item.slug}</bdi></td><td data-label="ترتیب">{item.sortOrder.toLocaleString("fa-IR")}</td><td data-label="وضعیت صفحه"><span className={css.status}>{statusNames[item.status]??item.status}</span>{canPages&&item.hasPage&&<p><a className={shell.outlineButton} href={"/admin/pages?open="+item.contentId}>مدیریت محتوا و انتشار</a></p>}{item.status==="published"&&<a href={item.path} target="_blank" rel="noreferrer">مشاهده در سایت</a>}{!item.hasPage&&<small>صفحه هنوز آماده نشده</small>}</td>{canWrite&&<td data-label="عملیات"><div className={css.actions}><button className={shell.outlineButton} disabled={busy||editor!==undefined||["deleted","redirected"].includes(item.status)} onClick={()=>{setDeleting(null);setDeleteError("");setEditor(item);setMessage("");}}>ویرایش</button>{item.canDeleteDraft&&<button className={css.delete} disabled={busy||editor!==undefined} onClick={()=>{setDeleting(item);setMessage("");setDeleteError("");}}>حذف</button>}</div></td>}</tr>)}</tbody></table></div>{data.items.length===0&&<p className={shell.empty}>{q?"نتیجه‌ای یافت نشد.":"هنوز رکوردی ثبت نشده است."}</p>}<Pager page={page} hasMore={data.hasMore} go={setPage}/></>}
    </section></>;
}
