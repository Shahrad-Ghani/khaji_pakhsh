import Image from "next/image";
import Link from "next/link";
import {Icon} from "./Icon";
import {mediaUrl,phoneHref,type PublicSite,type MenuLink} from "@/server/public/contracts";
export function SiteFooter({site}:{site:PublicSite}){
 const {settings:s,footer}=site;
 const links=(x:MenuLink)=><div className="public-footer-link" key={x.id}><Link href={x.href}>{x.label}</Link>{x.children.map(links)}</div>;
 const group=footer.filter(x=>x.children.length),plain=footer.filter(x=>!x.children.length);
 return <footer className="footer"><div className="container footer-main">
 <div className="footer-about"><Link className="footer-brand" href="/">{s.logo&&<Image src={mediaUrl(s.logo)} alt={s.logoAlt} width={54} height={54}/>}<span>{s.siteName}<small>KHAJI ELECTRICAL</small></span></Link><p>{s.footerText}</p></div>
 <div className="footer-col"><h3>دسترسی سریع</h3>{plain.map(links)}</div>
 <div className="footer-col"><h3>گروه‌های اصلی</h3>{group.map(links)}</div>
 <div className="footer-col"><h3>ارتباط با ما</h3><p>{s.address}</p>{s.email&&<a href={"mailto:"+s.email}>{s.email}</a>}{s.salesPhone&&<a className="footer-phone-number" dir="ltr" href={phoneHref(s.salesPhone)}>{s.salesPhone}</a>}<a className="footer-contact" href={phoneHref(s.salesPhone)}>تماس با فروش <Icon name="arrow" size={16}/></a></div>
 </div><div className="container footer-bottom"><span>© {s.siteName}</span><span>Clean White & Gold <span className="gold-dot">✦</span></span></div></footer>;
}
