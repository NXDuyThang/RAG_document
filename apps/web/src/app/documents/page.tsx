"use client";
import Link from "next/link";
import { ValidityBadge } from "../../components/DocumentValidity";

import { readDocumentResource } from "../../components/documentResource";
import AnimatedIcon from "../../components/AnimatedIcon";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SearchResponse, SearchResultDto } from "@document-rag/contracts";
import DocumentFiltersPanel from "../../components/DocumentFiltersPanel";
import DocumentSearchEmpty from "../../components/DocumentSearchEmpty";
import DocumentViewToggle from "../../components/DocumentViewToggle";
import RecentlyOpenedDocuments from "../../components/RecentlyOpenedDocuments";
import UserLayout from "../../components/UserLayout";
import { buildDocumentListQuery, buildDocumentSearchQuery, clearDocumentFilterFacets, countDocumentFilterFacets, DocumentListFilterValues, emptyDocumentListFilters, readPersonalDocumentView } from "../../components/documentListFilters";
import { documentMasterDataPresentation } from "../../components/documentMasterDataPresentation";
import { formatDocumentDate, formatDocumentFileSize, readDocumentViewPreference, storeDocumentViewPreference, type DocumentViewMode } from "../../components/documentView";
import { documentFileTypePresentation } from "../../components/documentPresentation";
import DocumentBookmarkButton from "../../components/DocumentBookmarkButton";
import DocumentShareDialog from "../../components/DocumentShareDialog";
import { useDocumentBookmarks } from "../../components/documentBookmarks";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Option { id: string; name: string; code: string }
interface Document { validity?: import("@document-rag/contracts").DocumentValidity | null; id: string; title: string; document_code: string | null; original_file_name: string; file_size: number; file_type: string; category_id: string; department_id: string; status: string; access_level: string; updated_at: string }
interface Meta { page: number; limit: number; total: number; total_pages: number }
interface SearchMeta extends Meta { total_matches: number; total_documents: number; total_occurrences: number }

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResultDto[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [filters, setFilters] = useState<DocumentListFilterValues>(emptyDocumentListFilters);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [searchMeta, setSearchMeta] = useState<SearchMeta>({ page: 1, limit: 20, total: 0, total_matches: 0, total_documents: 0, total_occurrences: 0, total_pages: 0 });
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [loading,setLoading]=useState(true),[downloading,setDownloading]=useState(false);
  const busy=loading||downloading;
  const [reload,setReload]=useState(0);
  const sequence=useRef(0);
  const downloadController=useRef<AbortController>();
  useEffect(()=>()=>downloadController.current?.abort(),[]);
  const [viewMode, setViewMode] = useState<DocumentViewMode>("grid");
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const isSearching = filters.query.trim().length > 0;
  const searchInput = useRef<HTMLInputElement>(null);
  const applyDocumentFilters = (values: DocumentListFilterValues) => { setPage(1); setFilters(values); };
  const bookmarks = useDocumentBookmarks(apiBase, token);

  const loadDocuments=useCallback(async(signal:AbortSignal)=>{
    const version=++sequence.current,current=()=>version===sequence.current&&!signal.aborted;
    if(filters.personalView){setLoading(false);return;}
    setLoading(true);setError("");setDocuments([]);setSearchResults([]);
    setMeta({page,limit:20,total:0,total_pages:0});setSearchMeta({page,limit:20,total:0,total_matches:0,total_documents:0,total_occurrences:0,total_pages:0});
    try{
      const endpoint=isSearching?apiBase+'/search?'+buildDocumentSearchQuery(filters,page):apiBase+'/documents?'+buildDocumentListQuery(filters,page);
      if(isSearching){
        const body=await readDocumentResource<SearchResponse>(endpoint,{headers:{authorization:'Bearer '+token},signal},response=>response.json());
        if(current()){setSearchResults(body.data);setSearchMeta(body.meta);}
      }else{
        const body=await readDocumentResource<{data:Document[];meta:Meta}>(endpoint,{headers:{authorization:'Bearer '+token},signal},response=>response.json());
        if(current()){setDocuments(body.data);setMeta(body.meta);}
      }
    }catch{
      if(current()){setDocuments([]);setSearchResults([]);setMeta({page,limit:20,total:0,total_pages:0});setSearchMeta({page,limit:20,total:0,total_matches:0,total_documents:0,total_occurrences:0,total_pages:0});setError(isSearching?'Không thể tìm kiếm tài liệu.':'Không thể tải danh sách tài liệu.');}
    }finally{if(current())setLoading(false);}
  },[filters,isSearching,page,token]);
  useEffect(()=>{const controller=new AbortController();void loadDocuments(controller.signal);return()=>controller.abort();},[loadDocuments,reload]);
  useEffect(() => { setViewMode(readDocumentViewPreference(window.localStorage)); }, []);
  useEffect(() => {
    const personalView = readPersonalDocumentView(new URLSearchParams(window.location.search).get("view"));
    if (personalView) setFilters((current) => ({ ...current, personalView }));
  }, []);
  useEffect(() => {
    const controller=new AbortController(),options={headers:{authorization:'Bearer '+token},signal:controller.signal};
    void Promise.all([
      readDocumentResource<{data:Option[]}>(apiBase+'/departments?status=ACTIVE',options,response=>response.json()),
      readDocumentResource<{data:Option[]}>(apiBase+'/categories?status=ACTIVE',options,response=>response.json()),
    ]).then(([departments,categories])=>{if(!controller.signal.aborted){setDepartments(departments.data??[]);setCategories(categories.data??[]);}})
      .catch(()=>{if(!controller.signal.aborted)setError('Không thể tải dữ liệu bộ lọc.');});
    return()=>controller.abort();
  },[token,reload]);


  async function download(id:string,name:string){
    downloadController.current?.abort();const controller=new AbortController();downloadController.current=controller;
    setDownloading(true);setError("");
    try{
      const blob=await readDocumentResource(apiBase+'/documents/'+id+'/download',{headers:{authorization:'Bearer '+token},signal:controller.signal},response=>response.blob());
      const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch{if(!controller.signal.aborted)setError('Không thể tải tài liệu. Vui lòng kiểm tra kết nối hoặc quyền truy cập và thử lại.');}
    finally{if(!controller.signal.aborted)setDownloading(false);}
  }

  function changeView(mode: DocumentViewMode) {
    setViewMode(mode);
    storeDocumentViewPreference(mode, window.localStorage);
  }

  return (
    <UserLayout title={filters.personalView === "recent" ? "Tài liệu gần đây" : filters.personalView === "bookmarks" ? "Tài liệu đã đánh dấu" : isSearching ? "Kết quả tìm kiếm" : "Kho tài liệu"} count={loading || filters.personalView ? undefined : isSearching ? searchMeta.total_documents : meta.total} activePath="/documents" pageActions={<>{!filters.personalView && !isSearching && <DocumentViewToggle value={viewMode} disabled={busy} onChange={changeView} />}<Link className="primary-btn" href="/documents/submissions?upload=1">Gửi tài liệu</Link></>}>
      <div className="document-list-page">

        <DocumentFiltersPanel values={filters} departments={departments} categories={categories} searchContent busy={busy} searchInput={searchInput}
          total={busy || error || filters.personalView ? undefined : isSearching ? searchMeta.total_documents : meta.total}
          onApply={applyDocumentFilters} onReset={() => applyDocumentFilters(emptyDocumentListFilters)} />
        {loading && <p className="document-empty" role="status">Đang tải danh sách tài liệu…</p>}
        {error && <div className="document-reading-feedback" role="alert"><p>{error}</p><button type="button" className="btn-secondary" disabled={busy} onClick={()=>setReload(value=>value+1)}>Thử tải lại danh sách</button></div>}
        {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
        {filters.personalView ? <RecentlyOpenedDocuments view={filters.personalView} /> : <>
        {!busy && !error && (isSearching ? searchResults.length === 0 : documents.length === 0) && <DocumentSearchEmpty searchInput={searchInput} hasQuery={isSearching}
          onClearFilters={countDocumentFilterFacets(filters) > 0 ? () => applyDocumentFilters(clearDocumentFilterFacets(filters)) : undefined} />}

        {!isSearching && viewMode === "grid" && <div className="grid-view">
          {documents.map((item) => {
            const fileType = documentFileTypePresentation(item.file_type, item.original_file_name);
            return <div className="card" key={item.id}>
              <div className="document-card-header">
                <div className={`card-icon ${fileType.iconClass}`} aria-label={`Loại tệp ${fileType.label}`}>{fileType.label}</div>
                <div className="document-list-actions">
                  {item.status === "READY" && <DocumentShareDialog apiBase={apiBase} documentId={item.id} token={token} canCreatePublic={false} listTitle={item.title} />}
                  <DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} />
                  <button type="button" className="document-file-action" disabled={busy || item.status !== "READY"} onClick={() => void download(item.id, item.original_file_name)} title="Tải xuống" aria-label={`Tải ${item.title}`}><AnimatedIcon name="download" size={20} /></button>
                </div>
              </div>
              <a href={`/documents/${item.id}`} className="card-title" title={item.title}>{item.title}</a>
              <ValidityBadge period={item.validity} />
              <div className="card-meta"><span>Mã: {item.document_code ?? "Không có"}</span><span>Quyền: <span className="badge active">{item.access_level === "PUBLIC" ? "Toàn công ty" : item.access_level === "DEPARTMENT" ? "Phòng ban" : "Hạn chế"}</span></span><span>{formatDocumentFileSize(item.file_size)}</span></div>
            </div>;
          })}
        </div>}
        {!isSearching && viewMode === "list" && documents.length > 0 && <div className="document-list-view">
          <table>
            <thead><tr><th>Tên tài liệu</th><th>Danh mục</th><th>Phòng ban</th><th>Loại</th><th>Kích thước</th><th>Cập nhật</th><th>Quyền</th><th>Thao tác</th></tr></thead>
            <tbody>{documents.map((item) => <tr key={item.id}>
              <td><a href={`/documents/${item.id}`}>{item.title}</a><small>{item.document_code ?? "Không có mã"}</small><ValidityBadge period={item.validity} /></td>
              <td>{documentMasterDataPresentation(item.category_id, categories)}</td>
              <td>{documentMasterDataPresentation(item.department_id, departments)}</td>
              <td><span className={`document-file-type ${item.file_type.toLowerCase()}`}>{item.file_type}</span></td>
              <td>{formatDocumentFileSize(item.file_size)}</td>
              <td>{formatDocumentDate(item.updated_at)}</td>
              <td><span className="badge active">{item.access_level === "PUBLIC" ? "Toàn công ty" : item.access_level === "DEPARTMENT" ? "Phòng ban" : "Hạn chế"}</span></td>
              <td><div className="document-list-actions">
                {item.status === "READY" && <DocumentShareDialog apiBase={apiBase} documentId={item.id} token={token} canCreatePublic={false} listTitle={item.title} />}
                <DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} />
                <button type="button" className="document-file-action" disabled={busy || item.status !== "READY"} onClick={() => void download(item.id, item.original_file_name)} title="Tải xuống" aria-label={`Tải ${item.title}`}><AnimatedIcon name="download" size={20} /></button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {isSearching && searchResults.length > 0 && <section className="repository-search-results" aria-label="Kết quả tìm theo tên và nội dung">
          <p className="repository-search-summary">{searchMeta.total_matches} vị trí phù hợp trong {searchMeta.total_documents} tài liệu</p>
          {Array.from(new Set(searchResults.map(result => result.document_id)), id => {
            const results = searchResults.filter(result => result.document_id === id);
            const item = results[0]!;
            return (
            <article key={`${item.match_type}:${item.chunk_id ?? item.document_id}`}>
              <div className="repository-search-result-heading">
                <a href={`/documents/${item.document_id}`}>{item.title}</a>
                <span>{item.match_type === "CHUNK" ? "Nội dung" : "Tên / mô tả"}</span>
                <DocumentShareDialog apiBase={apiBase} documentId={item.document_id} token={token} canCreatePublic={false} listTitle={item.title} />
              </div>
              <div className="repository-search-result-meta">
                {item.document_code && <span>Mã: {item.document_code}</span>}
                {item.section_title && <span>Mục: {item.section_number ? `${item.section_number} ` : ""}{item.section_title}</span>}
                {item.page_number && <span>Trang {item.page_number}</span>}
              </div>
              {results.slice(0, 2).map((result, index) => <p key={index}>{result.excerpt}</p>)}
              {results.length > 2 && <details>
                <summary>Xem thêm {results.length - 2} vị trí</summary>
                {results.slice(2).map((result, index) => <p key={index}>{result.page_number && <strong>Trang {result.page_number} · </strong>}{result.excerpt}</p>)}
              </details>}
            </article>
          ); })}
        </section>}
        <nav className="user-pagination" aria-label="Phân trang tài liệu"><span>{loading ? "—" : <>Trang {isSearching ? searchMeta.page : meta.page}/{Math.max(isSearching ? searchMeta.total_pages : meta.total_pages, 1)} · {isSearching ? `${searchMeta.total_matches} vị trí` : `${meta.total} tài liệu`}</>}</span><div><button type="button" disabled={busy || page <= 1} onClick={() => setPage((current) => current - 1)}>Trước</button><button type="button" disabled={busy || page >= (isSearching ? searchMeta.total_pages : meta.total_pages)} onClick={() => setPage((current) => current + 1)}>Sau</button></div></nav>
        </>}
      </div>
    </UserLayout>
  );
}
