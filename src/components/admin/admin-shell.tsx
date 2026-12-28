"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { sectionPath, type AdminNavGroup } from "@/server/admin/navigation";
import { LogoutButton } from "./auth-actions";
import styles from "@/app/admin/admin.module.css";

export function AdminShell({ groups, displayName, roles, children }: {
  groups: AdminNavGroup[]; displayName: string; roles: string[]; children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const items = groups.flatMap(group => group.items);
  const active = items.find(item => sectionPath(item.slug) === pathname);
  const matches = items.filter(item => item.label.includes(search.trim()));
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); setSearchOpen(false); } };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener("keydown", key);
    window.addEventListener("pageshow", restore);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pageshow", restore); };
  }, []);
  return <div className={styles.shell}>
    {open && <button className={styles.scrim} onClick={() => setOpen(false)} aria-label="بستن منو" />}
    <aside id="admin-sidebar" className={styles.sidebar + (open ? " " + styles.sidebarOpen : "")}>
      <div className={styles.brand}><a href="/admin" className={styles.brandLink}><span className={styles.brandMark}>خ</span><span><strong>خاجی پخش</strong><small>مدیریت یکپارچه وب‌سایت</small></span></a><button type="button" className={styles.mobileClose} onClick={() => setOpen(false)} aria-label="بستن منو">×</button></div>
      <nav className={styles.nav} aria-label="منوی مدیریت">
        {groups.map(group => <div key={group.label} className={styles.navGroup}>
          <div className={styles.navLabel}>{group.label}</div>
          {group.items.map(item => <a key={item.slug} href={sectionPath(item.slug)} aria-current={sectionPath(item.slug) === pathname ? "page" : undefined} className={styles.navItem}>
            <span className={styles.navIcon} aria-hidden="true">{item.icon}</span><span>{item.label}</span>
          </a>)}
        </div>)}
      </nav>
      <div className={styles.sidebarBottom}><a href="/" target="_blank" rel="noreferrer">مشاهده وب‌سایت عمومی <span aria-hidden="true">←</span></a></div>
    </aside>
    <div className={styles.main}>
      <header className={styles.topbar}>
        <button className={styles.hamburger} type="button" aria-label="باز کردن منو" aria-expanded={open} aria-controls="admin-sidebar" onClick={() => setOpen(!open)}>☰</button>
        <div className={styles.crumb}>{groups.find(g=>g.items.some(i=>i.slug===active?.slug))?.label??"پنل مدیریت"} <span>/</span> <b>{active?.label ?? "پنل مدیریت"}</b></div>
        <div className={styles.search}>
          <span aria-hidden="true">⌕</span>
          <input aria-label="جست‌وجو در بخش‌های پنل" placeholder="جست‌وجو در پنل..." value={search} onChange={event => { setSearch(event.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onBlur={event => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setSearchOpen(false); }} />
          {searchOpen && search.trim() && <div className={styles.searchResults}>
            {matches.length ? matches.map(item => <a key={item.slug} href={sectionPath(item.slug)}>{item.label}</a>) : <p>بخشی یافت نشد.</p>}
            <button type="button" onClick={() => setSearchOpen(false)}>بستن</button>
          </div>}
        </div>
        <div className={styles.userChip}>
          <span className={styles.avatar} aria-hidden="true">{Array.from(displayName.trim())[0] ?? "م"}</span>
          <div className={styles.userMeta}><strong>{displayName}</strong><small>{roles.join("، ")}</small></div>
        </div>
        <LogoutButton />
      </header>
      <main className={styles.content} id="admin-content">{children}</main>
    </div>
  </div>;
}
