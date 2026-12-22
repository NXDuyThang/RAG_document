"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { AuditLogDto, AuditLogListResponse } from "@document-rag/contracts";
import DocumentReloadButton from "./DocumentReloadButton";
import AnimatedIcon from "./AnimatedIcon";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const empty = { action: "", outcome: "", actor_query: "", resource_query: "", resource_type: "", from: "", to: "" };
const actions: Record<string, string> = {
  LOGIN: "Đăng nhập (nhật ký cũ)", LOGIN_SUCCESS: "Đăng nhập", LOGIN_FAILED: "Đăng nhập thất bại",
  USER_CREATED: "Tạo tài khoản", USER_STATUS_CHANGED: "Khóa / mở tài khoản", USER_SECURITY_UPDATED: "Đổi quyền tài khoản",
  PROFILE_UPDATED: "Cập nhật hồ sơ", PASSWORD_UPDATED: "Đổi mật khẩu",
  DOCUMENT_UPLOADED: "Tải tài liệu lên", DOCUMENT_UPDATED: "Cập nhật tài liệu", DOCUMENT_DELETED: "Xóa tài liệu", DOCUMENT_DOWNLOADED: "Tải tài liệu xuống",
  DOCUMENT_SUBMITTED: "Gửi tài liệu", DOCUMENT_SUBMISSION_APPROVED: "Duyệt tài liệu", DOCUMENT_SUBMISSION_REJECTED: "Từ chối tài liệu",
  DOCUMENT_SUBMISSION_RESUBMITTED: "Gửi lại tài liệu", DOCUMENT_SUBMISSION_UPDATED: "Sửa bản gửi", DOCUMENT_SUBMISSION_WITHDRAWN: "Hủy gửi", DOCUMENT_SUBMISSION_DOWNLOADED: "Tải bản gửi xuống",
  DOCUMENT_VERSION_UPLOADED: "Tải phiên bản tài liệu mới", DOCUMENT_VERSION_DOWNLOADED: "Tải phiên bản tài liệu xuống", DOCUMENT_RETRY_REQUESTED: "Yêu cầu xử lý lại tài liệu", DOCUMENT_STRUCTURED_CONTENT_UPDATED: "Sửa nội dung trích xuất",
  DOCUMENT_PUBLIC_SHARE_CREATED: "Chia sẻ tài liệu ra ngoài", DOCUMENT_PUBLIC_SHARE_UPDATED: "Sửa cài đặt chia sẻ", DOCUMENT_PUBLIC_SHARE_REVOKED: "Thu hồi liên kết chia sẻ",
  DOCUMENT_RELATION_CREATED: "Thêm liên kết tài liệu", DOCUMENT_RELATION_DELETED: "Xóa liên kết tài liệu",
  CHAT_HISTORY_LIST_VIEWED: "Xem lịch sử hỏi đáp", CHAT_HISTORY_DETAIL_VIEWED: "Xem chi tiết hỏi đáp",
};
const resourceTypes: Record<string, string> = { document: "Tài liệu", user: "Tài khoản", auth: "Đăng nhập", document_relation: "Liên kết tài liệu", chat: "Hỏi đáp", feedback: "Đánh giá câu trả lời" };

export default function AuditLogList() {
  const [draft,setDraft]=useState(empty),[filters,setFilters]=useState(empty),[page,setPage]=useState(1);
  const [rows,setRows]=useState<AuditLogDto[]>([]),[meta,setMeta]=useState({total:0,total_pages:0});
  const [loading,setLoading]=useState(true),[error,setError]=useState("");
  const sequence=useRef(0);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const version=++sequence.current;const current=()=>version===sequence.current&&!signal?.aborted;
    setLoading(true);setError("");
    try {
      const query=new URLSearchParams({page:String(page),limit:"20"});
      for(const [key,value] of Object.entries(filters)) if(value.trim()) query.set(key,key==="from"||key==="to"?new Date(value+(key==="from"?"T00:00:00":"T23:59:59.999")).toISOString():value.trim());
      const response=await fetch(`${apiBase}/audit-logs?${query}`,{headers:{authorization:`Bearer ${sessionStorage.getItem("access_token")??""}`},cache:"no-store",signal});
      if(!response.ok)throw new Error(response.status===403?"Chỉ Admin được xem nhật ký hoạt động.":response.status===401?"Phiên đăng nhập đã hết hạn.":"Không tải được nhật ký. Kiểm tra bộ lọc hoặc thử lại.");
      const body=await response.json() as AuditLogListResponse;
      if(current()){setRows(body.data);setMeta(body.meta);}
    }catch(reason){if(current()){setRows([]);setMeta({total:0,total_pages:0});setError(reason instanceof Error?reason.message:"Không tải được nhật ký.");}}
    finally{if(current())setLoading(false);}
  },[filters,page]);
  useEffect(()=>{const controller=new AbortController();void load(controller.signal);return()=>controller.abort();},[load]);
  function apply(event:FormEvent){event.preventDefault();setPage(1);setFilters({...draft});}
  return <section className="audit-log-page" aria-label="Tra cứu nhật ký hoạt động">
    <div className="feature-panel">
    <div className="feature-panel-heading"><div className="feature-inline"><span className="feature-icon"><AnimatedIcon name="search" size={20} /></span><h2>Tra cứu hoạt động</h2></div><DocumentReloadButton ariaLabel="Làm mới nhật ký hoạt động" onReload={()=>load()} loading={loading} /></div>
    <form className="audit-log-filters" onSubmit={apply}>
      <label>Thao tác<select aria-label="Thao tác" value={draft.action} onChange={e=>setDraft({...draft,action:e.target.value})}><option value="">Tất cả thao tác</option>{Object.entries(actions).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>Kết quả<select aria-label="Kết quả" value={draft.outcome} onChange={e=>setDraft({...draft,outcome:e.target.value})}><option value="">Tất cả kết quả</option><option value="SUCCESS">Thành công</option><option value="FAILURE">Thất bại</option></select></label>
      <details className="audit-advanced"><summary>Bộ lọc nâng cao</summary><div className="audit-log-filters">
      <label>Từ ngày<input type="date" value={draft.from} max={draft.to||undefined} onChange={e=>setDraft({...draft,from:e.target.value})} /></label>
      <label>Đến ngày<input type="date" value={draft.to} min={draft.from||undefined} onChange={e=>setDraft({...draft,to:e.target.value})} /></label>
      <label>Người thực hiện<input value={draft.actor_query} onChange={e=>setDraft({...draft,actor_query:e.target.value})} placeholder="Tên hoặc tên đăng nhập" maxLength={120} /></label>
      <label>Tài liệu / tài khoản liên quan<input value={draft.resource_query} onChange={e=>setDraft({...draft,resource_query:e.target.value})} placeholder="Tên tài liệu, mã tài liệu hoặc tài khoản" maxLength={120} /></label>
      <label>Loại đối tượng<select aria-label="Loại đối tượng" value={draft.resource_type} onChange={e=>setDraft({...draft,resource_type:e.target.value})}><option value="">Tất cả đối tượng</option>{Object.entries(resourceTypes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      </div></details>
      <div className="audit-log-filter-actions"><button type="submit" className="btn-submit" disabled={loading}><AnimatedIcon name="search" size={16} />Áp dụng</button><button type="button" className="btn-secondary" disabled={loading} onClick={()=>{setDraft(empty);setFilters({...empty});setPage(1);}}><AnimatedIcon name="close" size={16} />Xóa bộ lọc</button></div>
    </form>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="feature-panel audit-log-results">
    <div className="feature-panel-heading"><h2 className="feature-inline"><AnimatedIcon name="list" size={19} />Kết quả tra cứu</h2><p className="audit-log-count" role="status">{loading?"Đang tải nhật ký…":`${meta.total.toLocaleString("vi-VN")} hoạt động`}</p></div>
    {!loading&&meta.total_pages>500&&<p className="audit-log-count">Chỉ hiển thị tối đa 500 trang. Hãy lọc theo ngày hoặc thao tác để thu hẹp kết quả.</p>}
    {!loading&&!error&&!rows.length&&<p className="feature-empty"><span className="feature-icon"><AnimatedIcon name="search" size={22} /></span>Không có hoạt động phù hợp với bộ lọc.</p>}
    {!loading&&rows.length>0&&<div className="audit-log-table" role="region" aria-label="Danh sách nhật ký" tabIndex={0}><table><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng tác động</th><th>Kết quả</th><th>Chi tiết</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}>
      <td><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString("vi-VN")}</time></td>
      <td>{row.actor_name??(row.actor_user_id?"Tài khoản đã xóa":"Hệ thống / chưa xác định")}{row.actor_username&&<small>@{row.actor_username}</small>}</td>
      <td>{actions[row.action]??"Thao tác khác"}</td>
      <td>{row.resource_name??(row.resource_id?(["document","user"].includes(row.resource_type.toLowerCase())?"Đối tượng đã xóa / không còn khả dụng":"Chưa có tên đối tượng"):"—")}<small>{resourceTypes[row.resource_type.toLowerCase()]??"Đối tượng khác"}{row.resource_code?` · ${row.resource_code}`:""}</small></td>
      <td><span className={`audit-log-outcome ${row.outcome==="SUCCESS"?"is-success":"is-failure"}`}><AnimatedIcon name={row.outcome==="SUCCESS"?"check":"close"} size={14} />{row.outcome==="SUCCESS"?"Thành công":"Thất bại"}</span></td>
      <td><details className="audit-log-technical"><summary>Xem mã</summary><dl><dt>Thao tác</dt><dd>{row.action}</dd><dt>ID người thực hiện</dt><dd>{row.actor_user_id??"—"}</dd><dt>ID đối tượng</dt><dd>{row.resource_id??"—"}</dd><dt>Mã yêu cầu</dt><dd>{row.request_id}</dd></dl></details></td>
    </tr>)}</tbody></table></div>}
    <nav className="audit-log-pagination" aria-label="Phân trang nhật ký"><span>Trang {page}/{Math.max(1,meta.total_pages)}</span><div><button type="button" className="btn-secondary" disabled={loading||page<=1} onClick={()=>setPage(page-1)}><AnimatedIcon name="arrow" size={16} direction="left" />Trước</button><button type="button" className="btn-secondary" disabled={loading||page>=meta.total_pages||page>=500} onClick={()=>setPage(page+1)}>Sau<AnimatedIcon name="arrow" size={16} /></button></div></nav>
    </div>
  </section>;
}
