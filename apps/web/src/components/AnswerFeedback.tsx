// Lucian UX/UI Prompt #022 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#022
"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { FeedbackRating, FeedbackReason } from "@document-rag/contracts";
import AnimatedIcon from "./AnimatedIcon";
import { expireSession } from "./sessionRecovery";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const heartPath = "M26 45S5 33 5 18.5C5 11.6 10.4 7 16.4 7c4.3 0 7.6 2.3 9.6 5.6C28 9.3 31.3 7 35.6 7 41.6 7 47 11.6 47 18.5 47 33 26 45 26 45z";
const heartDots = Array.from({ length: 7 }, (_, index) => index);
const reasons: { value: FeedbackReason; label: string }[] = [
  { value: "WRONG_SOURCE", label: "Nguồn không đúng" },
  { value: "MISSING_INFORMATION", label: "Thiếu thông tin" },
  { value: "IRRELEVANT", label: "Câu trả lời không liên quan" },
  { value: "OTHER", label: "Lý do khác" },
];

export default function AnswerFeedback({ chatId, token, disabled }: { chatId: string; token: string; disabled?: boolean }) {
  const formId = useId();
  const [rating, setRating] = useState<FeedbackRating>();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<FeedbackReason>("WRONG_SOURCE"), [comment, setComment] = useState("");
  const [message, setMessage] = useState(""), [error, setError] = useState(false);
  const pending = useRef(false), controller = useRef<AbortController>();
  const negativeButton = useRef<HTMLButtonElement>(null);
  function closeForm() { setOpen(false); negativeButton.current?.focus(); }
  useEffect(() => () => { controller.current?.abort(); }, []);
  async function save(value: FeedbackRating) {
    if (pending.current || disabled || (value === "NOT_HELPFUL" && reason === "OTHER" && !comment.trim())) return;
    if (value === "HELPFUL" && rating === value) { setOpen(false); return; }
    pending.current = true; setBusy(true); setMessage(""); setError(false);
    const request = new AbortController(); controller.current = request;
    try {
      const response = await fetch(`${apiBase}/feedback`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ chat_id: chatId, rating: value, ...(value === "NOT_HELPFUL" ? { reason, ...(comment.trim() ? { comment: comment.trim() } : {}) } : {}) }), signal: request.signal });
      if (response.status === 401) { expireSession(); return; }
      if (!response.ok) throw new Error();
      if (!request.signal.aborted) { setRating(value); setOpen(false); setComment(""); setMessage("Đã lưu đánh giá."); }
    } catch { if (!request.signal.aborted) { setError(true); setMessage("Chưa lưu được đánh giá. Vui lòng thử lại."); } }
    finally { if (!request.signal.aborted) setBusy(false); pending.current = false; }
  }
  function submit(event: FormEvent) { event.preventDefault(); void save("NOT_HELPFUL"); }
  return <div className="answer-feedback" data-chat-id={chatId} aria-busy={busy}>
    <div className="answer-feedback-toolbar" role="group" aria-label="Đánh giá câu trả lời">
      <button type="button" className="answer-feedback-icon ux u022" aria-label="Câu trả lời hữu ích" title="Hữu ích" aria-pressed={rating === "HELPFUL"} disabled={disabled || busy} onClick={() => void save("HELPFUL")}>
        <span className="u022-ring" aria-hidden="true" />
        <span className="u022-particles" aria-hidden="true">{heartDots.map(dot => <span key={dot}><i /><i /></span>)}</span>
        <svg className="u022-heart" viewBox="0 0 52 52" aria-hidden="true">
          <defs><linearGradient id={`${formId}-heart`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FF7A93" /><stop offset="1" stopColor="#F0264D" /></linearGradient></defs>
          <path className="u022-f" fill={`url(#${formId}-heart)`} d={heartPath} />
          <path className="u022-o" d={heartPath} />
        </svg>
      </button>
      <button ref={negativeButton} type="button" className="answer-feedback-icon" aria-label="Câu trả lời chưa hữu ích" title="Chưa hữu ích" aria-pressed={rating === "NOT_HELPFUL"} aria-expanded={open} aria-controls={formId} disabled={disabled || busy} onClick={() => { setOpen(!open); setMessage(""); }}><AnimatedIcon name="dislike" size={19} /></button>
      {busy && <span className="answer-feedback-message" role="status">Đang lưu…</span>}
      {message && <span className={`answer-feedback-message${error ? " is-error" : ""}`} role={error ? "alert" : "status"}>{message}</span>}
    </div>
    {open && <form id={formId} className="answer-feedback-form" aria-label="Phản hồi cho câu trả lời này" onSubmit={submit} onKeyDown={event => { if (event.key === "Escape" && !busy) { event.stopPropagation(); closeForm(); } }}>
      <p>Bạn muốn cải thiện điều gì ở câu trả lời này?</p>
      <label htmlFor={`${formId}-reason`}>Lý do</label><select id={`${formId}-reason`} disabled={disabled || busy} value={reason} onChange={event => setReason(event.target.value as FeedbackReason)}>{reasons.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
      <label htmlFor={`${formId}-comment`}>Ghi chú {reason === "OTHER" ? "(bắt buộc)" : "(không bắt buộc)"}</label><textarea id={`${formId}-comment`} disabled={disabled || busy} required={reason === "OTHER"} maxLength={2000} rows={3} value={comment} placeholder="Chia sẻ điều cần sửa hoặc bổ sung…" onChange={event => setComment(event.target.value)} />
      <div className="answer-feedback-actions"><button type="button" className="btn-secondary" disabled={busy} onClick={closeForm}>Hủy</button><button type="submit" className="btn-submit" disabled={disabled || busy || (reason === "OTHER" && !comment.trim())}>{busy ? "Đang lưu…" : "Gửi đánh giá"}</button></div>
    </form>}
  </div>;
}
