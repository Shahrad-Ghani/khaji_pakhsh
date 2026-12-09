# KHAJI PAKHSH --- DATABASE SCHEMA V1.2

## Dynamic Pricing & Controlled CMS

  مشخصه              مقدار
  ------------------ -----------------------------------------------
  پروژه              خاجی پخش (KHAJI PAKHSH)
  سند                Database Schema V1.2
  عنوان معماری       Dynamic Pricing & Controlled CMS
  وضعیت سند          طراحی نهایی‌شده؛ هنوز پیاده‌سازی نشده
  شاخه مبنا          `feature/backend-v1`
  Commit مبنا        `4e5527d84f4743f8e15e44eb7da807fdbf0006a7`
  نسخه Schema مبنا   V1.1
  تاریخ              ۹ دسامبر ۲۰۲۶
  مقصد اجرا          PostgreSQL + Drizzle ORM + Next.js App Router
  محل استقرار هدف    VPS + Docker

> **وضعیت اجرایی:** این سند مشخصات طراحی و برنامه Migration است. در زمان
> تهیه سند، تغییرات V1.2 هنوز در Drizzle Schema، SQL Migration یا
> دیتابیس اعمال نشده‌اند. این سند به‌هیچ‌وجه دستور اجرای مستقیم SQL روی
> دیتابیس اصلی نیست.

------------------------------------------------------------------------

# 1. هدف و دامنه

هدف Schema V1.2 تکمیل مدل داده برای دو قابلیت اصلی است:

1.  **Dynamic Pricing:** تمام جدول‌های قیمت در صفحات عمومی، قیمت جاری
    محصول را مستقیماً از دیتابیس بخوانند؛ بدون ذخیره Snapshot قیمت داخل
    Revision صفحه و بدون نیاز به انتشار مجدد صفحه پس از تغییر قیمت.
2.  **Controlled CMS:** مدیریت محتوای صفحات با Revision و Publish، بدون
    آزاد گذاشتن Layout و Design سایت. Home و صفحات
    Category/Brand/Contact قالب ثابت دارند؛ صفحات جدید از سه نوع بلوک
    Text، Image و Price Table استفاده می‌کنند.

این نسخه همچنین موارد زیر را پوشش می‌دهد:

-   کنترل فعال/غیرفعال بودن محصول؛
-   نمایش کالای فعال بدون قیمت با عبارت «استعلام قیمت»؛
-   فیلتر جدول قیمت فقط بر اساس دسته و برند، بدون انتخاب دستی Product
    ID؛
-   ثبت قیمت اولیه در زمان ایجاد محصول، با Permission مستقل؛
-   تغییر فوری اطلاعات کاتالوگ محصول؛
-   تفکیک داده کاتالوگ Category/Brand از محتوای صفحه آن‌ها؛
-   به‌روزرسانی صفحه باز فقط با Refresh یا Navigation؛
-   ایجاد گروهی کالا و به‌روزرسانی گروهی قیمت با دو Workflow مجزا؛
-   تعیین واحد فروش مستقل برای هر ردیف در Product Create Import، با واحد پیش‌فرض Batch صرفاً به‌عنوان جایگزین؛
-   حفظ Authentication، Session، SEO Guard، Audit و Migrationهای قبلی.

## 1.1 خارج از دامنه

موارد زیر جزو هدف این نسخه نیستند:

-   ساخت صفحه مستقل و عمومی برای هر Product؛
-   ذخیره قیمت ثابت یا Snapshot قیمت داخل Page Revision؛
-   انتخاب دستی فهرست Product IDها برای هر جدول قیمت؛
-   WebSocket، Polling یا Push برای تغییر خودکار قیمت در صفحه باز؛
-   Page Builder آزاد، Drag & Drop سکشن‌های Home یا ویرایش CSS/JavaScript
    توسط مدیر؛
-   تغییر Stack، بازطراحی Frontend یا تغییر Baseline مصوب؛
-   حذف فیزیکی جدول‌های Legacy قیمت؛
-   بازنویسی Migrationهای تاریخی؛
-   تغییر ساختار Better Auth یا Session در این نسخه.

------------------------------------------------------------------------

# 2. مرجع Repository و وضعیت مبنا

  --------------------------------------------------------------------------------
  مورد                                مقدار
  ----------------------------------- --------------------------------------------
  Repository                          `Shahrad-Ghani/khaji_pakhsh`

  Backend branch                      `feature/backend-v1`

  Backend HEAD                        `4e5527d84f4743f8e15e44eb7da807fdbf0006a7`

  Frontend baseline                   `feat/production-v1-hero-inquiry`

  Frontend baseline commit            `1dc964de2c85f3a9d234b333dcd34e970c8db7f2`

  Database                            PostgreSQL 16

  ORM                                 Drizzle ORM

  Runtime                             Node.js / Next.js App Router

  Migrations موجود                    `0000` تا `0005`

  Schema فعلی                         ۳۴ جدول؛ پس از Auth

  Roles فعلی                          ۵

  Permissions فعلی                    ۲۳
  --------------------------------------------------------------------------------

**قواعد ادامه توسعه:**

-   توسعه Backend روی `feature/backend-v1` ادامه پیدا کند.
-   Frontend baseline مصوب تغییر نکند.
-   `main` یا شاخه‌های جایگزین بدون دستور صریح انتخاب نشوند.
-   Migrationهای `0000` تا `0005` بازنویسی نشوند.
-   قبل از هر تغییر دیتابیس، وضعیت Git، دیتابیس مقصد، Backup و Migration
    Journal بررسی شود.
-   مقادیر `.env`، Password، Token و Connection String در گزارش یا خروجی
    ترمینال چاپ نشوند.

## 2.1 فایل‌های اصلی Schema

-   `src/db/schema/catalog.ts`
-   `src/db/schema/content.ts`
-   `src/db/schema/cms.ts`
-   `src/db/schema/pricing.ts`
-   `src/db/schema/admin.ts`
-   `src/db/schema/media.ts`
-   `src/db/schema/seo.ts`
-   `src/db/relations.ts`
-   `drizzle/migrations/`
-   `drizzle/migrations/meta/_journal.json`

------------------------------------------------------------------------

# 3. تصمیمات قطعی D1 تا D7

این هفت تصمیم، مبنای الزام‌آور طراحی هستند و نباید در پیاده‌سازی دوباره
باز شوند، مگر اینکه کاربر صریحاً تصمیم جدیدی اعلام کند.

  ------------------------------------------------------------------------------------
  شناسه                   تصمیم نهایی             الزام Schema / Backend
  ----------------------- ----------------------- ------------------------------------
  D1                      محصول جدید غیرفعال      `products.is_active DEFAULT FALSE`
                          ایجاد شود               

  D2                      کالای بدون قیمت نمایش   `LEFT JOIN` و عبارت «استعلام قیمت»
                          داده شود                

  D3                      انتخاب دستی محصولات در  فقط فیلتر Category و Brand؛ بدون
                          جدول وجود نداشته باشد   Selected Product IDs

  D4                      مدیر محصول بتواند فقط   Permission مستقل
                          قیمت اولیه را ثبت کند   `prices.create_initial`

  D5                      تغییر اطلاعات محصول     کاتالوگ زنده؛ بدون Publish صفحه
                          فعال فوری باشد          

  D6                      اطلاعات عمومی           داده کاتالوگ فوری؛ محتوای Editorial
                          Category/Brand از       با Revision و Publish
                          محتوای صفحه تفکیک شود   

  D7                      صفحه باز فقط با         بدون WebSocket و Polling
                          Refresh/Navigation      
                          به‌روز شود               
  ------------------------------------------------------------------------------------

## 3.1 پیامدهای مهم این تصمیمات

1.  Product، Price و Taxonomy داده‌های کاتالوگ‌اند؛ Page Revision منبع
    قیمت نیست.
2.  قیمت در لحظه Query از `product_prices` خوانده می‌شود.
3.  تغییر متن، تصویر یا فیلتر یک صفحه نیازمند Publish است.
4.  تغییر قیمت یا اطلاعات کاتالوگ نیازمند Publish صفحه نیست.
5.  `is_active` مستقل از `content_items.status` است.
6.  Active بودن Product به‌تنهایی به معنی مجاز بودن آن برای نمایش در
    جست‌وجوی عمومی نیست؛ جست‌وجو باید به محدوده انتشار و فیلترهای صفحات
    مجاز محدود باشد.
7.  فیلترهای Published در Server اعمال می‌شوند؛ فیلتر بازدیدکننده فقط
    می‌تواند مجموعه مجاز را محدودتر کند.

------------------------------------------------------------------------

# 4. اصول معماری داده

## 4.1 منبع حقیقت

  -------------------------------------------------------------------------
  داده                                منبع حقیقت
  ----------------------------------- -------------------------------------
  هویت و URL جاری محتوای عمومی        `content_items`

  قالب صفحه                           `pages`

  متن، تصاویر و ساختار محتوایی هر     `page_revisions`
  نسخه                                

  رسانه‌های استفاده‌شده در Revision     `page_revision_media`

  اطلاعات پایه Category               `categories`

  اطلاعات پایه Brand                  `brands`

  اطلاعات Product                     `products`

  عضویت چندگانه Product در Category   `product_categories`

  قیمت جاری Product                   `product_prices`

  تاریخچه قیمت                        `price_history`

  محدوده فیلتر هر بلوک Price Table    `page_revision_price_table_filters`

  تنظیمات عمومی سایت                  `site_settings`

  Redirectهای URL                     `seo_redirects`

  سوابق عملیات مدیریتی                `audit_logs`
  -------------------------------------------------------------------------

## 4.2 تفکیک کاتالوگ و CMS

-   اطلاعات هویتی و کاتالوگی Category و Brand در جدول‌های مربوط به خودشان
    باقی می‌ماند.
-   توضیحات Editorial، محتوای صفحه، FAQ، تصاویر محتوایی و Metadata
    نسخه‌بندی‌شده در CMS نگهداری می‌شوند.
-   نام Category و Brand که بخشی از هویت کاتالوگ است، از فیلدهای اصلی
    Category/Brand خوانده می‌شود.
-   تغییر نام یا تصویر کاتالوگی طبق D6 فوری است.
-   تغییر توضیحات و محتوای Editorial فقط بعد از Publish قابل مشاهده
    عمومی است.
-   فیلدهای Description قدیمی حذف نمی‌شوند؛ ابتدا به Revision اولیه منتقل
    و پس از اعتبارسنجی از مسیر خواندن عمومی خارج می‌شوند.

------------------------------------------------------------------------

# 5. ERD سطح بالا

``` mermaid
erDiagram
    CONTENT_ITEMS ||--o| PAGES : identity
    PAGES ||--o{ PAGE_REVISIONS : versions

    PAGE_REVISIONS ||--o{ PAGE_REVISION_MEDIA : media
    PAGE_REVISIONS ||--o{ PAGE_REVISION_PRICE_TABLE_FILTERS : price_config

    CATEGORIES ||--o{ PAGE_REVISIONS : editorial_category
    PAGES ||--o{ PAGE_REVISIONS : parent_page

    CATEGORIES ||--o{ PAGE_REVISION_PRICE_TABLE_FILTERS : category_filter
    BRANDS ||--o{ PAGE_REVISION_PRICE_TABLE_FILTERS : brand_filter

    PRODUCTS ||--o| PRODUCT_PRICES : current_price
    PRODUCTS ||--o{ PRICE_HISTORY : history
    PRODUCTS ||--o{ PRODUCT_CATEGORIES : classification
    CATEGORIES ||--o{ PRODUCT_CATEGORIES : classification

    PRICE_IMPORT_BATCHES ||--o{ PRICE_IMPORT_ROWS : rows
    PRODUCTS ||--o{ PRICE_IMPORT_ROWS : resolved_product
```

## 5.1 تعداد جداول

-   تعداد فعلی: ۳۴ جدول.
-   جدول جدید طراحی‌شده: `page_revision_price_table_filters`.
-   تعداد هدف پس از Migration: ۳۵ جدول.
-   هیچ جدول موجودی در V1.2 حذف نمی‌شود.

این تعداد هدف طراحی است و باید با Inventory واقعی Schema و دیتابیس پیش
از Migration تطبیق داده شود.

------------------------------------------------------------------------

# 6. تغییرات Schema --- Catalog

## 6.1 جدول `products`

### ستون جدید

  -----------------------------------------------------------------------
  Column            Type              Default           توضیح
  ----------------- ----------------- ----------------- -----------------
  `is_active`       BOOLEAN           `FALSE`           مجوز حضور محصول
                                                        در جدول‌های قیمت
                                                        عمومی

  -----------------------------------------------------------------------

### قواعد

1.  Product جدید به‌صورت پیش‌فرض غیرفعال ایجاد می‌شود.
2.  فعال‌سازی و غیرفعال‌سازی با Permission موجود `products.write` انجام
    می‌شود.
3.  غیرفعال‌سازی در Queryهای عمومی فوراً اثر می‌گذارد.
4.  Product غیرفعال در Price Table نمایش داده نمی‌شود.
5.  تغییر Name، Category، Brand و Sale Unit در Product فعال بلافاصله در
    جدول‌های منطبق منعکس می‌شود.
6.  Active بودن از وضعیت Content Identity مستقل است.
7.  Product همچنان می‌تواند `content_item_id` داخلی خود را داشته باشد؛
    این Identity نباید به صفحه عمومی مستقل Product تبدیل شود.
8.  مسیر داخلی Product نباید در Sitemap، Public Search یا Public API نشت
    کند.

### Backfill

تمام محصولات موجود ابتدا `is_active = FALSE` می‌گیرند. پس از تهیه
Inventory و تأیید فهرست محصولات مجاز، فقط محصولات تأییدشده فعال می‌شوند.

هیچ محصول قدیمی صرفاً به دلیل Published بودن Content Identity به‌صورت
خودکار فعال نمی‌شود.

### Indexهای پیشنهادی

-   Partial Index برای محصولات فعال بر اساس `primary_category_id`.
-   Partial Index برای محصولات فعال بر اساس `brand_id`.
-   در صورت نیاز و پس از بررسی Query Plan، Index ترکیبی متناسب با Query
    نهایی.

نمونه مفهومی:

``` sql
CREATE INDEX products_active_primary_category_ix
ON products (primary_category_id)
WHERE is_active = TRUE;

CREATE INDEX products_active_brand_ix
ON products (brand_id)
WHERE is_active = TRUE;
```

نام Indexها پیشنهادی است؛ قبل از ایجاد، نام‌گذاری فعلی Repository بررسی
شود.

## 6.2 جدول `product_prices`

بدون تغییر ساختاری.

قواعد موجود حفظ می‌شوند:

-   حداکثر یک قیمت جاری برای هر Product.
-   `amount_toman` از نوع BIGINT و بزرگ‌تر از صفر.
-   نبود رکورد قیمت به معنی «استعلام قیمت» است.
-   مبلغ صفر جایگزین نبود قیمت نمی‌شود.

## 6.3 جدول `price_history`

بدون تغییر ساختاری در این طراحی.

قواعد:

-   تاریخچه Append-only است.
-   تغییر قیمت جاری و درج History باید در یک Transaction انجام شوند.
-   Rollback قیمت یک عملیات جدید است؛ تاریخچه قبلی حذف یا ویرایش نمی‌شود.
-   قیمت اولیه با `old_amount = NULL` و `new_amount > 0` ثبت می‌شود.
-   عملیات Excel به Batch مربوطه متصل می‌شود.
-   Clear قیمت نیز باید در History ثبت شود.
-   Actor، زمان، منبع و مقادیر قبلی/جدید ثبت شوند.

وجود جدول History به‌تنهایی تضمین ثبت خودکار نیست؛ Service باید درج
تاریخچه را به‌صورت صریح و اتمیک انجام دهد.

------------------------------------------------------------------------

# 7. تغییرات Schema --- CMS

## 7.1 جدول `pages`

در Schema فعلی، Page Envelope عمدتاً برای `content_type = page` استفاده
می‌شود.

در V1.2 باید برای Category و Brand نیز قابل استفاده باشد، بدون اینکه
Content Identity جدید و تکراری ایجاد شود.

### انواع مورد پشتیبانی

  `content_items.content_type`   `pages.page_type`
  ------------------------------ -------------------
  `page`                         `home`
  `page`                         `static`
  `page`                         `landing`
  `page`                         `article`
  `page`                         `contact`
  `category`                     `category`
  `brand`                        `brand`

این جدول باید Constraint سازگاری میان `content_type` و `page_type` داشته
باشد.

### قواعد

-   Home یکتا باقی می‌ماند.
-   Category و Brand از همان Content Identity موجود استفاده می‌کنند.
-   Product و Price List وارد مسیر CMS عمومی نمی‌شوند.
-   Constraint مربوط به تنها یک Home حفظ می‌شود.
-   صفحات قدیمی بدون ایجاد Canonical Duplicate به Page Envelope متصل
    می‌شوند.

## 7.2 جدول `page_revisions`

ستون‌های جدید پیشنهادی:

  Column                     Type          Default   کاربرد
  -------------------------- ------------- --------- ----------------------
  `slug`                     TEXT NULL     NULL      Slug نسخه Draft
  `canonical_path`           TEXT NULL     NULL      مسیر کامل نسخه Draft
  `category_id`              BIGINT NULL   NULL      دسته موضوعی مقاله
  `parent_content_item_id`   BIGINT NULL   NULL      صفحه والد
  `schema_version`           SMALLINT      1         نسخه ساختار JSONB
  `lock_version`             INTEGER       1         کنترل ویرایش هم‌زمان
  `updated_at`               TIMESTAMPTZ   `now()`   زمان آخرین ویرایش

### روابط

-   `category_id` به `categories.id` متصل می‌شود.
-   `parent_content_item_id` به `pages.content_item_id` متصل می‌شود.
-   برای والد از هویت Page Envelope استفاده می‌شود؛ Product یا Price List
    نمی‌تواند والد یک صفحه CMS باشد.

### Constraintها

1.  Slug و Canonical Path باید با هم NULL یا با هم مقدار داشته باشند.
2.  Slug باید با Guardrails فعلی URL سازگار باشد.
3.  Canonical Path باید با `/` شروع شود.
4.  Query String و Fragment و `//` در Canonical Path ممنوع‌اند.
5.  Revision منتشرشده باید Slug و Canonical Path معتبر داشته باشد.
6.  Revision نمی‌تواند والد خودش باشد.
7.  چرخه چندمرحله‌ای Parent ممنوع است.
8.  `schema_version`، `lock_version` و `revision_number` مثبت باشند.
9.  فقط یک Revision منتشرشده برای هر Page مجاز است.
10. Published Revision قابل ویرایش مستقیم نیست.
11. Archived Revision تغییرناپذیر است.

### Draft URL و Publish

-   Draft URL پیش از Publish نباید مسیر عمومی فعال را تغییر دهد.
-   Unique بودن Canonical Path در لحظه Publish در سطح کل Content
    Identity بررسی می‌شود.
-   Draft conflict باید در Preview گزارش شود؛ Draft نباید بی‌دلیل مسیر
    عمومی را رزرو کند.
-   تغییر URL موجود باید همراه Redirect در یک Transaction انجام شود.
-   تغییر Parent نباید به‌صورت Silent مسیر فرزندان را تغییر دهد.
-   مسیر فرزندان در صورت تغییر Parent نیازمند بررسی و تصمیم صریح است.

### کنترل هم‌زمانی

در ذخیره Draft از `lock_version` استفاده شود.

الگوی مفهومی:

``` sql
UPDATE page_revisions
SET
  blocks = $1,
  lock_version = lock_version + 1,
  updated_at = NOW()
WHERE id = $2
  AND lock_version = $3;
```

اگر هیچ رکوردی Update نشد، نسخه کاربر قدیمی است و API باید
`409 Conflict` برگرداند.

### Featured Image

Featured Image با Image Block و OG Image یکسان نیست.

-   Featured Image در Media Relation همان Revision با یک Block Key
    رزروشده مانند `featured` نگهداری شود.
-   OG Image از فیلد فعلی `og_image_media_id` استفاده کند.
-   در صورت نیاز می‌توان یک Media Asset را در چند محل استفاده کرد؛ Alt هر
    محل باید مطابق کاربرد همان محل باشد.

## 7.3 جدول `page_revision_media`

ساختار موجود حفظ می‌شود.

قواعد:

-   رسانه هر Revision از طریق `revision_id` ارجاع داده می‌شود.
-   `block_key` مشخص می‌کند رسانه مربوط به کدام بلوک یا جایگاه است.
-   Alt و Decorative بودن در محل استفاده کنترل می‌شوند.
-   تصویر Decorative باید Alt خالی داشته باشد.
-   رسانه Revisionهای قدیمی نباید با حذف یا ویرایش Revision جدید از دست
    برود.
-   حذف Media مورد استفاده در Revision باید مسدود شود.

برای جلوگیری از تکرار جایگاه، Unique Index بر اساس ترکیب Revision، Block
Key و ترتیب تصویر در نظر گرفته شود. نام دقیق ستون ترتیب باید با Schema
واقعی تطبیق داده شود؛ در این سند نام ستون موجود تغییر داده نشده است.

------------------------------------------------------------------------

# 8. جدول جدید `page_revision_price_table_filters`

**تنها جدول جدید الزامی در طراحی فعلی V1.2**

## 8.1 دلیل ایجاد

فیلترهای Category و Brand باید Foreign Key واقعی داشته باشند. ذخیره
شناسه‌ها فقط داخل JSONB امکان Referential Integrity مستقیم با جدول‌های
Category و Brand را فراهم نمی‌کند.

بنابراین تنظیمات فیلتر هر Price Table در جدول رابطه‌ای مستقل نگهداری
می‌شوند.

## 8.2 ساختار پیشنهادی

  Column                  Type      Constraint
  ----------------------- --------- -------------------------
  `revision_id`           BIGINT    NOT NULL, FK
  `block_key`             TEXT      NOT NULL
  `category_id`           BIGINT    NULL, FK
  `brand_id`              BIGINT    NULL, FK
  `include_descendants`   BOOLEAN   NOT NULL, DEFAULT FALSE

Primary Key:

``` text
(revision_id, block_key)
```

Foreign Keys:

``` text
revision_id -> page_revisions.id
category_id -> categories.id
brand_id -> brands.id
```

برای حذف Category یا Brand ارجاع‌شده، رفتار `RESTRICT` استفاده شود؛ حذف
نباید فیلتر را ناخواسته به حالت نمایش همه محصولات تبدیل کند.

## 8.3 قواعد

-   `block_key` خالی نباشد.
-   اگر `category_id` برابر NULL باشد، `include_descendants` باید FALSE
    باشد.
-   NULL بودن هم‌زمان Category و Brand مجاز است و معنی آن جدول کامل
    محصولات واجد شرایط است.
-   Category و Brand در صورت وجود هم‌زمان با AND ترکیب می‌شوند.
-   هیچ ستون `selected_product_ids` یا فهرست انتخاب دستی محصول وجود
    ندارد.
-   `block_key` باید به یک بلوک واقعی از نوع `price_table` در JSONB همان
    Revision اشاره کند.
-   اعتبارسنجی تطابق Block Key و JSONB در Service و در صورت نیاز Trigger
    انجام شود.

Indexهای پیشنهادی:

``` text
page_revision_price_table_filters_category_ix
page_revision_price_table_filters_brand_ix
```

------------------------------------------------------------------------

# 9. قرارداد JSONB و Page Builder

## 9.1 صفحات جدید

صفحات جدید از سه نوع بلوک استفاده می‌کنند:

1.  `text`
2.  `image`
3.  `price_table`

تعداد هر نوع محدود به یک بلوک نیست؛ یک Page می‌تواند چند بلوک متن، تصویر
یا جدول قیمت داشته باشد.

نمونه مفهومی:

``` json
[
  {
    "id": "b-01",
    "type": "text",
    "schemaVersion": 1,
    "document": {}
  },
  {
    "id": "b-02",
    "type": "image",
    "schemaVersion": 1,
    "mediaKey": "b-02"
  },
  {
    "id": "b-03",
    "type": "price_table",
    "schemaVersion": 1
  }
]
```

این نمونه قرارداد مفهومی است؛ Schema دقیق Rich Text و نام فیلدهای نهایی
باید هنگام پیاده‌سازی Zod و Editor تثبیت شود.

### Text

-   محتوای ساختاریافته Rich Text.
-   پشتیبانی از Heading، Paragraph، Bold، Italic، Underline، List و Link
    در محدوده مجاز.
-   H1 صفحه از قالب صفحه تعیین می‌شود؛ ایجاد H1 تکراری در متن باید
    اعتبارسنجی شود.
-   HTML و JavaScript آزاد پذیرفته نمی‌شود.
-   Renderer فقط Nodeهای مجاز را به HTML تبدیل می‌کند.

### Image

-   انتخاب از Media Library یا Upload.
-   Preview.
-   Alt در محل استفاده.
-   Caption در صورت نیاز.
-   کنترل MIME واقعی، حجم و نوع فایل.
-   حذف Media ارجاع‌شده ممنوع است.

### Price Table

-   فقط تنظیم Filter دارد.
-   مبلغ در JSONB ذخیره نمی‌شود.
-   Category و Brand از جدول `page_revision_price_table_filters` خوانده
    می‌شوند.
-   قیمت از `product_prices` خوانده می‌شود.
-   Price Table عمومی از Shared Service و Renderer یکسان استفاده می‌کند.

## 9.2 Home با قالب قفل‌شده

Home از همان `page_revisions.blocks` استفاده می‌کند، اما سکشن‌ها آزاد
نیستند.

ترتیب ثابت:

1.  `hero_slider`
2.  `category_brand_cards`
3.  `price_table`
4.  `why_khaji`
5.  `how_to_order`
6.  `faq`
7.  `contact_cta`

قواعد:

-   Layout، CSS، ترتیب و نوع سکشن‌ها از کد تعیین می‌شوند.
-   مدیر نمی‌تواند سکشن دلخواه اضافه یا حذف کند.
-   Drag & Drop سکشن‌ها وجود ندارد.
-   تعداد و ترتیب آیتم‌های داخل سکشن مطابق ساختار فعلی حفظ می‌شود؛ تغییر
    تعداد آیتم‌ها نیازمند سیاست جداگانه است.
-   Category/Brandهای انتخابی در کارت‌ها با شناسه پایدار ثبت می‌شوند، نه
    صرفاً نام یا Slug.
-   قیمت جدول Home همیشه از دیتابیس خوانده می‌شود.
-   Header و Footer از Navigation و Settings تغذیه می‌شوند و جزو Layout
    Editor Home نیستند.

## 9.3 Category، Brand و Contact

این صفحات قالب اختصاصی و ثابت دارند.

  -----------------------------------------------------------------------
  Page Type               داده کاتالوگ            محتوای Revision
  ----------------------- ----------------------- -----------------------
  Category                عنوان، والد، ترتیب،     توضیحات، Hero محتوایی،
                          تصویر کارت و Alt        FAQ، ویدئو، CTA و
                                                  محتوای Editorial

  Brand                   نام فارسی/انگلیسی،      توضیحات، محتوای
                          لوگو، Alt و ترتیب       Editorial و بخش‌های مجاز
                                                  صفحه

  Contact                 Settings مشترک          معرفی، متن CTA و محتوای
                                                  مجاز صفحه
  -----------------------------------------------------------------------

جدول قیمت صفحه Category فیلتر پیش‌فرض Category دارد. جدول قیمت صفحه Brand
فیلتر پیش‌فرض Brand دارد.

سه بلوک آزاد مربوط به صفحات جدید مانند Article، Landing و Static است؛
این تصمیم به معنی حذف سکشن‌های طراحی‌شده Home یا صفحات
Category/Brand/Contact نیست.

------------------------------------------------------------------------

# 10. مالکیت داده Category و Brand

  ----------------------------------------------------------------------------
  داده                    منبع حقیقت                   رفتار عمومی
  ----------------------- ---------------------------- -----------------------
  عنوان Category          `categories.title`           فوری

  تصویر کارت Category     `categories.hero_media_id`   فوری

  Alt تصویر Category      فیلد Alt موجود در            فوری
                          `categories`                 

  والد و ترتیب Category   `categories`                 فوری

  نام فارسی Brand         `brands.name_fa`             فوری

  نام انگلیسی Brand       `brands.name_en`             فوری

  لوگوی Brand             `brands.logo_media_id`       فوری

  Alt لوگوی Brand         فیلد Alt موجود در `brands`   فوری

  توضیحات Category        Page Revision                بعد از Publish

  توضیحات Brand           Page Revision                بعد از Publish

  تصویر اختصاصی Hero صفحه `page_revision_media`        بعد از Publish

  SEO Title و Meta        Page Revision و سپس Content  بعد از Publish
                          Identity                     
  ----------------------------------------------------------------------------

### قواعد انتقال

-   Description قدیمی Category و Brand حذف نمی‌شود.
-   مقدار موجود در Revision اولیه Bootstrap می‌شود.
-   پس از بررسی برابری محتوا، Renderer عمومی از Revision می‌خواند.
-   عنوان کاتالوگی Category/Brand از فیلد اصلی خود می‌آید تا منبع حقیقت
    دوگانه ایجاد نشود.
-   تصویر کارت Category و Logo برند با تصویر محتوایی اختصاصی صفحه اشتباه
    گرفته نمی‌شوند.

------------------------------------------------------------------------

# 11. Dynamic Pricing --- قرارداد Backend

## 11.1 منبع واحد حقیقت

`products` + `product_prices` + `categories` + `brands` +
`product_categories` منبع زنده جدول قیمت هستند.

Page Revision فقط تعریف جدول و محدوده فیلتر را نگه می‌دارد.

هیچ `amount`، `priceSnapshot` یا مبلغ ثابت در JSONB مجاز نیست.

## 11.2 Query Scope

  Category   Brand   خروجی
  ---------- ------- --------------------------------
  NULL       NULL    تمام محصولات فعال و واجد شرایط
  مشخص       NULL    محصولات دسته انتخاب‌شده
  NULL       مشخص    محصولات برند انتخاب‌شده
  مشخص       مشخص    محصولات منطبق با هر دو شرط

قواعد:

-   Category و Brand با AND ترکیب می‌شوند.
-   Category اصلی و عضویت‌های اضافی `product_categories` در نظر گرفته
    می‌شوند.
-   `include_descendants = TRUE` زیردسته‌ها را نیز شامل می‌کند.
-   چرخه درخت Category باید مسدود باشد.
-   محصولی که از چند مسیر منطبق است فقط یک بار برگردانده شود.
-   ترتیب نمایش باید deterministic باشد.
-   عدم تطابق فیلتر باید Empty State بدهد؛ هرگز به‌صورت ناخواسته به نمایش
    همه محصولات fallback نشود.
-   فیلترهای Visitor فقط Scope مدیر را محدودتر می‌کنند.
-   Queryهای Public باید Server-enforced و Parameterized باشند.

## 11.3 محصول بدون قیمت

Query باید از `LEFT JOIN` میان Product و Current Price استفاده کند.

شرط اصلی نمایش:

``` sql
products.is_active = TRUE
```

اگر رکوردی در `product_prices` وجود نداشته باشد:

``` text
نمایش قیمت: استعلام قیمت
```

هیچ قیمت صفر یا فرضی در خروجی ثبت نمی‌شود.

واحد فروش Product نیز باید کنار قیمت نمایش داده شود.

## 11.4 رفتار تغییرات

  عملیات                              رفتار عمومی
  ----------------------------------- -------------------------------------
  تغییر قیمت و Commit موفق            قیمت جدید در درخواست بعدی
  Rollback تراکنش قیمت                بدون تغییر عمومی
  تغییر نام Product                   فوری
  تغییر Category/Brand/Unit Product   فوری
  فعال‌سازی Product                    فوری
  غیرفعال‌سازی Product                 حذف فوری از Price Table
  تغییر Filter در Draft               بدون تغییر عمومی
  Publish Filter جدید                 اعمال Filter جدید
  Restore Revision قدیمی              بازگشت متن و Filter، نه قیمت تاریخی
  تغییر قیمت پس از Restore            همچنان قیمت جاری

## 11.5 Cache و SSR

-   Price Table در سمت Server خوانده می‌شود.
-   مرورگر هرگز مستقیماً به PostgreSQL متصل نمی‌شود.
-   HTML اولیه باید شامل نام، واحد و قیمت یا عبارت استعلام باشد.
-   رندر جدول نباید به JavaScript برای نمایش محتوای اصلی وابسته باشد.
-   Routeهای دارای قیمت زنده باید از Static Export یا Build-time
    Snapshot استفاده نکنند.
-   در V1، Dynamic Rendering و Query تازه در درخواست مناسب‌ترین مبناست.
-   Cache و CDN باید طوری تنظیم و تست شوند که قیمت قدیمی بعد از Commit
    در درخواست بعدی نمایش داده نشود.
-   اطلاعات Admin و Preview خصوصی باید Cache عمومی نشوند.
-   بازدیدکننده صفحه باز برای دیدن قیمت جدید باید Refresh یا Navigation
    انجام دهد.
-   WebSocket و Polling در V1 پیاده‌سازی نمی‌شوند.

------------------------------------------------------------------------

# 12. Import --- ایجاد Product و به‌روزرسانی Price

دو Workflow مستقل وجود دارد.

## 12.1 جدول `price_import_batches`

فیلدهای پیشنهادی جدید:

  Column                  Type          توضیح
  ----------------------- ------------- ------------------------------------
  `import_type`           TEXT          `price_update` یا `product_create`
  `default_category_id`   BIGINT NULL   دسته مشترک فایل ایجاد کالا
  `default_brand_id`      BIGINT NULL   برند مشترک فایل
  `default_sale_unit`     TEXT NULL     واحد جایگزین فایل؛ فقط برای
                                        ردیف‌هایی که واحد مستقل ندارند

برای Batchهای موجود، Backfill:

``` text
import_type = price_update
```

قواعد:

-   `price_update` فقط قیمت محصولات موجود را تغییر می‌دهد.
-   `product_create` محصولات جدید ایجاد می‌کند.
-   در `product_create`، دسته مشترک Batch الزامی است.
-   برند مشترک Batch اختیاری است.
-   `default_sale_unit` اختیاری است و فقط نقش Fallback دارد؛ واحد هر ردیف
    در فایل Excel بر آن اولویت دارد.
-   اگر واحد ردیف خالی باشد، `default_sale_unit` استفاده می‌شود.
-   اگر واحد ردیف و `default_sale_unit` هر دو خالی باشند، همان ردیف
    Invalid می‌شود و Apply کل Batch مجاز نیست.
-   فیلدهای Default برای `price_update` باید NULL باشند.
-   تنظیمات Batch و مقدارهای پیش‌فرض پس از Validation تا زمان Apply
    تغییرناپذیرند؛ هر تغییر نیازمند Validation مجدد است.
-   نوع Batch پس از شروع Apply تغییرناپذیر است.
-   مقدار خالی یا صرفاً شامل فاصله برای `default_sale_unit` باید به NULL
    Normalize شود؛ در صورت وجود مقدار، مقدار Trim‌شده ذخیره شود.

## 12.2 جدول `price_import_rows`

فیلدهای پیشنهادی جدید:

  ---------------------------------------------------------------------------------
  Column                            Type                    توضیح
  --------------------------------- ----------------------- -----------------------
  `raw_product_name`                TEXT NULL               نام Product در فایل
                                                            ایجاد

  `raw_sale_unit`                   TEXT NULL               واحد فروش درج‌شده
                                                            برای همین ردیف در Excel؛
                                                            در صورت خالی بودن، از
                                                            default_sale_unit در Batch
                                                            استفاده می‌شود

  `current_amount_snapshot_toman`   BIGINT NULL             قیمت فعلی در لحظه
                                                            Validation
  ---------------------------------------------------------------------------------

ساختار موجود Row برای Product Code، Product ID، Proposed Amount،
Validation Status و Error حفظ می‌شود.

قواعد `raw_sale_unit`:

-   ستون `sale_unit` در فایل Excel مربوط به `product_create` وجود دارد؛
    مقدار آن برای هر ردیف مستقل و اختیاری است.
-   مقدار غیرخالی ردیف بر `price_import_batches.default_sale_unit`
    اولویت دارد.
-   مقدار خالی ردیف به معنی استفاده از واحد پیش‌فرض Batch است.
-   مقدار خالی یا فقط شامل فاصله پس از Normalize به NULL تبدیل می‌شود.
-   اگر واحد مؤثر پس از اعمال Fallback خالی باشد، ردیف Invalid است.
-   مقدار مؤثر Trim‌شده در زمان Apply صریحاً در `products.sale_unit`
    ذخیره می‌شود؛ نباید اجازه داد Default دیتابیس (`عدد`) فقدان واحد
    معتبر در Import را پنهان کند.
-   در `price_update`، `raw_sale_unit` باید NULL باشد و نقشی در تغییر
    محصول یا قیمت ندارد.
-   مقدار پیش‌فرض Batch پس از Validation ثابت می‌ماند تا Preview و Apply
    دقیقاً از یک واحد مؤثر استفاده کنند.

برای `raw_sale_unit` و `default_sale_unit`، Check Constraint جلوگیری از
ذخیره رشته خالی/فقط فاصله در نظر گرفته شود؛ ورودی خالی در Service به NULL
تبدیل می‌شود.

## 12.3 Workflow ایجاد گروهی Product

``` mermaid
flowchart TD
    A["Upload XLSX"] --> B["Validate File"]
    B --> C["Preview Rows"]
    C --> D["Apply Create Batch"]
    D --> E["Create Inactive Product"]
    E --> F["Generate KHJ Code"]
    F --> G{"Initial Price Provided?"}
    G -->|Yes| H["Create Current Price + History"]
    G -->|No| I["No Current Price"]
    H --> J["Audit Log"]
    I --> J
    J --> K["Commit"]
```

قواعد:

-   هر Product جدید `is_active = FALSE` دارد.
-   کد محصول توسط دیتابیس تولید می‌شود.
-   کد محصول دستی یا قابل استفاده مجدد نیست.
-   قیمت اولیه اختیاری است.
-   اگر قیمت اولیه ثبت شود، `product_prices` و `price_history` در همان
    Transaction نوشته می‌شوند.
-   ایجاد Product و قیمت اولیه باید با Permissionهای لازم کنترل شود.
-   نام مشابه فقط هشدار/نیازمند بررسی ایجاد می‌کند؛ Merge یا Update
    خودکار مجاز نیست.
-   دسته و برند مشترک Batch و همچنین واحد مؤثر هر ردیف (واحد مستقل ردیف
    با اولویت بر واحد پیش‌فرض Batch) باید در Apply مجدداً اعتبارسنجی شوند.
-   در Preview، واحد نهایی هر ردیف باید به‌صورت واضح نمایش داده شود تا
    اپراتور بتواند واحد مستقل یا واحد جایگزین‌شده از Batch را تشخیص دهد.

## 12.4 Workflow به‌روزرسانی گروهی Price

فایل شامل:

``` text
product_code
amount_toman
```

قواعد:

-   Match فقط بر اساس `product_code`.
-   نام Product برای Match استفاده نمی‌شود.
-   کد ناشناخته، تکراری، خالی یا مبلغ نامعتبر خطاست.
-   مبلغ باید Integer مثبت و در محدوده قابل ذخیره BIGINT باشد.
-   Preview تمام ردیف‌ها قبل از Apply نمایش داده می‌شود.
-   Apply به‌صورت All-or-Nothing است.
-   Batch دوباره Apply نمی‌شود.
-   تغییر قیمت در فاصله Validation تا Apply باید با Snapshot بررسی شود.
-   اگر قیمت توسط مدیر دیگری تغییر کرده باشد، Apply متوقف و Revalidation
    لازم است.
-   هر تغییر قیمت History و Audit مناسب دارد.

## 12.5 قواعد فایل

-   فایل واقعی XLSX پذیرفته شود؛ CSV با پسوند XLSX معتبر نیست.
-   در فایل `product_create` ستون `sale_unit` برای تعیین واحد مستقل هر
    ردیف پشتیبانی شود؛ این ستون می‌تواند برای یک یا چند ردیف خالی باشد.
-   واحد هر ردیف بر واحد پیش‌فرض Batch اولویت دارد؛ واحد پیش‌فرض فقط
    جایگزین مقدار خالی است و نباید واحدهای مستقل ردیف‌ها را Override کند.
-   اگر واحد ردیف و واحد پیش‌فرض هر دو خالی باشند، خطا باید در همان Row
    گزارش شود و Apply به‌صورت All-or-Nothing متوقف بماند.
-   Preview باید واحد مؤثر نهایی هر ردیف را پیش از Apply نشان دهد.
-   در `price_update` ستون واحد فروش نادیده گرفته/پذیرفته نشود و هیچ
    تغییری در `products.sale_unit` ایجاد نکند.
-   فرمول و Macro اجرا نشوند.
-   حجم و تعداد ردیف محدود شود.
-   رقم فارسی/عربی و Separator طبق Rule مشخص Normalize شود.
-   Double Apply جلوگیری شود.
-   فایل ورودی در Storage خصوصی و امن نگهداری شود.
-   گزارش خطا در سطح Row ارائه شود.
-   Batch و Rowها و تغییرات Product/Price باید Transaction و Audit
    سازگار داشته باشند.

------------------------------------------------------------------------

# 13. Navigation و Anchor

## 13.1 جدول `navigation_items`

فیلد جدید:

  Column            Type        توضیح
  ----------------- ----------- -----------------
  `target_anchor`   TEXT NULL   شناسه سکشن مقصد

مثال:

``` text
target_content_item_id = Home
target_anchor = price-lists
external_url = NULL
```

Resolver مقصد:

``` text
/#price-lists
```

قواعد:

-   Anchor بدون `#` ذخیره شود.
-   Anchor فقط برای مقصد داخلی مجاز است.
-   Anchor باید در Allowlist شناسه‌های معتبر Template باشد.
-   Destination همچنان XOR میان Content Item داخلی و HTTPS External URL
    است.
-   Anchor برای External URL مجاز نیست.
-   Parent Item باید در همان Menu باشد.
-   چرخه Navigation ممنوع است.
-   Unpublish یا حذف مقصد باید وابستگی Navigation را کنترل کند.
-   ساختار و ظاهر Header/Footer تغییر نمی‌کند.

Anchorهای شناخته‌شده Home:

``` text
categories
brands
price-lists
why-khaji
how-to-order
faq
contact
```

شناسه‌های واقعی باید با فرانت‌اند Baseline تطبیق داده شوند.

------------------------------------------------------------------------

# 14. RBAC --- Permission و نقش‌ها

۵ نقش فعلی حفظ می‌شوند:

-   `super_admin`
-   `catalog_manager`
-   `price_manager`
-   `content_editor`
-   `seo_editor`

سه Permission جدید:

  -----------------------------------------------------------------------------
  Permission                    کاربرد                  نقش پیش‌فرض
  ----------------------------- ----------------------- -----------------------
  `products.import`             ایجاد گروهی Product     Catalog Manager + Super
                                                        Admin

  `prices.create_initial`       ثبت قیمت اولیه بدون     Catalog Manager + Super
                                اجازه Update قیمت موجود Admin

  `pages.price_table.preview`   مشاهده قیمت جاری در     Content Editor + Super
                                Preview صفحه            Admin
  -----------------------------------------------------------------------------

## 14.1 قواعد دسترسی

### Catalog Manager

-   ایجاد و ویرایش Product.
-   مدیریت Category و Brand طبق مجوزهای موجود.
-   فعال/غیرفعال کردن Product با `products.write`.
-   Import ایجاد Product با `products.import`.
-   ثبت قیمت اولیه فقط با `prices.create_initial`.
-   عدم امکان تغییر قیمت موجود صرفاً با Permission قیمت اولیه.
### Price Manager

-   تغییر قیمت جاری.
-   Import قیمت محصولات موجود.
-   Rollback و Clear مطابق Permission و Workflow.
-   عدم امکان تغییر محتوا، Filter صفحات یا Publish CMS.

### Content Editor

-   ایجاد و ویرایش Draft.
-   تغییر Text، Image و Filter در Draft.
-   Preview قیمت جاری با `pages.price_table.preview`.
-   Publish مطابق Permission موجود.
-   عدم امکان تغییر Product یا Price.

### SEO Editor

-   مدیریت فیلدهای SEO طبق Permission.
-   عدم امکان تغییر محتوای عمومی، Price Filter یا Price.
-   Publish فقط در صورت داشتن Permission مستقل لازم؛ صرف `seo.manage`
    مجوز Publish نیست.

### Super Admin

-   تمام مجوزهای لازم.
-   مدیریت کاربران، نقش‌ها، تنظیمات و Audit مطابق سیاست موجود.

## 14.2 تعداد مورد انتظار

  مشخصه                           فعلی   هدف پس از V1.2
  ----------------------------- ------ ----------------
  Roles                              5                5
  Permissions                       23               26
  Role-Permission Assignments       55               61

این تعداد بر اساس افزودن سه Permission به Catalog Manager و Super Admin
برای دو Permission اول و Content Editor و Super Admin برای Permission
سوم محاسبه شده است. Seed و Matrix واقعی قبل از Migration باید بررسی
شوند.

**کنترل امنیتی:** Permission باید در Server بررسی شود؛ مخفی کردن دکمه در
UI کافی نیست.

------------------------------------------------------------------------

# 15. Publish و Revision Workflow

## 15.1 چرخه عمر

``` text
Create Draft
    ↓
Save Draft
    ↓
Validate
    ↓
Authenticated Preview
    ↓
Publish Request
    ↓
Lock Page / Check Version
    ↓
Validate URL / Parent / Media / Blocks
    ↓
Archive Previous Published Revision
    ↓
Sync Content Identity + SEO
    ↓
Create Redirect if Needed
    ↓
Publish New Revision
    ↓
Commit Transaction
    ↓
Invalidate Content Cache
```

## 15.2 قواعد

-   ایجاد Draft نباید صفحه Published را Unpublish کند.
-   Draft فقط در Preview احراز هویت‌شده قابل مشاهده است.
-   Preview عمومی یا URL قابل حدس مجاز نیست.
-   فقط یک Revision Published برای هر Page وجود دارد.
-   Revision قبلی پس از Publish به Archived می‌رود.
-   Archived Revision Immutable است.
-   Restore یک Revision قدیمی باید Draft جدید بسازد.
-   Publish هم‌زمان باید Serialize یا با Optimistic Lock کنترل شود.
-   Publish و Redirect و Sync Content Identity باید در یک Transaction
    انجام شوند.
-   اگر هر مرحله شکست بخورد، هیچ تغییر ناقصی نباید عمومی شود.

## 15.3 SEO و URL

-   `content_items` مرجع URL جاری باقی می‌ماند.
-   `page_revisions` URL Draft را نگهداری می‌کند.
-   هنگام Publish، SEO Title، Meta و Path به Content Identity Sync
    می‌شوند.
-   تغییر URL موجود با Redirect 301/308 همراه است.
-   Collision، Redirect Chain و Cycle ممنوع است.
-   Guardهای فعلی Migration 0002 حفظ می‌شوند.
-   Sitemap فقط Published و Indexable و Self-canonical را شامل می‌شود.
-   Product داخلی، Draft و Legacy Price List در Sitemap عمومی قرار
    نمی‌گیرند.
-   noindex جایگزین Access Control نیست.
-   Structured Data فقط برای محتوای واقعی و قابل مشاهده تولید می‌شود؛
    برای هر ردیف Price Table نباید Product/Offer جعلی ساخته شود.

------------------------------------------------------------------------

# 16. تغییرات پیشنهادی Migration

## 16.1 Migration 0006 --- Dynamic Pricing & Controlled CMS

محدوده:

1.  افزودن `products.is_active`.
2.  توسعه Constraintهای `pages` برای Page Envelope مربوط به Category و
    Brand.
3.  افزودن ستون‌های Draft URL، Category، Parent، Schema Version، Lock
    Version و Updated At به `page_revisions`.
4.  ایجاد `page_revision_price_table_filters`.
5.  توسعه Indexهای `page_revision_media` برای ترتیب چند تصویر در یک
    Block.
6.  افزودن `navigation_items.target_anchor`.
7.  توسعه `price_import_batches`؛ شامل `default_sale_unit` به‌عنوان
    Fallback اختیاری برای واحد فروش ردیف‌های فاقد مقدار.
8.  توسعه `price_import_rows`؛ شامل ستون nullable به نام
    `raw_sale_unit` برای ثبت واحد مستقل هر ردیف Excel.
9.  افزودن FK، Check، Unique و Indexهای موردنیاز؛ از جمله Checkهای
    جلوگیری از ذخیره رشته خالی در واحدهای اختیاری.
10. اضافه کردن Guardهای لازم برای Referential Integrity و Cycle
    Prevention، در صورت نیاز پس از بررسی Schema واقعی.

## 16.2 Migration 0007 --- CMS & Pricing RBAC

محدوده:

-   افزودن سه Permission جدید.
-   افزودن Role-Permission Assignments.
-   حفظ Roleهای موجود.
-   حفظ Session و Authentication.
-   عدم تغییر ساختار Better Auth.

## 16.3 Bootstrap محتوای اولیه

Bootstrap محتوای موجود یک Script مستقل و Idempotent است، نه بخشی از
Migration ساختاری.

موارد:

-   ایجاد Page Envelope برای Category و Brandهای موجود.
-   ایجاد Revision اولیه.
-   انتقال Descriptionهای قدیمی به Text Block.
-   انتقال SEO Metadata موجود.
-   حفظ URL فعلی.
-   حفظ Media Referenceهای معتبر.
-   ثبت Actor معتبر برای Revisionهای اولیه.
-   جلوگیری از بازنویسی تغییرات مدیر در اجرای مجدد.

------------------------------------------------------------------------

# 17. جدول‌های بدون تغییر ساختاری

  جدول                             تصمیم
  -------------------------------- --------------------------------
  `product_prices`                 بدون تغییر
  `price_history`                  بدون تغییر
  `categories`                     حفظ؛ داده کاتالوگ در همان جدول
  `brands`                         حفظ؛ داده کاتالوگ در همان جدول
  `product_categories`             بدون تغییر
  `media_assets`                   بدون تغییر
  `site_settings`                  بدون تغییر
  `auth_accounts`                  بدون تغییر
  `auth_sessions`                  بدون تغییر
  `auth_rate_limits`               بدون تغییر
  `admin_users`                    بدون تغییر
  `roles`                          بدون تغییر
  `permissions`                    فقط Seed جدید
  `audit_logs`                     بدون تغییر ساختاری
  `seo_redirects`                  بدون تغییر ساختاری
  `price_lists`                    Legacy؛ حذف نشود
  `price_list_publications`        حفظ آرشیو
  `price_list_publication_items`   حفظ Snapshotهای تاریخی

جدول‌های Legacy در Workflow اصلی Public Price Table استفاده نمی‌شوند. هیچ
جدول Legacy بدون Dependency Audit و تأیید جداگانه حذف فیزیکی نمی‌شود.

------------------------------------------------------------------------

# 18. معیارهای پذیرش (Acceptance Criteria)

این تست‌ها باید پس از پیاده‌سازی واقعی اجرا شوند؛ طراحی یا Prototype
به‌تنهایی PASS محسوب نمی‌شود.

  -----------------------------------------------------------------------
  ID                      سناریو                  معیار PASS
  ----------------------- ----------------------- -----------------------
  AC-01                   Product جدید            به‌صورت پیش‌فرض غیرفعال

  AC-02                   Product Code            توسط DB تولید شود و
                                                  تغییرپذیر نباشد

  AC-03                   قیمت اولیه              فقط با Permission لازم
                                                  ثبت شود

  AC-04                   کالای بدون قیمت         در جدول با عبارت
                                                  استعلام نمایش داده شود

  AC-05                   کالای غیرفعال           در هیچ Price Table
                                                  عمومی ظاهر نشود

  AC-06                   Live Pricing            تغییر قیمت پس از Commit
                                                  در درخواست بعدی همه
                                                  جدول‌های منطبق را به‌روز
                                                  کند

  AC-07                   Scope                   Full، Category، Brand و
                                                  Category+Brand صحیح
                                                  باشند

  AC-08                   Descendants             زیردسته‌ها بدون
                                                  Duplicate لحاظ شوند

  AC-09                   Visitor Filter          امکان خروج از Scope
                                                  منتشرشده وجود نداشته
                                                  باشد

  AC-10                   Draft Filter            قبل از Publish عمومی
                                                  نشود

  AC-11                   Restore Revision        متن و Filter برگردد، نه
                                                  قیمت تاریخی

  AC-12                   Product Create Import   کد یکتا، Product
                                                  غیرفعال و قیمت اولیه
                                                  اختیاری؛ واحد مؤثر هر ردیف
                                                  معتبر و ذخیره شود

  AC-13                   Price Update Import     Match دقیق Product Code
                                                  و Apply اتمیک

  AC-14                   Stale Import            تغییر قیمت پس از
                                                  Preview باعث توقف Apply
                                                  شود

  AC-15                   Double Apply            Batch دوباره اعمال نشود

  AC-16                   Home Editor             ترتیب و تعداد/نوع
                                                  سکشن‌ها قفل بماند

  AC-17                   Article Editor          سه بلوک، چند نمونه از
                                                  هر نوع، Reorder و
                                                  Preview درست کار کنند

  AC-18                   Media                   حذف Media ارجاع‌شده رد
                                                  شود

  AC-19                   Revision                Draft و Published و
                                                  Archived مطابق Workflow
                                                  عمل کنند

  AC-20                   URL                     Collision، Chain و
                                                  Cycle رد شوند

  AC-21                   Category/Brand          Identity موجود حفظ و
                                                  Duplicate Canonical
                                                  ایجاد نشود

  AC-22                   RBAC                    دسترسی مستقیم API بدون
                                                  Permission رد شود

  AC-23                   SEO                     Sitemap شامل Draft و
                                                  Product داخلی نباشد

  AC-24                   SSR                     HTML اولیه شامل محتوای
                                                  اصلی و قیمت باشد

  AC-25                   Cache                   درخواست بعد از Commit
                                                  قیمت تازه را نشان دهد

  AC-26                   Auth Regression         Login، Session، Logout،
                                                  Timeout و Rate Limit
                                                  سالم بمانند

  AC-27                   Migration               Fresh Install و Upgrade
                                                  هر دو موفق باشند

  AC-28                   Backup/Restore          دیتابیس و Media از
                                                  Backup بازیابی شوند

  AC-29                   Product Create Unit     واحد مستقل هر ردیف بر
                                                  واحد پیش‌فرض Batch اولویت
                                                  داشته باشد؛ مقدار خالی
                                                  ردیف از Default استفاده
                                                  کند؛ خالی بودن هر دو خطا
                                                  باشد؛ مقدار مؤثر در
                                                  products.sale_unit ذخیره
                                                  شود و در price_update
                                                  تغییری ایجاد نکند
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 19. Migration Safety و ترتیب اجرا

هیچ Migration اجرایی قبل از تکمیل این مراحل روی دیتابیس اصلی اعمال
نمی‌شود.

## مرحله 1 --- Preflight

-   بررسی `git status` و Branch و HEAD.
-   بررسی Schema و Relations فعلی.
-   بررسی SQL Migrationهای `0000` تا `0005`.
-   بررسی Journal و Snapshot.
-   بررسی تعداد و وضعیت واقعی Product، Category، Brand، Page و Revision.
-   بررسی تعداد محصولات واجد شرایط فعال‌سازی.
-   بررسی Duplicate و Orphan در روابط.
-   بررسی Referenceهای Legacy.
-   تهیه Schema Dump و Backup بدون افشای Credential.

## مرحله 2 --- Schema Diff

برای هر تغییر مستند شود:

-   جدول و ستون.
-   نوع داده.
-   Nullable و Default.
-   PK و FK.
-   Check و Unique.
-   Index.
-   Backfill.
-   Rollback یا Forward Fix.
-   اثر روی Relations و Queryهای فعلی.

## مرحله 3 --- دیتابیس ایزوله

-   Clone دیتابیس فعلی.
-   Restore واقعی روی DB ایزوله.
-   اجرای Fresh Migration Chain از `0000` تا `0007`.
-   اجرای Upgrade از دیتابیس واقعی Clone شده.
-   بررسی حفظ داده و Auth Regression.

## مرحله 4 --- Drizzle و Migration

-   تغییر Schemaهای TypeScript.
-   اصلاح `relations.ts`.
-   تولید یا نوشتن Migration.
-   بازبینی SQL واقعی.
-   بررسی Snapshot و Journal.
-   اجرای `drizzle-kit check`.
-   اجرای Typecheck و Build.
-   تست Constraints و Queryها.

Custom Migration خالی به معنی تغییر Schema نیست؛ SQL واقعی باید بررسی
شود.

## مرحله 5 --- تأیید

-   تمام Acceptance Testها PASS باشند.
-   Backup و Restore تأیید شده باشد.
-   تفاوت Schema و DB واقعی مشخص باشد.
-   Migration و Rollback/Forward Plan بازبینی شوند.
-   کاربر پیش از Apply روی دیتابیس اصلی تأیید دهد.

## مرحله 6 --- Git

-   افزودن فایل‌ها با Git Add صریح.
-   بررسی `git diff --cached --check`.
-   Commit با پیام Domain-specific.
-   Push به `feature/backend-v1`.
-   مستندات و وضعیت Migration به‌روزرسانی شوند.

------------------------------------------------------------------------

# 20. دستورات پیشنهادی Preflight در Windows CMD

دستورات زیر فقط برای بررسی اولیه هستند و Migration اجرا نمی‌کنند.

``` bat
cd /d "C:\Users\Shahrad\Desktop\projects\majid website\production\V1.0.1-test"

git status --short --branch
git branch --show-current
git log -5 --oneline

git fetch origin

git rev-parse HEAD
git rev-parse origin/feature/backend-v1

git diff --check

docker ps --filter name=khaji-pg-test
```

اگر Worktree تغییرات Commit نشده یا Branch Divergence وجود دارد، قبل از
Pull، Merge یا Reset ابتدا وضعیت بررسی شود.

**ممنوع:**

-   `git reset --hard` خودکار.
-   `git clean -fd` خودکار.
-   اجرای Migration روی DB اصلی قبل از Backup و Test.
-   چاپ `.env` یا Connection String.
-   بازنویسی Migrationهای تاریخی.
-   فعال‌سازی خودکار تمام Productهای قدیمی.

------------------------------------------------------------------------

# 21. ریسک‌ها و مواردی که باید هنگام پیاده‌سازی کنترل شوند

  -----------------------------------------------------------------------
  ریسک                                کنترل
  ----------------------------------- -----------------------------------
  انتشار ناخواسته کالاهای قدیمی       Backfill همه Productها به Inactive
                                      و فعال‌سازی Allowlist

  نمایش قیمت قدیمی به دلیل Cache      Dynamic Query و تست واقعی HTTP/CDN

  نشت Product خارج از Scope           Server-enforced Published Filter

  Duplicate Product در چند Category   Query با Deduplication و تست

  چرخه درخت Category                  Validation و Trigger/Transaction
                                      Guard

  تغییر مسیر بدون Redirect            Publish Transaction و Redirect
                                      Guard

  ویرایش هم‌زمان Revision              `lock_version` و پاسخ 409

  حذف Media مورد استفاده              Restrict و Reference Check

  ثبت قیمت اولیه بدون مجوز            Permission مستقل و Server Check

  تغییر قیمت با Import قدیمی          Snapshot Check و توقف Batch

  تغییر ناخواسته ساختار Home          Fixed Template و Server Validation

  دو منبع برای توضیحات Category/Brand انتقال به Revision و یک مسیر
                                      Canonical برای Rendering

  اجرای مجدد Bootstrap                Idempotent Script و عدم بازنویسی
                                      داده مدیر

  شکستن Authentication                Regression Tests بدون تغییر Auth
                                      Schema

  تغییر رفتار Legacy                  حفظ جداول و جداسازی Workflow عمومی
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 22. وضعیت نهایی طراحی

  خروجی                         وضعیت
  ----------------------------- ----------------------
  تصمیمات D1--D7                نهایی
  معماری Dynamic Pricing        نهایی
  معماری Controlled CMS         نهایی
  ERD سطح بالا                  نهایی
  Product Visibility            نهایی
  Category/Brand Ownership      نهایی
  JSONB و Block Contract        نهایی در سطح معماری
  Price Table Filter Model      نهایی
  Import Model                  نهایی در سطح معماری؛ واحد فروش مستقل
                                هر ردیف با Fallback سطح Batch مشخص شد
  RBAC                          نهایی
  Publish و Revision Workflow   نهایی
  Migration Plan                تعریف‌شده
  Acceptance Test Plan          تعریف‌شده
  Drizzle Changes               هنوز اعمال نشده
  SQL Migrations                هنوز ایجاد/اجرا نشده
  دیتابیس اصلی                  بدون تغییر V1.2

## 22.1 موارد نیازمند تطبیق در زمان Implementation

موارد زیر تصمیم باز تجاری نیستند؛ جزئیات اجرایی آن‌ها باید با Schema
واقعی و تست‌ها نهایی شوند:

1.  نام دقیق ستون ترتیب در `page_revision_media` و ساخت Unique Index
    سازگار با آن.
2.  نام و ساختار دقیق Constraintهای `pages` و `page_revisions` فعلی.
3.  سازگاری Composite FKهای Category/Brand و Page Envelope.
4.  نحوه دقیق Validation ارتباط Block Key با JSONB، با Service و در صورت
    نیاز Trigger.
5.  Query Plan و نیاز به Indexهای تکمیلی بر اساس حجم داده واقعی.
6.  نام دقیق Permissionهای موجود و Seedهای فعلی؛ سه Permission جدید باید
    بدون Duplicate اضافه شوند.
7.  تطبیق تعداد Assignmentهای RBAC با دیتابیس واقعی.
8.  رفتار دقیق Next.js 15 Cache و CDN در محیط Deployment.
9.  مقدارهای واقعی Productهای قدیمی که باید فعال شوند.

این موارد نباید باعث بازگشایی تصمیمات D1 تا D7 شوند.

------------------------------------------------------------------------

# 23. مسیر ادامه پروژه

ترتیب پیشنهادی ادامه:

  مرحله   خروجی
  ------- ----------------------------------------
  P4      ثبت این سند و ADRهای V1.2
  P5      نمونه یکپارچه Admin UI V1.6 و تأیید UX
  P6      Migration POC روی DB ایزوله
  P7      تکمیل Admin Shell و اتصال Auth
  P8      Catalog و Pricing Backend
  P9      CMS، Media، Navigation و Revision
  P10     اتصال صفحات عمومی به DB و Live Pricing
  P11     E2E، Security و Production Readiness
  P12     Deploy و Handoff

**گام بعدی بلافاصله پس از ثبت این سند:** طراحی و ارائه نمونه یکپارچه
Admin UI V1.6 است. Migration اجرایی تا پس از بررسی نمونه UI، Preflight،
تست ایزوله و تأیید کاربر انجام نمی‌شود.

------------------------------------------------------------------------

# 24. منابع داخلی پروژه

-   Repository: `https://github.com/Shahrad-Ghani/khaji_pakhsh`
-   Backend Branch:
    `https://github.com/Shahrad-Ghani/khaji_pakhsh/tree/feature/backend-v1`
-   Backend HEAD:
    `https://github.com/Shahrad-Ghani/khaji_pakhsh/commit/4e5527d84f4743f8e15e44eb7da807fdbf0006a7`
-   Frontend Baseline:
    `https://github.com/Shahrad-Ghani/khaji_pakhsh/tree/1dc964de2c85f3a9d234b333dcd34e970c8db7f2`
-   Database Schema: `src/db/schema/`
-   Relations: `src/db/relations.ts`
-   Migration Journal: `drizzle/migrations/meta/_journal.json`
-   Authentication Specification: `docs/AUTHENTICATION_V1.md`

------------------------------------------------------------------------

**پایان سند --- DATABASE_SCHEMA_V1_2.md**

**یادآوری:** این سند Design Specification است، نه Migration اجرایی. هیچ
تغییر V1.2 تا زمان اجرای مراحل Preflight، بررسی DB ایزوله و تأیید نهایی
اعمال‌شده محسوب نمی‌شود.