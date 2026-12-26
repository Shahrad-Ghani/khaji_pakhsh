import type { Kind } from "@/server/catalog/contracts";
export type Field = "name"|"nameEn"|"slug"|"sortOrder"|"parentId"|"mediaId"|"alt";
export type Feedback = {message:string;fields:Partial<Record<Field,string>>};
const fields:readonly Field[]=["name","nameEn","slug","sortOrder","parentId","mediaId","alt"];
const general:Record<string,string>={
  UNAUTHENTICATED:"نشست شما پایان یافته است. دوباره وارد پنل شوید.",FORBIDDEN:"مجوز این عملیات را ندارید. با مدیر سامانه تماس بگیرید.",NOT_FOUND:"این رکورد دیگر وجود ندارد. فهرست را تازه‌سازی کنید.",
  CONFLICT:"ذخیره یا حذف به دلیل تعارض با اطلاعات فعلی انجام نشد. فهرست را تازه‌سازی کنید و دوباره وضعیت رکورد را بررسی کنید.",RETRYABLE_CONFLICT:"عملیات هم‌زمان دیگری در حال انجام است. پس از تازه‌سازی دوباره تلاش کنید.",VALIDATION_FAILED:"اطلاعات فرم معتبر نیست. موارد مشخص‌شده را اصلاح کنید.",PAYLOAD_TOO_LARGE:"حجم اطلاعات بیش از حد مجاز است. متن‌های طولانی را کوتاه کنید.",BAD_REQUEST:"درخواست معتبر نیست. صفحه را تازه‌سازی کنید.",UNSUPPORTED_MEDIA_TYPE:"درخواست با قالب مجاز ارسال نشده است. صفحه را تازه‌سازی کنید.",INTERNAL:"خطای داخلی رخ داد. وضعیت رکورد را پس از تازه‌سازی بررسی کنید و سپس دوباره تلاش کنید.",NETWORK:"ارتباط با سرور برقرار نشد. وضعیت رکورد را پس از تازه‌سازی بررسی کنید و سپس دوباره تلاش کنید."
};
const reasons:Record<string,string>={
  slug_taken:"این مسیر از قبل ثبت شده است. Slug دیگری برای همین بخش انتخاب کنید.",slug_redirect_reserved:"این مسیر برای تغییرمسیر (Redirect) رزرو شده است. Slug دیگری انتخاب کنید.",
  parent_self:"یک دسته نمی‌تواند والد خودش باشد. دسته دیگری انتخاب کنید.",parent_cycle:"دسته انتخابی از زیرمجموعه‌های این دسته است و انتخاب آن چرخه ایجاد می‌کند. والد دیگری انتخاب کنید یا والد را حذف کنید.",parent_missing:"دسته والد انتخاب‌شده دیگر وجود ندارد. دوباره والد را انتخاب کنید.",
  media_unavailable:"تصویر انتخاب‌شده دیگر موجود نیست یا نوع فایل آن برای تصویر مجاز نیست. تصویر دیگری انتخاب کنید.",
  stale_version:"این رکورد بعد از باز شدن فرم تغییر کرده است. فرم را ببندید، فهرست را تازه‌سازی کنید و آخرین نسخه را دوباره باز کنید.",status_locked:"وضعیت فعلی این رکورد اجازه ویرایش نمی‌دهد. فهرست را تازه‌سازی کنید.",
  delete_protected:"این رکورد قبلاً منتشر شده یا دارای نسخه محتوایی است. حذف مستقیم آن از بخش کاتالوگ مجاز نیست.",delete_redirect:"مسیر این رکورد در Redirect استفاده شده است. حذف مستقیم مجاز نیست؛ ابتدا وابستگی مسیر را در بخش سئو بررسی کنید.",
  delete_children:"این دسته دارای زیردسته است. ابتدا والد زیردسته‌ها را تغییر دهید یا در صورت مجاز بودن آن‌ها را حذف کنید.",delete_products:"این رکورد در یک یا چند محصول استفاده شده است. ابتدا ارتباط محصولات با آن را در مدیریت محصولات اصلاح کنید.",
  delete_filters:"این رکورد در فیلترهای صفحه‌ساز استفاده می‌شود. ابتدا وابستگی فیلترها را در مدیریت صفحات بررسی کنید.",delete_imports:"این رکورد در تنظیمات ورود گروهی استفاده می‌شود. ابتدا وابستگی آن را بررسی کنید.",delete_attributes:"این دسته دارای ویژگی‌های وابسته است. ابتدا وابستگی ویژگی‌ها را بررسی کنید.",delete_pages:"این رکورد در یک صفحه یا نسخه محتوایی استفاده می‌شود. ابتدا وابستگی صفحات را بررسی کنید.",delete_navigation:"این رکورد در منوی سایت استفاده می‌شود. ابتدا وابستگی منو را بررسی کنید.",delete_price_lists:"این رکورد در یک لیست قیمت استفاده می‌شود. ابتدا وابستگی لیست قیمت را بررسی کنید.",delete_referenced:"این رکورد به اطلاعات دیگری در سایت وابسته است. تا زمانی که وابستگی‌ها برطرف نشده‌اند، حذف آن مجاز نیست."
};
function validation(field:Field,code:string,kind:Kind):string {
  switch(field){
    case "name":return code==="too_big"?"نام باید حداکثر ۱۸۰ نویسه باشد.":code==="too_small"?"نام را وارد کنید.":"نام معتبر وارد کنید؛ نویسه‌های کنترلی مجاز نیستند.";
    case "nameEn":return code==="too_big"?"نام انگلیسی باید حداکثر ۱۸۰ نویسه باشد.":"نام انگلیسی معتبر وارد کنید یا آن را خالی بگذارید.";
    case "slug":return code==="too_small"?"Slug را وارد کنید یا از گزینه پیشنهاد از نام استفاده کنید.":code==="too_big"?"Slug باید حداکثر ۱۲۰ نویسه باشد.":"Slug را با حروف فارسی یا انگلیسی، اعداد 0 تا 9 و خط تیره تکی بنویسید؛ /، فاصله، ? و # مجاز نیستند. مثال: wire-cable";
    case "sortOrder":return "ترتیب نمایش باید عدد صحیح بین ۰ تا ۲۱۴۷۴۸۳۶۴۷ باشد.";
    case "parentId":return "دسته والد معتبر انتخاب کنید یا انتخاب والد را حذف کنید.";
    case "mediaId":return kind==="categories"?"تصویر کارت معتبر انتخاب کنید یا انتخاب تصویر را حذف کنید.":"لوگوی معتبر انتخاب کنید یا انتخاب لوگو را حذف کنید.";
    case "alt":return code==="too_big"?"متن جایگزین باید حداکثر ۳۵۰ نویسه باشد.":"برای تصویر انتخاب‌شده متن جایگزین وارد کنید؛ اگر تصویر ندارید این فیلد باید خالی باشد.";
  }
}
const own=(record:Record<string,string>,key:unknown)=>typeof key==="string"&&Object.prototype.hasOwnProperty.call(record,key)?record[key]:undefined;
/** Only recognize controlled codes; never present raw server messages, SQL or values. */
export function catalogFeedback(kind:Kind,code:unknown,issues:unknown):Feedback {
  const result:Feedback={message:own(general,code)??"عملیات انجام نشد. دوباره وضعیت را بررسی کنید.",fields:{}};
  if(!Array.isArray(issues)||!(code==="CONFLICT"||code==="VALIDATION_FAILED"))return result;
  let other:string|undefined;
  for(const entry of issues.slice(0,20)){
    if(!entry||typeof entry!=="object")continue;
    const {path,code:issueCode}=entry as {path?:unknown;code?:unknown};
    const reason=code==="CONFLICT"?own(reasons,issueCode):undefined;
    if(fields.includes(path as Field)){
      const field=path as Field;
      if(!result.fields[field])result.fields[field]=reason??(code==="VALIDATION_FAILED"?validation(field,String(issueCode),kind):"این مقدار با وضعیت فعلی رکورد سازگار نیست. آن را بررسی کنید.");
    }else if(reason)other=reason;
  }
  if(other)result.message=other;
  else if(Object.keys(result.fields).length)result.message="ذخیره انجام نشد. خطاهای مشخص‌شده در فرم را اصلاح کنید.";
  return result;
}
