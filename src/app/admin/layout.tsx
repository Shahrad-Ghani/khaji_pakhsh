import type { Metadata } from "next";
import styles from "./admin.module.css";

export const metadata: Metadata = {
  title: "پنل مدیریت | خاجی پخش",
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div dir="rtl" className={styles.root}>{children}</div>;
}
