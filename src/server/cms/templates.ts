import type {Body,Block,PageType} from "./contracts";
const base=<T extends Block["type"]>(type:T)=>({id:type,type,schemaVersion:1 as const});
const pair=(title="",description="")=>({title,description});
const emptyDoc=()=>[{kind:"p" as const,runs:[{text:"",bold:false,italic:false,underline:false,link:""}]}];
const price=()=>({...base("price_table"),title:"لیست قیمت عمده محصولات"});
const cta=()=>({...base("contact_cta"),title:"برای خرید عمده آماده‌اید؟",description:"برای اطلاع از قیمت و هماهنگی سفارش با واحد فروش تماس بگیرید.",button:"ارتباط با واحد فروش"});
const pageHero=()=>({...base("page_hero"),lead:"",cta:"تماس با فروش"});
const editorial=()=>({...base("editorial"),title:"توضیحات و نکات خرید",document:emptyDoc()});
const faq=(n:number)=>({...base("faq"),title:"سؤالات متداول",items:Array.from({length:n},()=>({question:"",answer:""}))});
export function initialBody(type:PageType,title:string,slug:string,category:string|null,parent:string|null,scope:{category?:string;brand?:string}={}):Body{
 let blocks:Block[]=[];
 if(type==="home")blocks=[
 {...base("hero_slider"),slides:[
 {overline:"خاجی پخش | فروش عمده تجهیزات برق",title:"تأمین قطعات الکتریکی",highlight:"به‌صورت عمده",description:"برای فروشگاه‌ها، پروژه‌های ساختمانی و خریداران عمده؛ با امکان بررسی کالا و استعلام قیمت و موجودی.",primaryLabel:"استعلام قیمت و موجودی",secondaryLabel:"مشاهده دسته‌بندی‌ها"},
 {overline:"خاجی پخش | پیشنهادهای ویژه خرید عمده",title:"دوشنبه‌های ویژه",highlight:"با قیمت خرید استثنایی",description:"فرصتی برای بررسی شرایط ویژه خرید عمده و مرور لیست قیمت محصولات.",primaryLabel:"مشاهده لیست قیمت",secondaryLabel:"تماس با فروش"},
 {overline:"خاجی پخش | تأمین تجهیزات الکتریکی",title:"تأمین قطعات الکتریکی",highlight:"با بالاترین کیفیت",description:"برای تأمین نیاز پروژه‌ها و خرید عمده، با امکان بررسی گروه‌های مختلف کالای برق و برندها.",primaryLabel:"مشاهده محصولات",secondaryLabel:"آشنایی با برندها"}]},
 {...base("category_brand_cards"),title:"دسته‌بندی‌ها و برندها",description:"گروه کالایی موردنظر را انتخاب کنید و لوگوهای برندهای مرتبط را در همان کارت ببینید.",cards:Array.from({length:8},()=>({category:null,brands:Array(6).fill(null)}))},
 price(),
 {...base("why_khaji"),title:"چرا خاجی پخش؟",description:"مسیر ساده‌تر بررسی کالا و تماس با فروش.",items:[pair("دسته‌بندی تخصصی","دسترسی به گروه‌های اصلی کالای برق"),pair("بررسی برندهای متنوع","انتخاب محصولات از برندهای شناخته‌شده"),pair("نمایش منظم لیست قیمت","مشاهده لیست قیمت در یک جدول روشن"),pair("ارتباط مستقیم با فروش","هماهنگی سفارش عمده")]},
 {...base("how_to_order"),title:"از انتخاب محصول تا تماس با فروش",description:"مسیر خرید عمده",items:[pair("انتخاب محصول","انتخاب دسته و برند"),pair("بررسی لیست قیمت","مرور قیمت‌های جاری"),pair("تماس و هماهنگی","هماهنگی با فروش")]},
 {...faq(5),items:[{question:"چطور برای خرید عمده اقدام کنم؟",answer:"با واحد فروش تماس بگیرید."},{question:"قیمت‌ها به‌روز هستند؟",answer:"قیمت را از جدول و واحد فروش بررسی کنید."},{question:"آیا تمام محصولات به‌صورت عمده عرضه می‌شوند؟",answer:"شرایط تأمین را از فروش استعلام کنید."},{question:"آیا امکان دریافت لیست قیمت وجود دارد؟",answer:"جدول قیمت را مشاهده کنید."},{question:"شرایط ارسال سفارش‌ها چگونه است؟",answer:"با واحد فروش هماهنگ کنید."}]},cta()];
 else if(type==="category")blocks=[pageHero(),price(),{...base("video"),title:"ویدئوی معرفی محصولات",aparatId:""},editorial(),faq(3),{...base("related_categories"),title:"دسته‌بندی‌های مرتبط",categories:[null,null,null]},cta()];
 else if(type==="brand")blocks=[pageHero(),price(),editorial()];
 else if(type==="contact")blocks=[{...pageHero(),lead:"خاجی پخش بر فروش عمده تجهیزات الکتریکی تمرکز دارد."},{...base("contact_benefits"),title:"فروش عمده و ارتباط با مشتریان",items:[pair("تنوع گروه‌های کالایی"),pair("ارتباط مستقیم و مشاوره خرید"),pair("هماهنگی ارسال سفارش"),pair("خرید عمده و حضوری")]},cta()];
 else blocks=[{...base("text"),id:"text-1",document:emptyDoc()}];
 return {title,h1:"",slug,category,parent,blocks,media:{},filters:Object.fromEntries(blocks.filter(b=>b.type==="price_table").map(b=>[b.id,{category:scope.category??null,brand:scope.brand??null,descendants:!!scope.category}]))};
}
