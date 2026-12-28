import type {CSSProperties} from "react";
export const fontFamilies={site:"inherit",sans:"Arial, sans-serif",serif:"Georgia, serif",mono:"monospace"} as const;
export const fontSizes={small:"13px",normal:"16px",large:"20px",xlarge:"24px",display:"32px"} as const;
export const colors={default:"inherit",black:"#202124",gold:"#796a32",red:"#a52626",blue:"#174ea6",green:"#136c43"} as const;
export type Format={font?:keyof typeof fontFamilies;size?:keyof typeof fontSizes;color?:keyof typeof colors};
export function formatStyle(f:Format):CSSProperties{return {fontFamily:f.font?fontFamilies[f.font]:undefined,fontSize:f.size?fontSizes[f.size]:undefined,color:f.color?colors[f.color]:undefined};}
export function aparatId(value:string):string|null{
 const s=value.trim();if(/^[a-zA-Z0-9_-]{1,50}$/.test(s))return s;
 try{const u=new URL(s);if(u.protocol!=="https:"||!["aparat.com","www.aparat.com"].includes(u.hostname)||u.port||u.username||u.password)return null;
 const m=u.pathname.match(/^\/v\/([a-zA-Z0-9_-]{1,50})\/?$/)||u.pathname.match(/^\/video\/video\/embed\/videohash\/([a-zA-Z0-9_-]{1,50})(?:\/vt\/frame)?\/?$/);return m?.[1]??null;
 }catch{return null;}
}
