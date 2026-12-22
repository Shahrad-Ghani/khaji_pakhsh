import { redirect } from "next/navigation";
import styles from "../admin.module.css";

/** Explicit local-only notice. No admin session is read in development RSC. */
export default function AdminDevModePage() {
  if (process.env.NODE_ENV === "production") redirect("/admin/login");
  return <main className={styles.authScreen}><section className={styles.loginCard}>
    <span className={styles.brandMark}>خ</span>
    <h1>اجرای امن پنل مدیریت</h1>
    <p className={styles.authDescription}>برای جلوگیری از نمایش اطلاعات نشست در خروجی‌های Debug، ورود مدیران در حالت توسعه فعال نیست. نسخه Build را اجرا کنید.</p>
    <div className={styles.note} dir="ltr"><code>npm.cmd run build<br/>npm.cmd run start</code></div>
    <a href="/" className={styles.returnLink}>بازگشت به وب‌سایت</a>
  </section></main>;
}
