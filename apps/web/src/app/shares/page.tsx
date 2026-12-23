"use client";
import AccessBadge from "../../components/AccessBadge";
import Link from "next/link";
import { useEffect, useState } from "react";
import UserLayout from "../../components/UserLayout";
import AnimatedIcon from "../../components/AnimatedIcon";
import { buildDocumentListQuery, emptyDocumentListFilters } from "../../components/documentListFilters";

interface Item { access_level:string; id: string; title: string; document_code?: string; file_type: string }
const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function SharesPage() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{data: Item[]; meta: { total: number; total_pages: number }}>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined); setFailed(false); setManual(""); setCopied("");
    const timer = setTimeout(async () => {
      const params = new URLSearchParams(buildDocumentListQuery({...emptyDocumentListFilters, query, status: "READY"}, page));
      params.set("search_by", "title_or_code");
      try {
        const response = await fetch(api + "/documents?" + params, {
          headers: { authorization: "Bearer " + sessionStorage.getItem("access_token") },
          signal: controller.signal, cache: "no-store"
        });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (!controller.signal.aborted) setResult(body);
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }, query ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, query, retry]);

  async function copy(item: Item) {
    const url = window.location.origin + "/documents/" + encodeURIComponent(item.id);
    setCopied(""); setManual("");
    try { await navigator.clipboard.writeText(url); setCopied(item.id); }
    catch { setManual(url); }
  }

  return <UserLayout title="Chia sẻ nội bộ" count={result?.meta.total} activePath="/shares">
    <section className="internal-library" aria-label="Chọn tài liệu">
      <p>Người nhận cần đăng nhập và có quyền xem tài liệu. Sao chép liên kết không thay đổi quyền truy cập.</p>
      <input type="search" aria-label="Tìm theo tên hoặc mã tài liệu" placeholder="Tìm theo tên hoặc mã tài liệu" maxLength={200}
        value={query} onChange={event => { setPage(1); setQuery(event.target.value); }} />
      {manual && <label>Sao chép thủ công bằng Ctrl+C<input readOnly value={manual} autoFocus onFocus={event => event.target.select()} /></label>}
      {failed ? <p role="alert">Không tải được tài liệu. <button onClick={() => setRetry(retry+1)}>Thử lại</button></p>
        : !result ? <p role="status">Đang tìm tài liệu…</p>
        : !result.data.length ? <p>Không tìm thấy tài liệu. <Link href="/documents">Mở kho tài liệu</Link></p>
        : <ul>{result.data.map(item => <li key={item.id}>
          <AnimatedIcon name="document" size={20}/><div><Link href={"/documents/" + item.id}>{item.title}</Link><small>{[item.document_code,item.file_type].filter(Boolean).join(" · ")}</small></div>
          <AccessBadge level={item.access_level}/><button className="btn-secondary" aria-label={"Sao chép liên kết " + item.title} onClick={() => void copy(item)}>
            <AnimatedIcon name={copied === item.id ? "check" : "copy"} size={18} />
            <span aria-live="polite">{copied === item.id ? "Đã sao chép" : "Sao chép"}</span>
          </button>
        </li>)}</ul>}
      {result && result.meta.total_pages > 1 && <nav className="user-pagination" aria-label="Phân trang tài liệu">
        <span>Trang {page}/{result.meta.total_pages}</span><div><button disabled={page <= 1} onClick={() => setPage(page-1)}>Trước</button>
        <button disabled={page >= result.meta.total_pages} onClick={() => setPage(page+1)}>Sau</button></div>
      </nav>}
    </section>
  </UserLayout>;
}
