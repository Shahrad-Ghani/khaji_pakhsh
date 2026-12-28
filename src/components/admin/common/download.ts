export async function downloadFile(url:string,filename:string){
 const res=await fetch(url,{cache:"no-store"});if(!res.ok){const j=await res.json().catch(()=>null);throw Error(j?.error?.code??"INTERNAL");}
 const object=URL.createObjectURL(await res.blob());const a=document.createElement("a");a.href=object;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(object),1500);
}
export function csvDownload(name:string,rows:string[][]){
 const cells=rows.map(r=>r.map(v=>'"'+(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"').join(",")).join("\r\n");
 const url=URL.createObjectURL(new Blob(["\uFEFF",cells],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
