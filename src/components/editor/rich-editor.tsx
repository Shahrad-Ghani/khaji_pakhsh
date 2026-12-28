"use client";
import {useEffect,useRef,useState} from "react";
import {doc,run} from "@/server/cms/contracts";
import type {Document} from "./rich-content";
import {fontFamilies,fontSizes,colors,type Format} from "./format";
import s from "./rich-editor.module.css";
type Run=Document[number]["runs"][number];
const blank=(text=""):Run=>({text,bold:false,italic:false,underline:false,link:""});
const fontMap:Record<string,Format["font"]>={"arial":"sans","arial, sans-serif":"sans","georgia":"serif","georgia, serif":"serif","monospace":"mono","inherit":"site"};
const sizeMap:Record<string,Format["size"]>={"1":"small","2":"small","3":"normal","4":"large","5":"xlarge","6":"display","7":"display","13px":"small","16px":"normal","20px":"large","24px":"xlarge","32px":"display","small":"small","medium":"normal","large":"large","x-large":"xlarge","xx-large":"display"};
const norm=(v:string)=>v.toLowerCase().replace(/["']/g,"").trim();
const colorMap=Object.fromEntries(Object.entries(colors).map(([k,v])=>[v,k])) as Record<string,Format["color"]>;
function rgbHex(v:string){const m=v.match(/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/);return m?"#"+m.slice(1).map(x=>Number(x).toString(16).padStart(2,"0")).join(""):norm(v);}
function fill(root:HTMLElement,value:Document){
 root.replaceChildren();let list:HTMLElement|null=null;
 for(const n of value){const isList=n.kind==="ul"||n.kind==="ol";const el=document.createElement(isList?"li":n.kind);
 if(n.align)el.style.textAlign=n.align;if(n.direction)el.dir=n.direction;
 for(const r of n.runs){const span=document.createElement("span");if(r.font)span.style.fontFamily=fontFamilies[r.font];if(r.size)span.style.fontSize=fontSizes[r.size];if(r.color)span.style.color=colors[r.color];if(r.bold)span.style.fontWeight="bold";if(r.italic)span.style.fontStyle="italic";if(r.underline)span.style.textDecoration="underline";
 if(r.link&&run.shape.link.safeParse(r.link).success){const a=document.createElement("a");a.setAttribute("href",r.link);a.textContent=r.text;span.append(a);}else span.textContent=r.text;el.append(span);}
 if(!el.textContent)el.append(document.createElement("br"));
 if(isList){if(!list||list.tagName.toLowerCase()!==n.kind){list=document.createElement(n.kind);root.append(list);}list.append(el);}else{root.append(el);list=null;}
 }
}
function read(root:HTMLElement):Document{
 const out:Document=[];let current:Document[number]={kind:"p",runs:[]};
 const flush=(force=false)=>{if(current.runs.length||force){if(!current.runs.length)current.runs=[blank()];out.push(current);}current={kind:"p",runs:[]};};
 const add=(text:string,style:Run)=>{if(!text)return;const next={...style,text};const previous=current.runs.at(-1);const {text:_,...a}=next;const {text:__,...b}=previous??blank();if(previous&&JSON.stringify(a)===JSON.stringify(b)&&previous.text.length+text.length<=2000)previous.text+=text;else for(let i=0;i<text.length;i+=2000)current.runs.push({...next,text:text.slice(i,i+2000)});};
 function walk(n:Node,inherited:Run,kind?:"ul"|"ol"){
  if(n.nodeType===Node.TEXT_NODE){add(n.textContent??"",inherited);return;}
  if(!(n instanceof HTMLElement))return;
  const tag=n.tagName.toLowerCase();if(["script","style","iframe","object","img"].includes(tag))return;
  const r={...inherited};const css=n.style;
  if(["strong","b"].includes(tag)||css.fontWeight==="bold"||Number(css.fontWeight)>=600)r.bold=true;else if(css.fontWeight==="normal"||css.fontWeight&&Number(css.fontWeight)>0&&Number(css.fontWeight)<600)r.bold=false;
  if(["em","i"].includes(tag)||css.fontStyle==="italic")r.italic=true;else if(css.fontStyle==="normal")r.italic=false;
  if(tag==="u"||css.textDecoration.includes("underline"))r.underline=true;else if(css.textDecoration==="none")r.underline=false;
  if(tag==="a"){const value=n.getAttribute("href")??"";if(run.shape.link.safeParse(value).success)r.link=value;}
  const family=fontMap[norm(css.fontFamily||n.getAttribute("face")||"")];if(family)r.font=family;
  const size=sizeMap[css.fontSize||n.getAttribute("size")||""];if(size)r.size=size;
  const color=colorMap[rgbHex(css.color||n.getAttribute("color")||"")];if(color)r.color=color;
  if(tag==="br"){if(n.parentElement?.childNodes.length!==1)add("\n",r);return;}
  if(tag==="ul"||tag==="ol"){flush();for(const child of n.childNodes)walk(child,r,tag);flush();return;}
  const block=["p","div","h2","h3","h4","li","h1","h5","h6"].includes(tag);
  if(block){flush();current.kind=tag==="li"?(kind??"ul"):tag==="h2"||tag==="h3"||tag==="h4"?tag:"p";const align=css.textAlign||n.getAttribute("align");if(align==="right"||align==="center"||align==="left"||align==="justify")current.align=align;const direction=n.dir||css.direction;if(direction==="rtl"||direction==="ltr")current.direction=direction;}
  for(const child of n.childNodes)walk(child,r,kind);
  if(block)flush(true);
 }
 for(const n of root.childNodes)walk(n,blank());flush();return out.length?out:[{kind:"p",runs:[blank()]}];
}
export function RichEditor({value,change,disabled=false}:{value:Document;change:(v:Document)=>void;disabled?:boolean}){
 const ref=useRef<HTMLDivElement>(null),last=useRef(""),range=useRef<Range|null>(null);
 const [readonly,R]=useState(false),[error,E]=useState(""),[link,L]=useState(""),[editingLink,K]=useState(false);
 const locked=disabled||readonly;
 useEffect(()=>{const el=ref.current!;const f=el.closest("fieldset");const update=()=>R(!!f?.disabled);update();if(!f)return;const o=new MutationObserver(update);o.observe(f,{attributes:true,attributeFilter:["disabled"]});return()=>o.disconnect();},[]);
 useEffect(()=>{const json=JSON.stringify(value);if(json!==last.current&&ref.current){fill(ref.current,value);last.current=json;range.current=null;}},[value]);
 function remember(){const selection=window.getSelection();if(selection?.rangeCount&&ref.current?.contains(selection.getRangeAt(0).commonAncestorContainer))range.current=selection.getRangeAt(0).cloneRange();}
 function restore(){const el=ref.current;if(!el||locked)return false;el.focus();const selection=window.getSelection();if(range.current&&el.contains(range.current.commonAncestorContainer)){selection?.removeAllRanges();selection?.addRange(range.current);}return true;}
 function sync(){if(locked||!ref.current)return;const next=read(ref.current);last.current=JSON.stringify(next);change(next);E(doc.safeParse(next).success?"":"متن از حد مجاز طول یا قالب عبور کرده است؛ پیش از ذخیره آن را کوتاه کنید.");remember();}
 function command(name:string,val?:string){if(!restore())return;document.execCommand(name,false,val);sync();}
 function direction(dir:"rtl"|"ltr"){if(!restore())return;const el=ref.current!;const selected=window.getSelection();const r=selected?.rangeCount?selected.getRangeAt(0):null;if(!r)return;const blocks=[...el.querySelectorAll<HTMLElement>("p,div,h2,h3,h4,li")].filter(n=>r.intersectsNode(n));if(!blocks.length){document.execCommand("formatBlock",false,"p");const p=selected?.anchorNode?.parentElement?.closest("p");if(p&&el.contains(p))p.dir=dir;}else blocks.forEach(x=>x.dir=dir);sync();}
 const tool=(label:string,cmd:string,val?:string)=><button type="button" disabled={locked} onMouseDown={e=>e.preventDefault()} onClick={()=>command(cmd,val)}>{label}</button>;
 return <div className={s.editor}><div className={s.toolbar} role="toolbar" aria-label="قالب‌بندی متن">
 {tool("ضخیم","bold")}{tool("مورب","italic")}{tool("زیرخط","underline")}
 <select aria-label="نوع بند" disabled={locked} defaultValue="" onMouseDown={remember} onChange={e=>{command("formatBlock",e.target.value);e.target.value="";}}><option value="" disabled>نوع بند</option>{["p","h2","h3","h4"].map((x,i)=><option value={x} key={x}>{["متن عادی","عنوان اصلی بخش","زیرعنوان","عنوان کوچک"][i]}</option>)}</select>
 <select aria-label="فونت" disabled={locked} defaultValue="" onMouseDown={remember} onChange={e=>{command("fontName",e.target.value);e.target.value="";}}><option value="" disabled>فونت</option>{Object.entries(fontFamilies).map(([k,v],i)=><option value={k==="site"?"inherit":v} key={k}>{["فونت سایت","Arial","Georgia","تک‌فاصله"][i]}</option>)}</select>
 <select aria-label="اندازه فونت" disabled={locked} defaultValue="" onMouseDown={remember} onChange={e=>{command("fontSize",e.target.value);e.target.value="";}}><option value="" disabled>اندازه</option>{Object.values(fontSizes).map((v,i)=><option key={v} value={i+2}>{v}</option>)}</select>
 <select aria-label="رنگ متن" disabled={locked} defaultValue="" onMouseDown={remember} onChange={e=>{command("foreColor",e.target.value);e.target.value="";}}><option value="" disabled>رنگ متن</option>{Object.entries(colors).filter(([k])=>k!=="default").map(([k,v],i)=><option key={k} value={v}>{["مشکی","طلایی","قرمز","آبی","سبز"][i]}</option>)}</select>
 {tool("• فهرست","insertUnorderedList")}{tool("۱. فهرست","insertOrderedList")}{tool("راست","justifyRight")}{tool("وسط","justifyCenter")}{tool("چپ","justifyLeft")}{tool("تراز","justifyFull")}
 <button type="button" disabled={locked} onMouseDown={e=>e.preventDefault()} onClick={()=>direction("rtl")}>راست‌به‌چپ</button><button type="button" disabled={locked} onMouseDown={e=>e.preventDefault()} onClick={()=>direction("ltr")}>چپ‌به‌راست</button>
 <button type="button" disabled={locked} onMouseDown={e=>e.preventDefault()} onClick={()=>{remember();L("");K(true);}}>پیوند</button>{tool("حذف پیوند","unlink")}{tool("پاک‌کردن قالب","removeFormat")}{tool("واگرد","undo")}{tool("انجام دوباره","redo")}
 </div>{editingLink&&<form className={s.link} onSubmit={e=>{e.preventDefault();if(!run.shape.link.safeParse(link).success||!link){E("پیوند باید HTTPS یا مسیر داخلی معتبر باشد.");return;}command("createLink",link);K(false);}}><input aria-label="نشانی پیوند" dir="ltr" value={link} onChange={e=>L(e.target.value)}/><button type="submit">افزودن پیوند</button><button type="button" onClick={()=>K(false)}>انصراف</button></form>}
 <div ref={ref} dir="rtl" contentEditable={!locked} suppressContentEditableWarning role="textbox" aria-label="ویرایشگر متن" aria-multiline="true" aria-readonly={locked} className={s.canvas} onInput={sync} onMouseUp={remember} onKeyUp={remember} onBlur={remember} onClick={e=>{if((e.target as HTMLElement).closest("a"))e.preventDefault();}} onPaste={e=>{e.preventDefault();remember();if(!locked)command("insertText",e.clipboardData.getData("text/plain"));}} onDrop={e=>e.preventDefault()}/>
 <small>متن را انتخاب کنید و قالب دلخواه را از نوار ابزار اعمال کنید. چسباندن از Word به‌صورت متن امن انجام می‌شود.</small>{error&&<p role="alert" className={s.error}>{error}</p>}</div>;
}
