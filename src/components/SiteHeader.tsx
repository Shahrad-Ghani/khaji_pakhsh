"use client";
import {useEffect,useState} from "react";
import Image from "next/image";
import Link from "next/link";
import {Icon} from "./Icon";
import {mediaUrl,phoneHref,type PublicSite,type MenuLink} from "@/server/public/contracts";
export function SiteHeader({site}:{site:PublicSite}){
 const {settings:s,header:items}=site;
 const [menuOpen,setMenuOpen]=useState(false),[expanded,setExpanded]=useState<string|null>(null),[searchOpen,setSearchOpen]=useState(false);
 const closeMenu=()=>{setMenuOpen(false);setExpanded(null)};
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"){closeMenu();setSearchOpen(false)}};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)},[]);
 const leaves=(item:MenuLink)=> <div key={item.id} className="public-nav-branch"><Link href={item.href} onClick={closeMenu}><span>{item.label}</span><Icon name="arrow-left" size={14}/></Link>{item.children.map(leaves)}</div>;
 const mobile=(item:MenuLink)=> <div className="public-mobile-branch" key={item.id}><Link href={item.href} onClick={closeMenu}>{item.label}</Link>{item.children.map(mobile)}</div>;
 return <>
 <div className="topbar"><div className="container topbar-inner"><span><span className="topbar-dot"/> تأمین عمده تجهیزات الکتریکی</span>{s.salesPhone&&<a className="topbar-phone" href={phoneHref(s.salesPhone)} dir="ltr"><Icon name="phone" size={14}/> {s.salesPhone}</a>}</div></div>
 <header className="site-header"><div className="container header-inner">
 <Link href="/" className="brand-identity" aria-label={s.siteName+" — صفحه اصلی"}><span className="header-logo">{s.logo&&<Image src={mediaUrl(s.logo)} alt={s.logoAlt} width={94} height={94} priority/>}</span><span className="header-wordmark"><strong>{s.siteName}</strong><small>KHAJI ELECTRICAL</small></span></Link>
 <button type="button" className="header-search" onClick={()=>setSearchOpen(true)} aria-label="جست‌وجوی محصولات"><span>جست‌وجوی محصولات، برندها و مدل کالا</span><Icon name="search" size={22}/></button>
 <div className="header-contact-area"><Icon name="phone" size={30}/><div><span>تماس با واحد فروش</span><a href={phoneHref(s.salesPhone)} dir="ltr" className="header-phone-number">{s.salesPhone}</a></div></div>
 <div className="header-mobile-actions"><button type="button" className="icon-button mobile-search-toggle" aria-label="جست‌وجو" onClick={()=>setSearchOpen(true)}><Icon name="search"/></button><a className="icon-button mobile-call-link" href={phoneHref(s.salesPhone)} aria-label="تماس با فروش"><Icon name="phone"/></a><button type="button" className="icon-button mobile-menu-toggle" aria-label={menuOpen?"بستن منو":"باز کردن منو"} aria-controls="khaji-mobile-nav" aria-expanded={menuOpen} onClick={()=>setMenuOpen(v=>!v)}><Icon name={menuOpen?"close":"menu"}/></button></div></div>
 <div className="navigation-bar"><nav className="container desktop-nav" aria-label="منوی اصلی">{items.map(item=>item.children.length?<div className="nav-dropdown-group" key={item.id}><Link href={item.href} className="nav-dropdown-trigger">{item.label} <Icon name="chevron" size={16}/></Link><div className={"nav-dropdown "+(item.href.endsWith("#brands")?"nav-dropdown-brands":"nav-dropdown-categories")}><span className="nav-dropdown-title">{item.label}</span><div className="nav-dropdown-grid">{item.children.map(leaves)}</div></div></div>:<Link href={item.href} key={item.id}>{item.label}</Link>)}</nav></div>
 {menuOpen&&<nav className="mobile-nav" id="khaji-mobile-nav" aria-label="منوی موبایل">{items.map(item=>item.children.length?<div className="mobile-nav-group" key={item.id}><button type="button" aria-expanded={expanded===item.id} aria-controls={"menu-"+item.id} onClick={()=>setExpanded(expanded===item.id?null:item.id)}>{item.label} <Icon name="chevron" size={17}/></button><div id={"menu-"+item.id} className={"mobile-subnav "+(expanded===item.id?"is-expanded":"")}><div><Link href={item.href} onClick={closeMenu}>{item.label}</Link>{item.children.map(mobile)}</div></div></div>:<Link href={item.href} key={item.id} onClick={closeMenu}>{item.label}</Link>)}</nav>}</header>
 {searchOpen&&<div className="modal-backdrop" onMouseDown={e=>{if(e.currentTarget===e.target)setSearchOpen(false)}}><div className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="public-search-title"><button className="icon-button modal-close" aria-label="بستن" onClick={()=>setSearchOpen(false)}><Icon name="close"/></button><span className="modal-icon"><Icon name="search" size={26}/></span><h2 id="public-search-title">جست‌وجوی محصولات</h2><form action="/#price-lists" method="get" className="public-search-form"><input name="q" type="search" maxLength={100} placeholder="نام یا کد کالا" aria-label="نام یا کد کالا" autoFocus/><button className="button button-gold modal-action" type="submit">جست‌وجو <Icon name="search" size={17}/></button></form></div></div>}
 </>;
}
