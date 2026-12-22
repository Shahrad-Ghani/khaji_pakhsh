"use client";
import { useState, type FormEvent } from "react";
import styles from "@/app/admin/admin.module.css";

function authMessage(status: number): string {
  if (status === 429) return "تعداد تلاش‌ها بیش از حد مجاز است. کمی صبر کنید و دوباره تلاش کنید.";
  if (status >= 500) return "ورود در حال حاضر امکان‌پذیر نیست. دوباره تلاش کنید.";
  return "ایمیل یا رمز عبور صحیح نیست، یا امکان ورود به این حساب وجود ندارد.";
}

export function LoginForm() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [show, setShow] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: String(values.get("email") ?? "").trim(), password: String(values.get("password") ?? "") }),
      });
      if (response.ok) {
        window.location.replace("/admin");
        return;
      }
      setMessage(authMessage(response.status));
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) { password.value = ""; password.focus(); }
    } catch { setMessage("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }
  return <form className={styles.loginForm} onSubmit={submit}>
    <label htmlFor="admin-email">ایمیل</label>
    <input id="admin-email" name="email" type="email" autoComplete="username" required maxLength={254} dir="ltr" disabled={pending} />
    <label htmlFor="admin-password">رمز عبور</label>
    <div className={styles.passwordBox}>
      <input id="admin-password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required maxLength={128} dir="ltr" disabled={pending}/>
      <button type="button" onClick={() => setShow(!show)} aria-pressed={show} className={styles.passwordToggle}>{show ? "پنهان" : "نمایش"}</button>
    </div>
    {message && <div role="alert" className={styles.formError}>{message}</div>}
    <button className={styles.primaryButton} type="submit" disabled={pending}>{pending ? "در حال ورود…" : "ورود به پنل"}</button>
  </form>;
}

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function logout() {
    if (pending) return;
    setPending(true); setMessage("");
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (response.ok || response.status === 401) { window.location.replace("/admin/login"); return; }
      setMessage("خروج انجام نشد. دوباره تلاش کنید.");
    } catch { setMessage("ارتباط با سرور برقرار نشد."); }
    finally { setPending(false); }
  }
  return <div className={styles.logoutWrap}>
    <button type="button" className={styles.outlineButton} onClick={logout} disabled={pending}>{pending ? "در حال خروج…" : "خروج"}</button>
    {message && <div className={styles.logoutError} role="alert">{message}</div>}
  </div>;
}
