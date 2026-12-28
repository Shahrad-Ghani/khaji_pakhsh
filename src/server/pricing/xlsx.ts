import {inflateRawSync} from "node:zlib";
import {ServiceError} from "@/server/core/contracts";

export const MAX_FILE=512*1024;
export const MAX_ROWS=250;
const invalid=()=>new ServiceError("VALIDATION_FAILED",[{path:"file",code:"xlsx_invalid"}]);
function check(ok:unknown):asserts ok {if(!ok)throw invalid();}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc(b:Buffer){let c=0xffffffff;for(const byte of b)c=crcTable[(c^byte)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const xmlDecoder=new TextDecoder("utf-8",{fatal:true});
type XNode={name:string;attrs:Record<string,string>;children:XNode[];text:string};
const local=(s:string)=>s.split(":").at(-1)!;
const nodes=(x:XNode,n:string)=>x.children.filter(c=>local(c.name)===n);
const one=(x:XNode,n:string)=>{const a=nodes(x,n);check(a.length===1);return a[0];};
function unescape(s:string){
 return s.replace(/&([^;]*);|&/g,(_,name:string|undefined)=>{
  if(name==="amp")return "&";if(name==="lt")return "<";if(name==="gt")return ">";
  if(name==="quot")return '"';if(name==="apos")return "'";
  check(name&&/^#(?:[0-9]{1,7}|x[a-fA-F0-9]{1,6})$/.test(name));
  const n=name[1]==="x"?parseInt(name.slice(2),16):Number(name.slice(1));
  check((n===9||n===10||n===13||n>=32)&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff));
  return String.fromCodePoint(n);
 });
}
// Deliberately small OOXML reader, no DTD, external entities, processing instructions,
// formula execution, filesystem extraction, or relationship fetching.
function xml(s:string):XNode{
 check(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s));
 s=s.replace(/^\uFEFF?<\?xml\s+[^?]*\?>/,"");
 const root:XNode={name:"",attrs:{},children:[],text:""},stack=[root];
 const tokens=/<\/?[A-Za-z_][\w:.-]*(?:\s+[^<>]*?)?\s*\/?>|[^<]+/gy;
 let i=0,count=0;
 while(i<s.length){
  tokens.lastIndex=i;const m=tokens.exec(s);check(m&&m.index===i);i=tokens.lastIndex;
  const t=m[0],parent=stack.at(-1)!;
  if(t.startsWith("</")){check(stack.length>1&&t.slice(2,-1).trim()===parent.name);stack.pop();}
  else if(t.startsWith("<")){
   check(++count<=80000&&stack.length<=32);
   const name=/^<([\w:.-]+)/.exec(t)![1],attrs:Record<string,string>=Object.create(null);
   const end=t.endsWith("/>")?2:1,body=t.slice(1+name.length,-end);
   const rx=/\s+([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gy;
   let j=0;
   while(body.slice(j).trim()){rx.lastIndex=j;const a=rx.exec(body);check(a&&a.index===j&&!Object.hasOwn(attrs,a[1]));attrs[a[1]]=unescape(a[2]??a[3]);j=rx.lastIndex;}
   const node:XNode={name,attrs,children:[],text:""};parent.children.push(node);
   if(end===1)stack.push(node);
  }else parent.text+=unescape(t);
 }
 check(stack.length===1&&root.children.length===1&&!root.text.trim());
 return root.children[0];
}
function archive(b:Buffer){
 check(b.length>=22&&b.length<=MAX_FILE);
 let e=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(b.readUInt32LE(i)===0x06054b50&&i+22+b.readUInt16LE(i+20)===b.length){e=i;break;}
 check(e>=0&&b.readUInt32LE(e+4)===0);
 const n=b.readUInt16LE(e+10),len=b.readUInt32LE(e+12),off=b.readUInt32LE(e+16);
 check(n>0&&n<=80&&n===b.readUInt16LE(e+8)&&off+len===e);
 const entries=new Map<string,Buffer>();let p=off,total=0;
 for(let i=0;i<n;i++){
  check(p+46<=e&&b.readUInt32LE(p)===0x02014b50);
  const flags=b.readUInt16LE(p+8),method=b.readUInt16LE(p+10),size=b.readUInt32LE(p+20),raw=b.readUInt32LE(p+24),nl=b.readUInt16LE(p+28),ex=b.readUInt16LE(p+30),cl=b.readUInt16LE(p+32),loc=b.readUInt32LE(p+42);
  check((flags&~0x080e)===0&&(method===0||method===8)&&raw<=2*1024*1024&&(total+=raw)<=6*1024*1024&&p+46+nl+ex+cl<=e);
  const name=xmlDecoder.decode(b.subarray(p+46,p+46+nl));
  check(/^[A-Za-z0-9_./\[\]-]+$/.test(name)&&!name.startsWith("/")&&!name.split("/").includes("..")&&!entries.has(name));
  check(!/vba|macro|externallink|embedding|activex|oleobject/i.test(name));
  check(loc+30<=off&&b.readUInt32LE(loc)===0x04034b50&&b.readUInt16LE(loc+8)===method&&b.readUInt16LE(loc+6)===flags);
  const lnl=b.readUInt16LE(loc+26),lex=b.readUInt16LE(loc+28),start=loc+30+lnl+lex;
  check(start+size<=off&&xmlDecoder.decode(b.subarray(loc+30,loc+30+lnl))===name);
  const bytes=b.subarray(start,start+size),out=method===0?bytes:inflateRawSync(bytes,{maxOutputLength:Math.max(raw,1)});
  check(out.length===raw&&crc(out)===b.readUInt32LE(p+16));entries.set(name,out);p+=46+nl+ex+cl;
 }
 check(p===e);return entries;
}
function rich(node:XNode){
 const ts=nodes(node,"t"),runs=nodes(node,"r");check(!(ts.length&&runs.length)&&ts.length<=1);
 return ts.length?ts[0].text:runs.map(r=>one(r,"t").text).join("");
}
export function readSheet(input:Buffer,mode:"product_create"|"price_update"){
 try{
 const files=archive(input);
 const get=(name:string)=>{const f=files.get(name);check(f);return xml(xmlDecoder.decode(f));};
 const types=get("[Content_Types].xml");
 check(nodes(types,"Override").some(x=>x.attrs.PartName==="/xl/workbook.xml"&&x.attrs.ContentType==="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"));
 const workbook=get("xl/workbook.xml"),sheet=one(one(workbook,"sheets"),"sheet");
 check(local(workbook.name)==="workbook"&&(!sheet.attrs.state||sheet.attrs.state==="visible"));
 const rel=nodes(get("xl/_rels/workbook.xml.rels"),"Relationship").filter(x=>x.attrs.Id===sheet.attrs["r:id"]);
 check(rel.length===1&&!rel[0].attrs.TargetMode&&rel[0].attrs.Type.endsWith("/worksheet"));
 const target=rel[0].attrs.Target;
 check(/^(?:\/xl\/)?worksheets\/sheet[0-9]+\.xml$/.test(target));
 const sheetPath=target.startsWith("/")?target.slice(1):"xl/"+target;
 const sh=get(sheetPath);check(local(sh.name)==="worksheet"&&!nodes(sh,"mergeCells").length);
 let shared:string[]=[];
 if(files.has("xl/sharedStrings.xml"))shared=nodes(get("xl/sharedStrings.xml"),"si").map(rich);
 const output:{number:number;cells:string[]}[]=[];let last=0;
 for(const row of nodes(one(sh,"sheetData"),"row")){
  const number=Number(row.attrs.r);check(Number.isInteger(number)&&number>last&&number<=10000);last=number;
  const cells=mode==="price_update"?["","","","",""]:["","",""];const used=new Set<number>();
  for(const c of nodes(row,"c")){
   check(!nodes(c,"f").length);
   const m=/^([A-Z]+)([1-9][0-9]*)$/.exec(c.attrs.r);check(m&&Number(m[2])===number);
   const pos=[...m[1]].reduce((n,k)=>n*26+k.charCodeAt(0)-64,0)-1;
   check(!used.has(pos));used.add(pos);
   const values=nodes(c,"v");check(values.length<=1);
   const raw=values[0]?.text??"";let value="";
   if(c.attrs.t==="s"){check(/^\d+$/.test(raw)&&Number(raw)<shared.length);value=shared[Number(raw)];}
   else if(c.attrs.t==="inlineStr")value=rich(one(c,"is"));
   else{check(!c.attrs.t||c.attrs.t==="n"||c.attrs.t==="str");value=raw;}
   check(value.length<=1000);
   if(pos>= (mode==="product_create"?3:5)){check(!value.trim());continue;}
   cells[pos]=value.trim();
  }
  if(cells.some(Boolean))output.push({number,cells});
 }
 check(output.length>=2&&output.length<=MAX_ROWS+1&&output[0].number===1);
 const expected=mode==="product_create"?["product_name","amount_toman","sale_unit"]:["product_code","amount_toman","","",""];
 const enriched=mode==="price_update"&&output[0].cells.join("|")==="product_code|amount_toman|product_name|sale_unit|current_amount_toman";
 check(enriched||output[0].cells.every((v,i)=>v===expected[i]||(mode==="product_create"&&i===2&&!v)));
 if(mode==="price_update"&&!enriched)check(output.slice(1).every(r=>r.cells.slice(2).every(v=>!v)));
 // Informational columns never affect product identity, unit, or price. Blank amount means skip only in the populated template.
 const result=output.slice(1).filter(r=>!enriched||r.cells[1]!=="").map(r=>({...r,cells:r.cells.slice(0,3)}));
 check(result.length>0);return result;
 }catch(e){if(e instanceof ServiceError)throw e;throw invalid();}
}
