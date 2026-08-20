"use client";
import { FormEvent, useEffect, useState } from "react";
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Option { id: string; name: string; code: string }
interface Document { id: string; title: string; status: string; document_code: string | null }

export default function AdminDocumentsPage() { 
  const [departments, setDepartments] = useState<Option[]>([]); 
  const [categories, setCategories] = useState<Option[]>([]); 
  const [documents, setDocuments] = useState<Document[]>([]); 
  const [error, setError] = useState(""); 
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";

  const [accessLevel, setAccessLevel] = useState("PUBLIC");

  async function request(path: string, init?: RequestInit) { 
    const response = await fetch(`${apiBase}${path}`, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}` } }); 
    if (!response.ok) { 
      const err = await response.json().catch(() => ({})); 
      throw new Error(err.error?.message || "Request failed"); 
    } 
    if (response.status === 204) return; 
    return response.json(); 
  }

  async function load() { 
    try { 
      const [d, c, docs] = await Promise.all([
        request("/departments?status=ACTIVE"), 
        request("/categories?status=ACTIVE"), 
        request("/documents")
      ]); 
      setDepartments(d.data); 
      setCategories(c.data); 
      setDocuments(docs.data); 
    } catch { 
      setError("Không thể tải dữ liệu tài liệu."); 
    } 
  }

  // Initial load
  useEffect(() => { void load(); }, []);

  // Auto reload for processing documents
  useEffect(() => {
    const hasProcessing = documents.some(d => d.status === "PENDING" || d.status === "PROCESSING");
    if (!hasProcessing) return;
    const interval = setInterval(() => {
      request("/documents").then(res => setDocuments(res.data)).catch(() => {});
    }, 3000);
    return () => clearInterval(interval);
  }, [documents, token]);

  function uploadWithProgress(path: string, form: FormData): Promise<any> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${apiBase}${path}`);
      xhr.setRequestHeader("authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText));
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.error?.message || "Upload failed"));
          } catch {
            reject(new Error("Upload failed"));
          }
        }
      };
      xhr.onerror = () => reject(new Error("Network error"));
      xhr.send(form);
    });
  }

  async function upload(event: FormEvent<HTMLFormElement>) { 
    event.preventDefault(); 
    setError(""); 
    setUploadProgress(0);
    const formTarget = event.currentTarget; 
    const form = new FormData(formTarget); 
    try { 
      await uploadWithProgress("/documents", form); 
      formTarget.reset();
      setAccessLevel("PUBLIC");
    } catch (e: any) { 
      console.warn("Upload error:", e); 
      setError(e.message || "Tải lên thất bại"); 
    } finally { 
      setUploadProgress(null);
      await load(); 
    } 
  }

  async function retry(id: string) { 
    try { 
      await request(`/documents/${id}/process/retry`, { method: "POST" }); 
      await load(); 
    } catch { 
      setError("Không thể yêu cầu xử lý lại tài liệu."); 
    } 
  }

  async function remove(id: string) { 
    if (!confirm("Bạn có chắc muốn xóa tài liệu này? Mọi dữ liệu (file gốc, nội dung trích xuất) sẽ bị xóa.")) return; 
    try { 
      await request(`/documents/${id}`, { method: "DELETE" }); 
      await load(); 
    } catch { 
      setError("Không thể xóa tài liệu."); 
    } 
  }

  return (
    <main className="admin">
      <header>
        <p className="eyebrow">QUẢN TRỊ</p>
        <h1>Tài liệu</h1>
        <nav className="admin-nav">
          <a href="/admin/users">Tài khoản</a>
          <a href="/admin/departments">Phòng ban</a>
          <a href="/admin/categories">Danh mục</a>
          <a href="/admin/documents">Tài liệu</a>
          <a href="#" onClick={(e) => { e.preventDefault(); sessionStorage.removeItem("access_token"); window.location.href = "/"; }}>Đăng xuất</a>
        </nav>
      </header>
      {error && <p className="error">{error}</p>}
      <section className="grid">
        <form className="card" onSubmit={upload}>
          <h2>Upload tài liệu</h2>
          <label>Tệp<input name="file" type="file" accept="application/pdf,.docx,.doc,.xlsx" required disabled={uploadProgress !== null} /></label>
          <label>Tiêu đề<input name="title" required maxLength={300} disabled={uploadProgress !== null} /></label>
          <label>Mã tài liệu<input name="document_code" maxLength={100} disabled={uploadProgress !== null} /></label>
          <label>Phòng ban
            <select name="department_id" required disabled={uploadProgress !== null}>
              <option value="">Chọn phòng ban</option>
              {departments.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
            </select>
          </label>
          <label>Danh mục
            <select name="category_id" required disabled={uploadProgress !== null}>
              <option value="">Chọn danh mục</option>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
            </select>
          </label>
          <label>Phạm vi
            <select name="access_level" value={accessLevel} onChange={e => setAccessLevel(e.target.value)} disabled={uploadProgress !== null}>
              <option value="PUBLIC">PUBLIC (Công khai)</option>
              <option value="DEPARTMENT">DEPARTMENT (Nội bộ phòng ban)</option>
              <option value="RESTRICTED">RESTRICTED (Hạn chế / Tùy chỉnh)</option>
            </select>
          </label>
          
          {accessLevel === "RESTRICTED" && (
            <>
              <label>Allowlist phòng ban (Danh sách ID, cách nhau dấu phẩy)<input name="allowed_department_ids" disabled={uploadProgress !== null} /></label>
              <label>Allowlist người dùng (Danh sách ID, cách nhau dấu phẩy)<input name="allowed_user_ids" disabled={uploadProgress !== null} /></label>
            </>
          )}
          
          {uploadProgress !== null ? (
            <div style={{ marginTop: "15px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "5px", fontSize: "0.85rem", fontWeight: "bold" }}>
                <span>Đang tải lên...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div style={{ width: "100%", height: "8px", background: "#e2e8f0", borderRadius: "4px", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${uploadProgress}%`, background: "#215a42", transition: "width 0.2s" }} />
              </div>
            </div>
          ) : (
            <button>Tiếp nhận</button>
          )}
        </form>
        <div className="card list">
          <h2>Trạng thái tài liệu</h2>
          {documents.map((item) => (
            <article key={item.id}>
              <div>
                <strong><a href={`/admin/documents/${item.id}`}>{item.title}</a></strong>
                <span>{item.document_code ?? "Không có mã"} · {item.status}</span>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                {item.status === "FAILED" && <button className="secondary" onClick={() => void retry(item.id)}>Xử lý lại</button>}
                <button className="secondary" onClick={() => void remove(item.id)}>Xóa</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
