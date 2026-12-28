import {RichContent} from "@/components/editor/rich-content";
import Image from "next/image";
import Link from "next/link";
import {notFound} from "next/navigation";
import {SiteHeader} from "@/components/SiteHeader";
import {SiteFooter} from "@/components/SiteFooter";
import {HeroSlider,type HeroSlide} from "@/components/HeroSlider";
import {Icon} from "@/components/Icon";
import {FAQAccordion} from "@/components/FAQAccordion";
import {AparatLazyVideo} from "@/components/AparatLazyVideo";
import {publicView,publicPrices} from "@/server/public/data";
import {mediaUrl,phoneHref,type PublicSite,type PublicPage,type CatalogLink} from "@/server/public/contracts";
import type {Block} from "@/server/cms/contracts";
import {LivePrices} from "./LivePrices";
type Doc=Extract<Block,{type:"text"}>["document"];
const emblem=<Image className="section-emblem" src="/images/ui/khaji-gold-emblem.png" width={25} height={29} alt="" aria-hidden="true"/>;
function Heading({title,description="",eyebrow="",inner=false}:{title:string;description?:string;eyebrow?:string;inner?:boolean}){
 return <div className={inner?"v4-section-head":"section-head"}><div><span className="eyebrow">{emblem}{eyebrow}</span><h2>{title}</h2>{description&&<p>{description}</p>}</div></div>;
}
function Rich({document}:{document:Doc}){return <RichContent document={document}/>;}
function Photo({media,alt="",className="",priority=false}:{media:string|null;alt?:string;className?:string;priority?:boolean}){
 return media?<Image src={media} alt={alt} fill sizes="(max-width: 780px) 100vw, 50vw" className={className} priority={priority}/>:null;
}
function Call({site,label,className="button button-gold"}:{site:PublicSite;label:string;className?:string}){return <a className={className} href={phoneHref(site.settings.salesPhone)}>{label}<Icon name="phone" size={17}/></a>;}
function Links({items,contact=false}:{items:CatalogLink[];contact?:boolean}){
 return <div className={contact?"v4-contact-categories":"v4-related-grid"}>{items.map(c=><Link className={contact?undefined:"v4-related-card"} href={c.path} key={c.id}><span className={contact?"v4-small-image":"v4-related-image"}><Photo media={c.image?mediaUrl(c.image.id):null}/></span><strong>{c.name}</strong><Icon name="arrow-left" size={16}/></Link>)}</div>;
}
export async function renderPublicPage(path:string,query=""){
 const v=await publicView(path);if(!v.page)notFound();
 return renderPage(v.page,v.site,v.children,v.ancestors,query);
}
type Children=Awaited<ReturnType<typeof publicView>>["children"];
type Ancestors=Awaited<ReturnType<typeof publicView>>["ancestors"];
type PreviewPrices=Record<string,{items:{name:string;code:string;unit:string;amount:string|null}[];more:boolean}>;
export async function renderPage(p:PublicPage,site:PublicSite,children:Children=[],ancestors:Ancestors=[],query="",preview?:{media:boolean;prices:PreviewPrices|null}){

 const {body:b,type}=p,home=type==="home",category=type==="category",contact=type==="contact",brand=type==="brand",fixed=home||category||contact||brand;
 const media=(key:string)=>b.media[key]?(preview?(preview.media?"/api/admin/media/"+b.media[key].mediaId:null):mediaUrl(b.media[key].mediaId)):null;
 const alt=(key:string)=>b.media[key]?.alt??"";
 const catalogImage=(category?site.categories:brand?site.brands:[]).find(c=>c.contentId===p.id)?.image;
 const heroImage=media("page_hero")??media("featured")??(catalogImage?mediaUrl(catalogImage.id):null);
 const heroAlt=alt("page_hero")||alt("featured")||(catalogImage?.alt??"");
 const findCat=(id:string|null)=>site.categories.find(c=>c.id===id);
 const findBrand=(id:string|null)=>site.brands.find(c=>c.id===id);
 const cta=(x:Extract<Block,{type:"contact_cta"}>)=>home?<section className="container" id="contact"><div className="contact-banner"><div className="contact-glow" aria-hidden="true"/><div className="contact-copy"><span className="eyebrow">همراه شما در مسیر تأمین</span><h2>{x.title}</h2><p>{x.description}</p><Call site={site} label={x.button} className="button button-gold button-xl"/>{site.settings.salesPhone&&<small>تماس مستقیم با فروش: <a className="phone-inline" dir="ltr" href={phoneHref(site.settings.salesPhone)}>{site.settings.salesPhone}</a></small>}</div><div className="contact-brand-visual" aria-hidden="true"><div className="contact-brand-frame"><Photo media={site.settings.logo?mediaUrl(site.settings.logo):null}/></div><span>{site.settings.siteName}</span></div></div></section>:<section className="container v4-bottom-contact"><div><span className="eyebrow">ارتباط مستقیم با فروش</span><h2>{x.title}</h2><p>{x.description}</p></div><Call site={site} label={x.button} className="button button-gold button-xl"/></section>;
 async function render(x:Block){
  switch(x.type){
  case "hero_slider":{
   const links=[["/#price-lists","/#categories"],["/#price-lists",phoneHref(site.settings.salesPhone)],["/#categories","/#brands"]];
   const slides:HeroSlide[]=x.slides.map((s,i)=>({...s,id:["bulk","monday","quality"][i],image:media(x.id+"-"+(i+1)),alt:alt(x.id+"-"+(i+1)),primaryHref:links[i][0],secondaryHref:links[i][1],tone:i===1?"special":"light",calendar:i===1}));
   return <HeroSlider slides={slides} h1={b.h1}/>;
  }
  case "category_brand_cards":return <section className="section categories-section category-brand-section" id="categories"><div className="container"><span id="brands" className="section-anchor" aria-hidden="true"/><Heading eyebrow="دسته‌بندی محصولات و برندها" title={x.title} description={x.description}/><div className="category-brand-grid">{x.cards.map((v,i)=>{const c=findCat(v.category);if(!c)return null;return <article className="category-brand-card" key={c.id}><div className="category-brand-card-head"><Link className="category-brand-title" href={c.path}><h3>{c.name}</h3><span className="category-brand-arrow"><Icon name="arrow" size={17}/></span></Link></div><div className="category-brand-divider"/><div className="category-brand-logos">{v.brands.map((id,j)=>{const brand=findBrand(id);return brand?<Link className="category-brand-logo" href={brand.path} key={j} aria-label={brand.name} title={brand.name}>{brand.image?<Image src={mediaUrl(brand.image.id)} alt={brand.image.alt||brand.name} width={82} height={58} loading="lazy"/>:<span>{brand.name}</span>}</Link>:null})}</div></article>})}</div></div></section>;
  case "price_table":{
   if(preview){const rows=preview.prices?.[x.id];return <section className="v4-content-section"><div className="container"><Heading title={x.title} inner={!home}/>{rows?<div className="p11-content-table"><table><thead><tr>{["کالا","کد","واحد","تومان"].map(y=><th key={y}>{y}</th>)}</tr></thead><tbody>{rows.items.map(y=><tr key={y.code}><td>{y.name}</td><td>{y.code}</td><td>{y.unit}</td><td>{y.amount===null?"استعلام قیمت":BigInt(y.amount).toLocaleString("fa-IR")}</td></tr>)}</tbody></table>{rows.more&&<p>۵۰ محصول اول</p>}</div>:<p>پیش‌نمایش قیمت‌ها در دسترس نیست.</p>}</div></section>;}
   const result=await publicPrices(p!.path,x.id,home?query:"");
   if(!result)return null;
   return <section className={home?"section prices-section":"v4-content-section v4-prices-section"} id={home?"price-lists":category?"category-prices":x.id}><div className="container"><Heading eyebrow="مرکز لیست قیمت" title={x.title} description="مشاهده قیمت جاری و استعلام خرید عمده." inner={!home}/><LivePrices path={p!.path} block={x.id} initial={result} initialQuery={home?query:""} categories={site.categories} brands={site.brands} phone={site.settings.salesPhone}/></div></section>;
  }
  case "why_khaji":case "how_to_order":case "contact_benefits":{
   const why=x.type==="why_khaji",steps=x.type==="how_to_order";
   const icons=why?["grid","layers","file","phone"] as const:steps?["grid","file","phone"] as const:["layers","phone","truck","package"] as const;
   const classes=why?["section why-section","why-grid","why-card","why-icon"]:steps?["section order-section","steps-grid","step-card","step-icon"]:["v4-content-section v4-contact-benefits","v4-benefits-grid","v4-benefit","v4-benefit-icon"];
   return <section className={classes[0]} id={why?"why-khaji":steps?"how-to-order":undefined}><div className="container"><Heading title={x.title} description={"description" in x?x.description:""} eyebrow={why?"تجربه خرید ساده‌تر":steps?"مسیر خرید عمده":"شیوه همکاری"} inner={!home}/><div className={classes[1]}>{x.items.map((v,i)=><article className={classes[2]} key={i}><span className={classes[3]}><Icon name={icons[i]??"check"} size={26}/></span><h3>{v.title}</h3><p>{v.description}</p>{why&&<span className="why-decoration"/>}</article>)}</div></div></section>;
  }
  case "faq":return <section className={home?"section faq-section":"v4-content-section"} id="faq"><div className={home?"container faq-layout":"container v4-faq-wrap"}>{home?<div className="faq-heading"><span className="eyebrow">{emblem}سؤالات متداول</span><h2>{x.title}</h2><p>اطلاعات ضروری برای شروع خرید عمده.</p><div className="faq-aside"><Icon name="message" size={22}/><span>پرسش دیگری دارید؟ با واحد فروش تماس بگیرید.</span></div></div>:<Heading title={x.title} eyebrow="سؤالات متداول" inner/>}<FAQAccordion items={x.items.filter(v=>v.question).map(v=>({q:v.question,a:v.answer}))}/></div></section>;
  case "contact_cta":return cta(x);
  case "page_hero":{
   if(category)return <section className="container"><div className="v4-category-hero"><div className="v4-category-hero-copy"><span className="v4-kicker"><Icon name="grid" size={17}/> دسته‌بندی محصولات</span><h1>{b.h1||b.title}</h1><p>{x.lead}</p><div className="v4-hero-actions"><a className="button button-outline" href="#category-prices">مشاهده لیست قیمت <Icon name="arrow" size={17}/></a><Call site={site} label={x.cta}/></div></div><div className="v4-category-hero-image"><Photo media={heroImage} alt={heroAlt} priority/></div></div></section>;
   if(contact)return <><section className="container"><div className="v4-contact-hero"><div className="v4-contact-copy"><span className="v4-kicker"><Icon name="phone" size={17}/> آشنایی و ارتباط با فروشگاه</span><h1>{b.h1||b.title}</h1><p>{x.lead}</p><div className="v4-hero-actions"><Call site={site} label={x.cta}/><a className="button button-outline" href="#store-location">آدرس و مسیریابی <Icon name="arrow" size={17}/></a></div></div><div className="v4-contact-art"><div className="v4-contact-logo">{(heroImage||site.settings.logo)&&<Image src={heroImage||mediaUrl(site.settings.logo!)} alt={heroImage?heroAlt:site.settings.logoAlt} width={270} height={270} priority/>}</div><span>تأمین عمده تجهیزات الکتریکی</span></div></div></section><section className="v4-content-section"><div className="container"><Heading title="چه محصولاتی را می‌توانید بررسی کنید؟" eyebrow="حوزه فعالیت" inner/><Links items={site.categories} contact/></div></section></>;
   return <section className="container"><div className="inner-hero"><div className="inner-content"><span className="eyebrow">صفحه برند</span><h1>{b.h1||b.title}</h1><p>{x.lead}</p><Link className="button button-outline" href="/#brands">بازگشت به برندها <Icon name="arrow" size={16}/></Link> <Call site={site} label={x.cta}/></div><div className="inner-image brand-detail-image"><Photo media={heroImage} alt={heroAlt}/></div></div></section>;
  }
  case "editorial":{
   const split=category?x.document.findIndex(n=>n.kind==="h3"):-1;
   const end=split<0?x.document.length:split;
   const tips:Doc[]= [];
   if(split>=0)for(const n of x.document.slice(split)){if(n.kind==="h3"||!tips.length)tips.push([n]);else tips[tips.length-1].push(n)}
   return <section className="v4-content-section v4-guidance-section"><div className="container"><Heading title={x.title} eyebrow="راهنمای انتخاب" inner/><div className={tips.length?"v4-guide-layout":""}><article className="v4-editorial public-rich"><Rich document={x.document.slice(0,end)}/><Call site={site} label="مشاوره و استعلام تلفنی" className="button button-outline"/></article>{!!tips.length&&<div className="v4-tips-grid">{tips.map((tip,i)=><article className="v4-tip" key={i}><span className="v4-tip-symbol"><Icon name="check" size={20}/></span><div><Rich document={tip}/></div></article>)}</div>}</div></div></section>;
  }
  case "video":return x.aparatId?<section className="v4-content-section"><div className="container"><Heading title={x.title} eyebrow="ویدئوی محصول" inner/><AparatLazyVideo videoId={x.aparatId} poster={heroImage} categoryName={b.title}/></div></section>:null;
  case "related_categories":return <section className="v4-content-section v4-related-section"><div className="container"><Heading title={x.title} eyebrow="مسیرهای مرتبط" inner/><Links items={x.categories.map(findCat).filter((c):c is CatalogLink=>!!c)}/></div></section>;
  case "gallery":return <section className="container public-rich"><h2>{x.title}</h2><div className="p11-discovery-grid">{Array.from({length:x.count},(_,j)=>{const key=x.id+"-"+(j+1);return media(key)?<Image key={key} src={media(key)!} alt={alt(key)} width={500} height={300} style={{width:"100%",height:"auto",objectFit:"contain"}}/>:null})}</div></section>;
  case "content_table":return <section className="container public-rich"><h2>{x.title}</h2><div className="p11-content-table"><table><thead><tr>{x.headers.map((h,i)=><th scope="col" key={i}>{h}</th>)}</tr></thead><tbody>{x.rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div></section>;
  case "link_card":return <section className="container public-rich"><Link className="p11-discovery-card" href={x.href}><div><h2>{x.title}</h2><p>{x.description}</p><span>مشاهده ←</span></div></Link></section>;
  case "text":return <section className="container public-rich"><Rich document={x.document}/></section>;
  case "image":return media(x.id)?<figure className="container public-figure"><Image src={media(x.id)!} alt={alt(x.id)} width={1200} height={750} sizes="(max-width: 780px) 100vw, 1100px"/>{x.caption&&<figcaption>{x.caption}</figcaption>}</figure>:null;
  }
 }
 const rendered=await Promise.all(b.blocks.map(render));
 const s=site.settings;
 return <><div id="home"/>{!preview&&<SiteHeader site={site}/>}<main className={home?undefined:category?"v4-page v4-category-page":contact?"v4-page v4-contact-page":"inner-page"}>{!home&&<div className="container"><nav className="breadcrumb v4-breadcrumb" aria-label="مسیر صفحه"><Link href="/">خانه</Link><Icon name="arrow-left" size={14}/>{category&&<><Link href="/#categories">دسته‌بندی‌ها</Link><Icon name="arrow-left" size={14}/></>}{brand&&<><Link href="/#brands">برندها</Link><Icon name="arrow-left" size={14}/></>}{ancestors.map(a=><span key={a.path}><Link href={a.path}>{a.name}</Link><Icon name="arrow-left" size={14}/></span>)}<span aria-current="page">{b.title}</span></nav></div>}
 {!fixed&&<section className="container public-rich"><h1>{b.h1||b.title}</h1>{media("featured")&&<Image src={media("featured")!} alt={alt("featured")} width={1100} height={650} className="public-featured"/>}</section>}
 {rendered.map((node,i)=><div className="public-block" key={b.blocks[i].id}>{node}</div>)}
 {children.length>0&&<section className="container p11-discovery"><h2>مطالب و صفحات مرتبط</h2><div className="p11-discovery-grid">{children.map(c=><Link className="p11-discovery-card" key={c.id} href={c.path}>{c.image&&<Image src={mediaUrl(c.image.id)} alt={c.image.alt} width={480} height={260}/>}<div><small>{c.type==="category"?"زیردسته":c.type==="article"?"مقاله":"صفحه"}</small><h3>{c.name}</h3>{c.summary&&<p>{c.summary}</p>}<span>مشاهده ←</span></div></Link>)}</div></section>}
 {contact&&<section className="v4-content-section v4-location-section" id="store-location"><div className="container"><Heading title={"آدرس و شماره تماس "+s.siteName} eyebrow="مراجعه حضوری" inner/><div className="v4-location-grid"><div className="v4-location-details"><div className="v4-location-card"><span className="v4-location-icon"><Icon name="phone" size={23}/></span><div><h3>تلفن واحد فروش</h3><a href={phoneHref(s.salesPhone)} dir="ltr" className="v4-contact-tel">{s.salesPhone}</a></div></div><div className="v4-location-card"><span className="v4-location-icon"><Icon name="grid" size={23}/></span><div><h3>آدرس فروشگاه</h3><address>{s.address}</address>{s.email&&<a href={"mailto:"+s.email}>{s.email}</a>}</div></div>{s.mapUrl&&<a className="button button-gold v4-route-button" href={s.mapUrl} target="_blank" rel="noopener noreferrer">مسیریابی به فروشگاه <Icon name="external" size={18}/></a>}</div>{s.address&&s.mapUrl&&<div className="v4-location-map"><iframe title="موقعیت فروشگاه روی نقشه گوگل" src={"https://maps.google.com/maps?q="+encodeURIComponent(s.mapUrl==="https://maps.app.goo.gl/fDaBz9vXBcHYxNeQ6"&&s.address.includes("لاله‌زار")?"35.701032,51.424135":s.address)+"&z=17&output=embed"} loading="lazy" referrerPolicy="no-referrer-when-downgrade"/><div className="v4-map-caption"><span>موقعیت محدوده فروشگاه روی نقشه</span><a href={s.mapUrl} target="_blank" rel="noopener noreferrer">باز کردن نقشه <Icon name="external" size={16}/></a></div></div>}</div></div></section>}
 </main>{!preview&&<SiteFooter site={site}/>}</>;
}
