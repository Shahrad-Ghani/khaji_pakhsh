import { redirect } from "next/navigation";
import { currentPageAdmin } from "@/server/admin/page-access";
import { firstAdminPath } from "@/server/admin/navigation";
import { LogoutButton } from "@/components/admin/auth-actions";
import styles from "../admin.module.css";

export default async function AdminDeniedPage() {
  const admin = await currentPageAdmin();
  if (!admin) redirect("/admin/login");
  const path = admin.roles.length ? firstAdminPath(admin.permissions) : null;
  if (path) redirect(path);
  return <main className={styles.authScreen}>
    <section className={styles.loginCard}>
      <span className={styles.brandMark}>خ</span>
      <h1>دسترسی به پنل مجاز نیست</h1>
      <p className={styles.authDescription}>این حساب نقش یا مجوز مدیریتی لازم را ندارد. با مدیر سیستم تماس بگیرید.</p>
      <LogoutButton />
      <a href="/" className={styles.returnLink}>بازگشت به وب‌سایت</a>
    </section>
  </main>;
}
