"use client";
import AccessBadge from "../../components/AccessBadge";
import Link from "next/link";
import { useEffect, useState } from "react";
import UserLayout from "../../components/UserLayout";
import { documentFileTypePresentation } from "../../components/documentPresentation";
import AnimatedIcon from "../../components/AnimatedIcon";
import { buildDocumentListQuery, emptyDocumentListFilters } from "../../components/documentListFilters";

interface Item { access_level:string; id: string; title: string; document_code?: string; file_type: string; original_file_name: string }
interface Option { id: string; name: string }
const emptyFacets = { fileType: "", departmentId: "", categoryId: "", accessLevel: "" };
const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function SharesPage() {
  const [query, setQuery] = useState("");
  const [facets, setFacets] = useState(emptyFacets);
  const [categories, setCategories] = useState<Option[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [facetError, setFacetError] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{data: Item[]; meta: { total: number; total_pages: number }}>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, headers: { authorization: "Bearer " + sessionStorage.getItem("access_token") } };
    const fetchOptions = async (path: string) => {
      const response = await fetch(api + path + "?status=ACTIVE", options);
      if (!response.ok) throw new Error();
      return (await response.json()).data as Option[];
    };
    void Promise.all([fetchOptions("/categories"), fetchOptions("/departments")]).then(([nextCategories, nextDepartments]) => {
      if (!controller.signal.aborted) { setCategories(nextCategories); setDepartments(nextDepartments); }
    }).catch(() => { if (!controller.signal.aborted) setFacetError(true); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined); setFailed(false); setManual(""); setCopied("");
    const timer = setTimeout(async () => {
      const params = new URLSearchParams(buildDocumentListQuery({...emptyDocumentListFilters, ...facets, query, status: "READY"}, page, 10));
      params.set("search_by", "title_or_code");
      if (facets.fileType) params.set("file_type", facets.fileType);
      try {
        const response = await fetch(api + "/documents?" + params, {
          headers: { authorization: "Bearer " + sessionStorage.getItem("access_token") },
          signal: controller.signal, cache: "no-store"
        });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (controller.signal.aborted) return;
        const lastPage = Math.max(1, body.meta.total_pages);
        if (page > lastPage) setPage(lastPage);
        else setResult(body);
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }, query ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, query, facets, retry]);

  function filter(key: keyof typeof emptyFacets, value: string) {
    setPage(1);
    setFacets(previous => ({ ...previous, [key]: value }));
  }

  async function copy(item: Item) {
    const url = window.location.origin + "/documents/" + encodeURIComponent(item.id);
    setCopied(""); setManual("");
    try { await navigator.clipboard.writeText(url); setCopied(item.id); }
    catch { setManual(url); }
  }

  return <UserLayout title="Chia sẻ nội bộ" count={result?.meta.total} activePath="/shares">
    <section className="internal-library" aria-label="Chọn tài liệu">
      <p>Người nhận cần đăng nhập và có quyền xem tài liệu. Sao chép liên kết không thay đổi quyền truy cập.</p>
      <div className="share-filters"><label className="share-filter-search">Tìm tài liệu<input type="search" aria-label="Tìm theo tên hoặc mã tài liệu" placeholder="Tìm theo tên hoặc mã tài liệu" maxLength={200}
        value={query} onChange={event => { setPage(1); setQuery(event.target.value); }} /></label>
        <label>Loại tệp<select value={facets.fileType} onChange={event => filter("fileType", event.target.value)}><option value="">Tất cả</option>{["PDF", "DOC", "DOCX", "XLS", "XLSX", "TXT", "MD"].map(type => <option key={type}>{type}</option>)}</select></label>
        <label>Danh mục<select value={facets.categoryId} onChange={event => filter("categoryId", event.target.value)}><option value="">Tất cả</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Phòng ban<select value={facets.departmentId} onChange={event => filter("departmentId", event.target.value)}><option value="">Tất cả</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Quyền truy cập<select value={facets.accessLevel} onChange={event => filter("accessLevel", event.target.value)}><option value="">Tất cả</option><option value="PUBLIC">Công khai</option><option value="DEPARTMENT">Theo phòng ban</option><option value="RESTRICTED">Hạn chế</option></select></label>
        {(query || Object.values(facets).some(Boolean)) && <button type="button" className="btn-secondary" onClick={() => { setQuery(""); setFacets(emptyFacets); setPage(1); }}>Xóa bộ lọc</button>}
      </div>
      {facetError && <p role="alert">Chưa tải được danh mục và phòng ban.</p>}
      {result && <p role="status">{result.meta.total} tài liệu</p>}
      {manual && <label>Sao chép thủ công bằng Ctrl+C<input readOnly value={manual} autoFocus onFocus={event => event.target.select()} /></label>}
      {failed ? <p role="alert">Không tải được tài liệu. <button onClick={() => setRetry(retry+1)}>Thử lại</button></p>
        : !result ? <p role="status">Đang tìm tài liệu…</p>
        : !result.data.length ? <p>Không tìm thấy tài liệu. <Link href="/documents">Mở kho tài liệu</Link></p>
        : <ul>{result.data.map(item => {
          const type = documentFileTypePresentation(item.file_type, item.original_file_name);
          return <li key={item.id}>
          <span className={"card-icon " + type.iconClass} aria-label={"Loại tệp " + type.label}>{type.label}</span><div><Link href={"/documents/" + item.id}>{item.title}</Link><small>{item.document_code}</small></div>
          <AccessBadge level={item.access_level}/><button className="btn-secondary" aria-label={"Sao chép liên kết " + item.title} onClick={() => void copy(item)}>
            <AnimatedIcon name={copied === item.id ? "check" : "copy"} size={18} />
            <span aria-live="polite">{copied === item.id ? "Đã sao chép" : "Sao chép"}</span>
          </button>
        </li>;
        })}</ul>}
      {result && result.meta.total_pages > 1 && <nav className="user-pagination" aria-label="Phân trang tài liệu">
        <span>Trang {page}/{result.meta.total_pages}</span><div><button disabled={page <= 1} onClick={() => setPage(page-1)}>Trước</button>
        <button disabled={page >= result.meta.total_pages} onClick={() => setPage(page+1)}>Sau</button></div>
      </nav>}
    </section>
  </UserLayout>;
}
