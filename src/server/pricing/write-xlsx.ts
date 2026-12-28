import {deflateRawSync} from "node:zlib";
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc(b:Buffer){let c=0xffffffff;for(const v of b)c=crcTable[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const xml=(s:string)=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function zip(files:Record<string,string>){
 const local:Buffer[]=[],central:Buffer[]=[];let off=0,clen=0;
 for(const [name,value] of Object.entries(files)){const n=Buffer.from(name),raw=Buffer.from(value),data=deflateRawSync(raw),sum=crc(raw),a=Buffer.alloc(30),b=Buffer.alloc(46);
 a.writeUInt32LE(0x04034b50);a.writeUInt16LE(20,4);a.writeUInt16LE(8,8);a.writeUInt32LE(sum,14);a.writeUInt32LE(data.length,18);a.writeUInt32LE(raw.length,22);a.writeUInt16LE(n.length,26);
 b.writeUInt32LE(0x02014b50);b.writeUInt16LE(20,4);b.writeUInt16LE(20,6);b.writeUInt16LE(8,10);b.writeUInt32LE(sum,16);b.writeUInt32LE(data.length,20);b.writeUInt32LE(raw.length,24);b.writeUInt16LE(n.length,28);b.writeUInt32LE(off,42);
 local.push(a,n,data);central.push(b,n);off+=a.length+n.length+data.length;clen+=b.length+n.length;}
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(clen,12);end.writeUInt32LE(off,16);return Buffer.concat([...local,...central,end]);
}
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rels="http://schemas.openxmlformats.org/package/2006/relationships",office="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export function workbook(rows:string[][]){
 if(rows.length>10001||rows.some(r=>r.length>26))throw Error("Workbook limit");
 const sheet=rows.map((r,i)=>`<row r="${i+1}">${r.map((v,j)=>`<c r="${String.fromCharCode(65+j)}${i+1}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join("")}</row>`).join("");
 return zip({"[Content_Types].xml":`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,"_rels/.rels":`<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,"xl/workbook.xml":`<workbook xmlns="${ns}" xmlns:r="${office}"><sheets><sheet name="Products" sheetId="1" r:id="rId1"/></sheets></workbook>`,"xl/_rels/workbook.xml.rels":`<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,"xl/worksheets/sheet1.xml":`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="2" width="22" customWidth="1"/><col min="3" max="3" width="48" customWidth="1"/><col min="4" max="8" width="22" customWidth="1"/></cols><sheetData>${sheet}</sheetData></worksheet>`});
}
export function csv(rows:string[][]){return "\uFEFF"+rows.map(r=>r.map(v=>'"'+(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"').join(",")).join("\r\n");}
