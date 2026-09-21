"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChatDto, ChatListResponse, FeedbackReason } from "@document-rag/contracts";
import AdminLayout from "./AdminLayout";
import UserLayout from "./UserLayout";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const reasons: Array<{ value: FeedbackReason; label: string }> = [
  { value: "WRONG_SOURCE", label: "Nguồn không đúng" },
  { value: "MISSING_INFORMATION", label: "Thiếu thông tin" },
  { value: "IRRELEVANT", label: "Câu trả lời không liên quan" },
  { value: "OTHER", label: "Lý do khác" },
];

export default function ChatHistoryView({ admin = false }: { admin?: boolean }) {
  const [chats, setChats] = useState<ChatDto[]>([]);
  const [selected, setSelected] = useState<ChatDto>();
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedbackMode, setFeedbackMode] = useState<"" | "NOT_HELPFUL">("");
  const [reason, setReason] = useState<FeedbackReason>("WRONG_SOURCE");
  const [comment, setComment] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");

  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${apiBase}/chats?page=${page}&limit=20`, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error();
      const body = await response.json() as ChatListResponse;
      setChats(body.data); setTotalPages(Math.max(body.meta.total_pages, 1));
    } catch { setError("Không thể tải lịch sử hỏi đáp."); }
    finally { setBusy(false); }
  }, [page, token]);
  useEffect(() => { void load(); }, [load]);

  async function openChat(id: string) {
    setBusy(true); setError(""); setFeedbackMode(""); setFeedbackMessage("");
    try { const response = await fetch(`${apiBase}/chats/${id}`, { headers: { authorization: `Bearer ${token}` } }); if (!response.ok) throw new Error(); setSelected((await response.json() as { data: ChatDto }).data); }
    catch { setError("Không thể mở lượt hỏi đáp này."); }
    finally { setBusy(false); }
  }

  async function sendFeedback(rating: "HELPFUL" | "NOT_HELPFUL") {
    if (!selected) return;
    setBusy(true); setFeedbackMessage("");
    try {
      const response = await fetch(`${apiBase}/feedback`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ chat_id: selected.id, rating, ...(rating === "NOT_HELPFUL" ? { reason, ...(comment.trim() ? { comment: comment.trim() } : {}) } : {}) }) });
      if (!response.ok) throw new Error();
      setFeedbackMessage("Đã lưu phản hồi của bạn."); setFeedbackMode(""); setComment("");
    } catch { setFeedbackMessage("Không thể lưu phản hồi. Vui lòng kiểm tra lý do và thử lại."); }
    finally { setBusy(false); }
  }

  const Layout = admin ? AdminLayout : UserLayout;
  return <Layout title="Lịch sử hỏi đáp" activePath={admin ? "/admin/history" : "/history"}>
    <div className={`history-page${selected ? " history-page-with-detail" : ""}`}>
      {error && <p className="error" role="alert">{error}</p>}
      <section className="history-list" aria-label="Danh sách lịch sử">
        {!busy && chats.length === 0 && <p>Chưa có lượt hỏi đáp nào.</p>}
        {chats.map((chat) => <button type="button" key={chat.id} className={selected?.id === chat.id ? "active" : ""} onClick={() => void openChat(chat.id)}>
          <strong>{chat.question}</strong><span>{new Date(chat.created_at).toLocaleString("vi-VN")} · {chat.status}</span>
        </button>)}
        <div className="history-pagination"><button className="secondary" disabled={busy || page <= 1} onClick={() => setPage((value) => value - 1)}>Trang trước</button><span>Trang {page}/{totalPages}</span><button className="secondary" disabled={busy || page >= totalPages} onClick={() => setPage((value) => value + 1)}>Trang sau</button></div>
      </section>
      {selected && <section className="history-detail" aria-live="polite">
          <span className="rag-status">{selected.status}</span><h3>{selected.question}</h3><p className="history-answer">{selected.answer ?? "Không có câu trả lời."}</p>
          {selected.citations_unavailable && <p className="history-source-unavailable">Một hoặc nhiều nguồn không còn khả dụng do trạng thái hoặc quyền truy cập đã thay đổi.</p>}
          {selected.citations.map((citation) => <article className="history-citation" key={citation.chunk_id}><a href={`${admin ? "/admin/documents" : "/documents"}/${citation.document_id}`}>{citation.document_title}</a>{citation.page_number && <span>Trang {citation.page_number}</span>}<p>{citation.excerpt}</p></article>)}
          {!admin && <div className="history-feedback"><h4>Câu trả lời này có hữu ích không?</h4><div><button disabled={busy} className="secondary" onClick={() => void sendFeedback("HELPFUL")}>Hữu ích</button><button disabled={busy} className="secondary" onClick={() => setFeedbackMode("NOT_HELPFUL")}>Chưa chính xác</button></div>
            {feedbackMode && <div className="history-feedback-form"><label>Lý do<select value={reason} onChange={(event) => setReason(event.target.value as FeedbackReason)}>{reasons.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Ghi chú<textarea maxLength={2000} rows={3} value={comment} onChange={(event) => setComment(event.target.value)} /></label><button className="btn-action" disabled={busy || (reason === "OTHER" && !comment.trim())} onClick={() => void sendFeedback("NOT_HELPFUL")}>Gửi phản hồi</button></div>}
            {feedbackMessage && <p aria-live="polite">{feedbackMessage}</p>}
          </div>}
      </section>}
    </div>
  </Layout>;
}
