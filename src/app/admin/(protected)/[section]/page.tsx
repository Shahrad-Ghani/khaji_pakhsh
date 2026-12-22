import { notFound } from "next/navigation";
import { getSection } from "@/server/admin/navigation";
import { requireAdminSection } from "@/server/admin/page-access";
import styles from "../../admin.module.css";

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = getSection(section);
  if (!item || !item.slug) notFound();
  await requireAdminSection(item.permission);
  return <>
    <div className={styles.pageHead}><div><h1>{item.label}</h1></div></div>
    <section className={styles.pendingCard}><span className={styles.kpiIcon} aria-hidden="true">{item.icon}</span>
      <h2>در انتظار توسعه</h2><p>این بخش در پنل تعریف شده است؛ عملیات مدیریتی آن هنوز فعال نشده‌اند.</p>
      <a href="/admin" className={styles.outlineButton}>بازگشت به داشبورد</a>
    </section>
  </>;
}
