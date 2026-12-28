import type { Body, PageType, Seo, Settings } from "../cms/contracts";
export type PublicMedia = {id:string;alt:string};
export type CatalogLink = {id:string;contentId:string;name:string;path:string;image:PublicMedia|null};
export type MenuLink = {id:string;label:string;href:string;children:MenuLink[]};
export type PublicSite = {settings:Settings;header:MenuLink[];footer:MenuLink[];categories:CatalogLink[];brands:CatalogLink[]};
export type PublicPage = {id:string;revision:string;type:PageType;path:string;body:Body;seo:Seo;updated:string};
export type PriceRow = {id:string;code:string;product:string;group:string;brand:string;unit:string;price:string|null};
export type PriceResult = {rows:PriceRow[];total:number;page:number;more:boolean};
export const mediaUrl=(id:string)=>"/api/public/media/"+id;
export function phoneHref(phone:string){
 const clean=phone.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[\s()-]/g,"");
 return /^\+?[0-9]{5,20}$/.test(clean)?"tel:"+clean:"/contact";
}
