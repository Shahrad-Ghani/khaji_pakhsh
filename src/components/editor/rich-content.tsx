import type {ReactNode} from "react";
import type {doc} from "@/server/cms/contracts";
import type {z} from "zod";
import {formatStyle} from "./format";
export type Document=z.infer<typeof doc>;
export function RichContent({document,editable=false}:{document:Document;editable?:boolean}){
 function runs(node:Document[number]){
  return node.runs.map((r,j)=>{let item:ReactNode=r.text;if(r.bold)item=<strong>{item}</strong>;if(r.italic)item=<em>{item}</em>;if(r.underline)item=<u>{item}</u>;if(r.link)item=<a href={r.link}>{item}</a>;return <span key={j} style={formatStyle(r)} data-font={r.font} data-size={r.size} data-color={r.color}>{item}</span>});
 }
 const result:ReactNode[]=[];
 for(let i=0;i<document.length;i++){
  const n=document[i],style={textAlign:n.align,whiteSpace:"pre-wrap" as const};
  if(n.kind==="ol"||n.kind==="ul"){const Tag=n.kind;const items:ReactNode[]=[];const first=i;while(i<document.length&&document[i].kind===Tag){const v=document[i];items.push(<li key={i} style={{textAlign:v.align,whiteSpace:"pre-wrap"}} dir={v.direction}>{runs(v)}</li>);i++;}i--;result.push(<Tag key={first}>{items}</Tag>);}
  else {const Tag=n.kind;result.push(<Tag key={i} style={style} dir={n.direction}>{runs(n)}{n.runs.every(r=>!r.text)&&editable&&<br/>}</Tag>);}
 }
 return <>{result}</>;
}
