"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";

interface MasterRecord { id: string; name: string; code: string; status: "ACTIVE" | "INACTIVE"; parent_id?: string | null; description?: string | null }
interface Props { kind: "departments" | "categories"; title: string }
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function MasterDataPage({ kind, title }: Props) {
  const [records, setRecords] = useState<MasterRecord[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState("");
  const request = useCallback(async (path: string, options?: RequestInit) => {
    const token = sessionStorage.getItem("access_token");
    const response = await fetch(`${apiBase}${path}`, { ...options, headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...options?.headers } });
    if (!response.ok) throw new Error();
    return response.json();
  }, []);
  const load = useCallback(() => {
    setError("");
    void Promise.all([request("/auth/me"), request(`/${kind}`)]).then(([profile, list]: [{ data: { role: string } }, { data: MasterRecord[] }]) => { setIsAdmin(profile.data.role === "ADMIN"); setRecords(list.data); }).catch(() => setError("Không thể tải dữ liệu hoặc phiên đăng nhập đã hết hạn."));
  }, [kind, request]);
  useEffect(load, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); 
    const formEl = event.currentTarget;
    const data = Object.fromEntries(new FormData(formEl));
    if (!data.parent_id) delete data.parent_id; if (!data.description) delete data.description;
    try { await request(`/${kind}`, { method: "POST", body: JSON.stringify(data) }); formEl.reset(); load(); } catch { setError("Không thể tạo. Hãy kiểm tra dữ liệu, mã trùng hoặc quyền truy cập."); }
  }
  async function toggle(record: MasterRecord) {
    try { await request(`/${kind}/${record.id}`, { method: "PATCH", body: JSON.stringify({ status: record.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }) }); load(); } catch { setError("Không thể đổi trạng thái; phòng ban có thể vẫn đang được sử dụng."); }
  }

  return <main className="admin"><header><p className="eyebrow">QUẢN TRỊ</p><h1>{title}</h1><nav className="admin-nav"><a href="/admin/users">Tài khoản</a><a href="/admin/departments">Phòng ban</a><a href="/admin/categories">Danh mục</a><a href="/admin/documents">Tài liệu</a><a href="#" onClick={(e) => { e.preventDefault(); sessionStorage.removeItem("access_token"); window.location.href = "/"; }}>Đăng xuất</a></nav></header>{error && <p className="error" role="alert">{error}</p>}<section className="grid">{isAdmin && <form className="card" onSubmit={create}><h2>Tạo mới</h2><label>Tên<input name="name" required maxLength={200} /></label><label>Mã<input name="code" required minLength={2} maxLength={kind === "departments" ? 30 : 50} pattern="[A-Za-z0-9_-]+" /></label>{kind === "departments" ? <label>Phòng ban cha<select name="parent_id"><option value="">-- Không có (Phòng ban gốc) --</option>{records.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label> : <label>Mô tả<textarea name="description" maxLength={1000} /></label>}<button>Tạo</button></form>}<div className="card list"><h2>Danh sách</h2>{records.map((record) => <article key={record.id}><div><strong>{record.name}</strong><span>{record.code} · {record.status}{record.description ? ` · ${record.description}` : ""}</span></div>{isAdmin && <button className="secondary" onClick={() => toggle(record)}>{record.status === "ACTIVE" ? "Ngừng dùng" : "Kích hoạt"}</button>}</article>)}</div></section></main>;
}
