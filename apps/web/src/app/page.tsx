"use client";
import { FormEvent, useState } from "react";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(`${apiBase}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: data.get("username"), password: data.get("password") }) });
      if (!response.ok) throw new Error();
      const body = await response.json() as { data: { access_token: string; user: { role: string } } };
      sessionStorage.setItem("access_token", body.data.access_token);
      window.location.href = body.data.user.role === "ADMIN" ? "/admin/users" : "/documents";
    } catch { setError("Tên đăng nhập hoặc mật khẩu không đúng."); } finally { setBusy(false); }
  }
  return <main className="shell"><form className="card" onSubmit={login}><p className="eyebrow">KHO TÀI LIỆU NỘI BỘ</p><h1>Đăng nhập</h1><label>Tên đăng nhập<input name="username" minLength={3} maxLength={64} required autoComplete="username" /></label><label>Mật khẩu<input name="password" type="password" minLength={8} maxLength={128} required autoComplete="current-password" /></label>{error && <p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button></form></main>;
}
