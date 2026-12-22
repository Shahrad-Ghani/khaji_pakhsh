import { redirect } from "next/navigation";
import { requireAdminPage } from "@/server/admin/page-access";
import { firstAdminPath, visibleAdminGroups, sectionPath } from "@/server/admin/navigation";
import { readAdminDashboard } from "@/server/admin/dashboard";
import styles from "../admin.module.css";

export default async function DashboardPage() {
  const principal = await requireAdminPage();
  if (!principal.permissions.includes("dashboard.read")) redirect(firstAdminPath(principal.permissions) ?? "/admin/access-denied");
  const dashboard = await readAdminDashboard(principal);
  const quick = visibleAdminGroups(principal.permissions).flatMap(g => g.items).filter(item => item.slug).filter(item => ["products","prices","pages","home","categories","brands","seo","media"].includes(item.slug)).slice(0, 4);
  return <>
    <div className={styles.pageHead}><div><h1>داشبورد</h1><p>نمای کلی وضعیت کاتالوگ، قیمت‌ها و محتوای وب‌سایت.</p></div></div>
    {dashboard.metrics.length > 0 && <div className={styles.kpis}>{dashboard.metrics.map(metric => <article key={metric.key} className={styles.kpi}>
      <div className={styles.kpiTop}>{metric.title}<span aria-hidden="true" className={styles.kpiIcon}>{metric.icon}</span></div>
      <div className={styles.kpiValue}>{metric.value}</div><div className={styles.kpiFoot}>{metric.hint}</div>
    </article>)}</div>}
    <div className={styles.dashboardGrid}>
      {dashboard.activities !== null && <section className={styles.card}>
        <h2>آخرین فعالیت‌ها</h2><p className={styles.sectionHint}>آخرین رویدادهای ثبت‌شده در سیستم</p>
        {dashboard.activities.length ? <ul className={styles.activities}>{dashboard.activities.map((activity, index) => <li key={index}><span className={styles.kpiIcon} aria-hidden="true">◷</span><div><strong><bdi>{activity.action}</bdi> · <bdi>{activity.entityType}</bdi></strong><small>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(activity.createdAt))}</small></div></li>)}</ul> : <p className={styles.empty}>هنوز فعالیتی ثبت نشده است.</p>}
      </section>}
      <section className={styles.card}><h2>دسترسی سریع</h2><div className={styles.quickGrid}>
        {quick.map(item => <a href={sectionPath(item.slug)} key={item.slug} className={styles.quick}><span aria-hidden="true">{item.icon}</span><strong>{item.label}</strong><small>در انتظار توسعه</small></a>)}
        {quick.length === 0 && <p className={styles.empty}>بخش دیگری برای این سطح دسترسی وجود ندارد.</p>}
      </div></section>
    </div>
    <div className={styles.note}><strong>پنل مدیریت فعال است.</strong><span>مقادیر بالا مستقیماً از دیتابیس خوانده می‌شوند. فرم‌ها و عملیات مدیریتی در فازهای بعدی اضافه می‌شوند.</span></div>
  </>;
}
