import styles from "../admin.module.css";
export default function AdminNotFound() {
  return <section className={styles.pendingCard}><h1>این بخش در دسترس نیست</h1><p>مسیر موردنظر وجود ندارد یا مجوز دسترسی به آن را ندارید.</p><a href="/admin" className={styles.outlineButton}>بازگشت به پنل</a></section>;
}
