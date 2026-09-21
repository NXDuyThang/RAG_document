"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import type { RagResponse } from "@document-rag/contracts";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const sampleQuestions = ["Tôi có thể xem bao nhiêu tài liệu?", "Liệt kê danh sách tài liệu tôi có thể xem"];

interface ChatTurn {
  id: number;
  question: string;
  response?: RagResponse["data"];
  error?: string;
}

export default function FloatingDocumentChat({ documentBasePath = "/documents" }: { documentBasePath?: string }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string>();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const nextTurnId = useRef(1);
  const conversationEndRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    conversationEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [open, turns]);

  useEffect(() => {
    if (open) questionRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !expanded) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open, expanded]);

  async function sendQuestion(normalizedQuestion: string) {
    if (!normalizedQuestion || busy) return;

    const turnId = nextTurnId.current++;
    setQuestion("");
    setTurns((current) => [...current, { id: turnId, question: normalizedQuestion }]);
    setBusy(true);

    try {
      const token = sessionStorage.getItem("access_token") ?? "";
      const response = await fetch(`${apiBase}/rag/query`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ question: normalizedQuestion, ...(sessionId ? { session_id: sessionId } : {}) }),
      });
      if (!response.ok) throw new Error();

      const body = await response.json() as RagResponse;
      setSessionId(body.data.session_id);
      setTurns((current) => current.map((turn) => turn.id === turnId ? { ...turn, response: body.data } : turn));
    } catch {
      setTurns((current) => current.map((turn) => turn.id === turnId
        ? { ...turn, error: "Không thể trả lời lúc này. Vui lòng thử lại sau." }
        : turn));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void sendQuestion(question.trim());
  }

  function handleQuestionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion(question.trim());
    }
  }

  function startNewConversation() {
    if (busy) return;
    setQuestion("");
    setSessionId(undefined);
    setTurns([]);
    questionRef.current?.focus();
  }

  return <div className="floating-document-chat">
    {open && <section id="document-chat-panel" className={`rag-chatbox ${expanded ? "rag-chatbox-expanded" : ""}`} role="dialog" aria-label="Chat với tài liệu">
      <header className="rag-chatbox-header">
        <div>
          <h3>Trợ lý tài liệu</h3>
          <p>Trả lời có nguồn từ tài liệu bạn được phép đọc.</p>
        </div>
        <div className="rag-chatbox-actions">
          {turns.length > 0 && <button type="button" onClick={startNewConversation} disabled={busy}>Chat mới</button>}
          <button type="button" className="rag-chatbox-icon" onClick={() => setExpanded((current) => !current)} aria-label={expanded ? "Thu nhỏ khung chat" : "Mở rộng toàn màn hình"} title={expanded ? "Thu nhỏ khung chat" : "Mở rộng toàn màn hình"}>
            {expanded
              ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3v6H3M15 21v-6h6M3 9l6-6M21 15l-6 6" /></svg>
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 9H3V3M15 15h6v6M3 3l6 6M21 21l-6-6" /></svg>}
          </button>
          <button type="button" className="rag-chatbox-icon rag-chatbox-close" onClick={() => { setOpen(false); setExpanded(false); }} aria-label="Đóng chatbox" title="Đóng chatbox">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </div>
      </header>

      <div className="rag-conversation" aria-live="polite" aria-busy={busy}>
        {turns.length === 0 && <div className="rag-chat-empty">
          <span aria-hidden="true">✦</span>
          <h4>Bạn muốn tìm hiểu điều gì?</h4>
          <p>Đặt câu hỏi về nội dung trong kho tài liệu của bạn.</p>
          <div className="rag-suggestions">{sampleQuestions.map((sample) => <button key={sample} type="button" onClick={() => void sendQuestion(sample)} disabled={busy}>{sample}</button>)}</div>
        </div>}

        {turns.map((turn) => <div className="rag-turn" key={turn.id}>
          <div className="rag-message rag-message-user">
            <span className="rag-message-label">Bạn</span>
            <p>{turn.question}</p>
          </div>

          {turn.response && <div className={`rag-message rag-message-assistant ${turn.response.status === "NO_CONTEXT" ? "no-context" : ""}`}>
            <div className="rag-message-heading">
              <span className="rag-message-label">Trợ lý tài liệu</span>
              <span className="rag-status">{turn.response.status === "COMPLETED" ? "Có nguồn" : turn.response.status === "CATALOG" ? "Danh mục" : "Không đủ nguồn"}</span>
            </div>
            <p className="rag-answer-text">{turn.response.answer}</p>
            {turn.response.documents && turn.response.documents.length > 0 && <ol className="rag-document-list">{turn.response.documents.map((document) => <li key={document.document_id}><a href={`${documentBasePath}/${document.document_id}`}>{document.document_title}</a>{document.document_code && <span> · {document.document_code}</span>}</li>)}</ol>}
            {turn.response.citations.length > 0 && <details className="rag-citations">
              <summary>Nguồn trích dẫn ({turn.response.citations.length})</summary>
              {turn.response.citations.map((citation, index) => <article key={`${citation.chunk_id}:${index}`}>
                <a href={`${documentBasePath}/${citation.document_id}`}>{citation.document_title}</a>
                <div>
                  {citation.document_code && <span>Mã {citation.document_code}</span>}
                  {citation.version && <span>Phiên bản {citation.version}</span>}
                  {citation.page_number && <span>Trang {citation.page_number}</span>}
                </div>
                <p>{citation.excerpt}</p>
              </article>)}
            </details>}
          </div>}

          {turn.error && <div className="rag-message rag-message-error" role="alert">
            <span className="rag-message-label">Trợ lý tài liệu</span>
            <p>{turn.error}</p>
          </div>}

          {!turn.response && !turn.error && <div className="rag-message rag-message-assistant rag-message-loading">
            <span className="rag-message-label">Trợ lý tài liệu</span>
            <p><span className="rag-typing-dot" /><span className="rag-typing-dot" /><span className="rag-typing-dot" /><span className="sr-only">Đang tìm nguồn và soạn câu trả lời</span></p>
          </div>}
        </div>)}
        <div ref={conversationEndRef} />
      </div>

      <form className="rag-composer" onSubmit={submit}>
        <label className="sr-only" htmlFor="floating-rag-question">Nhập câu hỏi</label>
        <div className="rag-composer-field">
          <textarea
            ref={questionRef}
            id="floating-rag-question"
            value={question}
            maxLength={3000}
            rows={2}
            placeholder="Nhập câu hỏi về tài liệu…"
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={handleQuestionKeyDown}
            disabled={busy}
          />
          <button type="submit" className="rag-send-button" disabled={busy || !question.trim()} aria-label="Gửi câu hỏi" title="Gửi câu hỏi">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          </button>
        </div>
        <div className="rag-composer-hint"><span>Enter để gửi · Shift+Enter để xuống dòng</span><span>{question.length}/3000</span></div>
      </form>
    </section>}

    {!open && <button
      type="button"
      className="rag-floating-launcher"
      onClick={() => setOpen(true)}
      aria-label="Mở chat với tài liệu"
      aria-expanded={false}
      aria-controls="document-chat-panel"
    >
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" /><path d="M8 9h8M8 13h5" /></svg>
    </button>}
  </div>;
}
