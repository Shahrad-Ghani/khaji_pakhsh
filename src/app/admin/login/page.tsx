import { redirect } from "next/navigation";
import { currentPageAdmin } from "@/server/admin/page-access";
import { firstAdminPath } from "@/server/admin/navigation";
import { LoginForm } from "@/components/admin/auth-actions";
import styles from "../admin.module.css";

export default async function AdminLoginPage() {
  const admin = await currentPageAdmin();
  if (admin) redirect(admin.roles.length ? firstAdminPath(admin.permissions) ?? "/admin/access-denied" : "/admin/access-denied");
  return <main className={styles.authScreen}>
    <section className={styles.loginCard} aria-labelledby="login-title">
      <div className={styles.loginBrand}><span className={styles.brandMark}>خ</span><div><strong>خاجی پخش</strong><small>مدیریت یکپارچه وب‌سایت</small></div></div>
      <h1 id="login-title">ورود مدیران</h1>
      <p className={styles.authDescription}>با حساب مدیریتی خود وارد شوید.</p>
      <LoginForm />
      <a href="/" className={styles.returnLink}>بازگشت به وب‌سایت</a>
    </section>
  </main>;
}
