"use client";

import AnimatedIcon from "./AnimatedIcon";
import AnswerContent from "./AnswerContent";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import type { ChatDto, ChatListResponse, ChatSessionDto, ChatSessionListResponse, FeedbackReason, RagCitationDto, RagResponse, RagProgressStage } from "@document-rag/contracts";
import AdminLayout from "./AdminLayout";
import UserLayout from "./UserLayout";
import { buildRagQuestionRequest, createChatSessionId, isRepeatedRagQuestion, type RagQuestionRequest } from "./questionAnswerRequest";
import { RagRequestError, ragStageLabels, readRagResponse } from "./ragTransport";
import { SESSION_EXPIRING_EVENT, clearQuestionDraft, expireSession, restoreQuestionDraft, saveQuestionDraft, tokenOwner } from "./sessionRecovery";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const sampleQuestions = ["Hệ thống có bao nhiêu loại tài liệu?", "Liệt kê các phòng ban trong hệ thống", "Tôi có thể xem bao nhiêu tài liệu?", "Liệt kê danh sách tài liệu tôi có thể xem"];
const documentSampleQuestions = ["Tài liệu này nói về nội dung gì?", "Các điểm chính của tài liệu này là gì?", "Tài liệu này có yêu cầu hoặc thời hạn nào?"];
const reasons: Array<{ value: FeedbackReason; label: string }> = [
  { value: "WRONG_SOURCE", label: "Nguồn không đúng" },
  { value: "MISSING_INFORMATION", label: "Thiếu thông tin" },
  { value: "IRRELEVANT", label: "Câu trả lời không liên quan" },
  { value: "OTHER", label: "Lý do khác" },
];

interface ChatTurn {
  id: number;
  question: string;
  response?: RagResponse["data"];
  error?: string;
  stage?: RagProgressStage;
  retryRequest?: RagQuestionRequest;
  retryAt?: number;
}

const statusLabel: Record<ChatDto["status"] | RagResponse["data"]["status"], string | null> = {
  COMPLETED: null,
  CATALOG: "Danh mục",
  CONVERSATION: "Trả lời thông thường",
  NO_CONTEXT: null,
  FAILED: "Không thành công",
};

export default function QuestionAnswerView({ admin = false, documentScope }: { admin?: boolean; documentScope?: { id: string; title: string } }) {
  const [openingHistory, setOpeningHistory] = useState(false);
  const [chats, setChats] = useState<ChatSessionDto[]>([]);
  const [historyTurns, setHistoryTurns] = useState<ChatDto[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [selected, setSelected] = useState<ChatDto>();
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [question, setQuestion] = useState("");
  const [confirmRepeat, setConfirmRepeat] = useState(false);
  const [sessionId, setSessionId] = useState<string>();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const pendingQuestion = useRef("");
  const sending = useRef(false);
  const requestController = useRef<AbortController>();
  const [feedbackMode, setFeedbackMode] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [reason, setReason] = useState<FeedbackReason>("WRONG_SOURCE");
  const [comment, setComment] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const nextTurnId = useRef(1);
  const conversationEndRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  useEffect(() => {
    const restored = token ? restoreQuestionDraft(sessionStorage, window.location.pathname, tokenOwner(token)) : "";
    if (restored) setQuestion(restored);
    const save = () => saveQuestionDraft(sessionStorage, window.location.pathname, tokenOwner(token), questionRef.current?.value || pendingQuestion.current);
    window.addEventListener(SESSION_EXPIRING_EVENT, save);
    return () => { window.removeEventListener(SESSION_EXPIRING_EVENT, save); requestController.current?.abort(); };
  }, [token]);
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const timer = setInterval(() => { const timestamp = Date.now(); setNow(timestamp); if (timestamp >= cooldownUntil) clearInterval(timer); }, 1000);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const loadHistory = useCallback(async () => {
    if (!token) { setHistoryLoading(false); expireSession(); return; }
    setHistoryLoading(true); setHistoryError("");
    try {
      const response = await fetch(`${apiBase}/chat-sessions?page=${page}&limit=20`, { headers: { authorization: `Bearer ${token}` } });
      if (response.status === 401) { expireSession(); return; }
      if (!response.ok) throw new Error();
      const body = await response.json() as ChatSessionListResponse;
      setChats(body.data); setTotalPages(Math.max(body.meta.total_pages, 1));
    } catch { setHistoryError("Không thể tải lịch sử hỏi đáp."); }
    finally { setHistoryLoading(false); }
  }, [page, token]);

  useEffect(() => { if (!documentScope) void loadHistory(); }, [documentScope, loadHistory]);
  useEffect(() => { conversationEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);
  useEffect(() => {
    const textarea = questionRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [question]);

  async function openChat(id: string, older = false) {
    if (asking || openingHistory) return;
    setOpeningHistory(true);
    setHistoryError(""); setFeedbackMode(false); setFeedbackMessage("");
    try {
      const nextPage = older ? historyPage + 1 : 1;
      const response = await fetch(`${apiBase}/chats?session_id=${encodeURIComponent(id)}&page=${nextPage}&limit=100`, { headers: { authorization: `Bearer ${token}` } });
      if (response.status === 401) { expireSession(); return; }
      if (!response.ok) throw new Error();
      const body = await response.json() as ChatListResponse;
      if (!older && body.data.length === 0) throw new Error("Conversation unavailable");
      const chronological = [...body.data].reverse();
      setHistoryTurns((current) => older ? [...new Map([...chronological, ...current].map((chat) => [chat.id, chat])).values()] : chronological);
      setHistoryPage(nextPage); setHistoryHasMore(nextPage < body.meta.total_pages);
      if (!older) {
        setSelected(body.data[0]); setTurns([]); setSessionId(id); setConfirmRepeat(false);
      }
    } catch { setHistoryError("Không thể mở cuộc trò chuyện này."); }
    finally { setOpeningHistory(false); }
  }

  async function sendQuestion(normalizedQuestion: string, retryRequest?: RagQuestionRequest, repeatConfirmed = false) {
    if (!normalizedQuestion || sending.current || openingHistory || Date.now() < cooldownUntil) return;
    pendingQuestion.current = normalizedQuestion;
    saveQuestionDraft(sessionStorage, window.location.pathname, tokenOwner(token), normalizedQuestion);
    if (!token) { expireSession(); return; }
    if (!retryRequest && !repeatConfirmed && (
      turns.some((turn) => isRepeatedRagQuestion(normalizedQuestion, turn.question, turn.response?.status)) ||
      (selected && isRepeatedRagQuestion(normalizedQuestion, selected.question, selected.status)) ||
      historyTurns.some((chat) => isRepeatedRagQuestion(normalizedQuestion, chat.question, chat.status))
    )) {
      setConfirmRepeat(true);
      return;
    }
    setConfirmRepeat(false);
    sending.current = true;
    const turnId = nextTurnId.current++;
    const contextChat = selected;
    const activeSessionId = retryRequest?.session_id ?? contextChat?.session_id ?? sessionId ?? createChatSessionId();
    setSessionId(activeSessionId);
    setSelected(undefined); setFeedbackMode(false); setFeedbackMessage(""); setQuestion("");
    const payload = retryRequest ? { ...retryRequest, session_id: activeSessionId } : buildRagQuestionRequest(normalizedQuestion, {
      sessionId: activeSessionId,
      ...(documentScope ? { documentId: documentScope.id } : {}),
    });
    setTurns((current) => [...current, { id: turnId, question: normalizedQuestion, stage: "understanding" }]);
    setAsking(true);
    try {
      requestController.current = new AbortController();
      const response = await fetch(`${apiBase}/rag/query`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "text/event-stream", authorization: `Bearer ${token}` },
        body: JSON.stringify(payload), signal: requestController.current.signal,
      });
      const body = await readRagResponse(response, (stage) => setTurns((current) => current.map((turn) => turn.id === turnId ? { ...turn, stage } : turn)));
      setSessionId(body.data.session_id);
      setTurns((current) => current.map((turn) => turn.id === turnId ? { ...turn, response: body.data } : turn));
      pendingQuestion.current = ""; clearQuestionDraft(sessionStorage);
      if (!documentScope) {
        if (page !== 1) setPage(1); else await loadHistory();
      }
    } catch (caught) {
      if (requestController.current?.signal.aborted) return;
      const status = caught instanceof RagRequestError ? caught.status : 0;
      if (status === 401) { expireSession(); return; }
      const wait = caught instanceof RagRequestError ? caught.retryAfterSeconds : undefined;
      const timestamp = Date.now();
      const retryAt = timestamp + (wait ?? (status === 429 ? 5 : 0)) * 1000;
      setNow(timestamp);
      if (status === 404) setSessionId(undefined);
      if (status === 429 || wait) setCooldownUntil(retryAt);
      const error = status === 403 ? "Tài khoản không còn quyền thực hiện yêu cầu. Vui lòng kiểm tra lại quyền truy cập."
        : status === 429 ? "Hệ thống đang bận hoặc bạn đã đạt giới hạn lượt hỏi. Câu hỏi đã được giữ lại."
          : status === 400 ? "Câu hỏi hoặc bộ lọc chưa hợp lệ. Vui lòng kiểm tra và gửi lại."
            : status === 404 ? "Lượt hỏi đáp tham chiếu không còn khả dụng. Hãy gửi lại như câu hỏi mới."
              : "Chưa nhận được câu trả lời hoàn tất. Câu hỏi đã được giữ lại; bạn có thể gửi lại hoặc kiểm tra lịch sử trước khi thử lại.";
      setQuestion(normalizedQuestion);
      setTurns((current) => current.map((turn) => turn.id === turnId ? { ...turn, error, retryRequest: status === 403 ? undefined : status === 404 ? buildRagQuestionRequest(normalizedQuestion, documentScope ? { documentId: documentScope.id } : {}) : payload, retryAt } : turn));
    } finally { sending.current = false; setAsking(false); }
  }

  function startNewConversation() {
    if (asking || openingHistory) return;
    setSelected(undefined); setQuestion(""); setSessionId(undefined); setTurns([]); setConfirmRepeat(false);
    setHistoryTurns([]); setHistoryPage(1); setHistoryHasMore(false);
    pendingQuestion.current = ""; clearQuestionDraft(sessionStorage);
    setFeedbackMode(false); setFeedbackMessage(""); questionRef.current?.focus();
  }

  async function sendFeedback(rating: "HELPFUL" | "NOT_HELPFUL") {
    if (!selected || feedbackBusy) return;
    setFeedbackBusy(true);
    setFeedbackMessage("");
    try {
      const response = await fetch(`${apiBase}/feedback`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ chat_id: selected.id, rating, ...(rating === "NOT_HELPFUL" ? { reason, ...(comment.trim() ? { comment: comment.trim() } : {}) } : {}) }),
      });
      if (response.status === 401) { expireSession(); return; }
      if (!response.ok) throw new Error();
      setFeedbackMessage("Đã lưu phản hồi của bạn."); setFeedbackMode(false); setComment("");
    } catch { setFeedbackMessage("Không thể lưu phản hồi. Vui lòng kiểm tra lý do và thử lại."); }
    finally { setFeedbackBusy(false); }
  }

  function submit(event: FormEvent) { event.preventDefault(); void sendQuestion(question.trim()); }
  function handleQuestionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendQuestion(question.trim()); }
  }

  const Layout = admin ? AdminLayout : UserLayout;
  const activePath = admin ? "/admin/ask" : "/ask";
  const documentBasePath = admin ? "/admin/documents" : "/documents";
  const suggestions = documentScope ? documentSampleQuestions : sampleQuestions;
  const content = <div className={documentScope ? "qa-document-workspace" : "qa-workspace"}>
      {!documentScope && <section className="qa-history" aria-label="Lịch sử hỏi đáp">
        <div className="qa-history-heading"><div><h3>Lịch sử</h3><p>Các cuộc trò chuyện của bạn</p></div><button type="button" onClick={startNewConversation} disabled={asking || openingHistory}>Hỏi mới</button></div>
        {historyError && <p className="qa-state qa-state-error" role="alert">{historyError}</p>}
        {historyLoading && <p className="qa-state">Đang tải lịch sử…</p>}
        {!historyLoading && !historyError && chats.length === 0 && <p className="qa-state">Bạn chưa có cuộc trò chuyện nào.</p>}
        <div className="qa-history-list">{chats.map((chat) => <button type="button" key={chat.session_id} disabled={asking || openingHistory} className={sessionId === chat.session_id ? "active" : ""} onClick={() => void openChat(chat.session_id)}>
          <strong>{chat.title}</strong><span>{new Date(chat.updated_at).toLocaleString("vi-VN")}</span><small>{chat.turn_count} lượt hỏi</small>
        </button>)}</div>
        {chats.length > 0 && <div className="qa-pagination"><button type="button" disabled={historyLoading || page <= 1} onClick={() => setPage((value) => value - 1)}>‹</button><span>{page}/{totalPages}</span><button type="button" disabled={historyLoading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>›</button></div>}
      </section>}

      <section className={`qa-conversation-panel${documentScope ? " qa-document-question-panel" : ""}`} aria-label={documentScope ? `Hỏi đáp về ${documentScope.title}` : "Hỏi đáp tài liệu"}>
        <header className="qa-conversation-heading"><div><h3>{documentScope ? "Hỏi đáp về tài liệu này" : "Hỏi đáp tài liệu"}</h3><p>{documentScope ? `Câu trả lời chỉ sử dụng nội dung của “${documentScope.title}”.` : "Bạn có thể hỏi kiến thức chung hoặc tra cứu tài liệu bạn được phép đọc."}</p></div>{(selected || turns.length > 0) && <button type="button" onClick={startNewConversation} disabled={asking || openingHistory}>Cuộc trò chuyện mới</button>}</header>
        <div className="rag-conversation qa-conversation" aria-live="polite" aria-busy={asking}>
          {historyTurns.length === 0 && turns.length === 0 && <div className="rag-chat-empty"><span aria-hidden="true"><AnimatedIcon name="chat" /></span><h4>Bạn muốn tìm hiểu điều gì?</h4><p>{documentScope ? "Đặt câu hỏi về nội dung tài liệu đang mở." : "Đặt câu hỏi về nội dung trong kho tài liệu của bạn."}</p><div className="rag-suggestions">{suggestions.map((sample) => <button key={sample} type="button" onClick={() => void sendQuestion(sample)} disabled={asking || openingHistory}>{sample}</button>)}</div></div>}
          {historyHasMore && sessionId && <button type="button" className="qa-retry-button" disabled={asking || openingHistory} onClick={() => void openChat(sessionId, true)}>Tải các lượt trước</button>}
          {historyTurns.map((chat) => <div key={chat.id}><HistoricalAnswer chat={chat} documentBasePath={documentBasePath} />{selected?.id !== chat.id && <button type="button" className="qa-retry-button" disabled={asking || openingHistory} onClick={() => { setSelected(chat); setFeedbackMode(false); setFeedbackMessage(""); }}>Đánh giá câu trả lời</button>}</div>)}
          {turns.map((turn) => <div key={turn.id}><LiveTurn turn={turn} documentBasePath={documentBasePath} retryDisabled={asking || openingHistory || cooldownSeconds > 0} retrySeconds={Math.max(0, Math.ceil(((turn.retryAt ?? 0) - now) / 1000))} onRetry={() => void sendQuestion(turn.question, turn.retryRequest)} />{turn.response && selected?.id !== turn.response.chat_id && <button type="button" className="qa-retry-button" disabled={asking || openingHistory || feedbackBusy} onClick={() => { const response = turn.response!; setSelected({ id: response.chat_id, session_id: response.session_id, question: turn.question, answer: response.answer, status: response.status, citations: response.citations, citations_unavailable: false, latency_ms: response.latency_ms, created_at: new Date().toISOString() }); setFeedbackMode(false); setFeedbackMessage(""); }}>Đánh giá câu trả lời</button>}</div>)}
          {selected && <div className="history-feedback" aria-busy={feedbackBusy}><h4>Câu trả lời cho “{selected.question}” có hữu ích không?</h4><div><button className="secondary" disabled={feedbackBusy} onClick={() => void sendFeedback("HELPFUL")}>Hữu ích</button><button className="secondary" disabled={feedbackBusy} onClick={() => setFeedbackMode(true)}>Chưa chính xác</button></div>
            {feedbackMode && <div className="history-feedback-form"><label>Lý do<select disabled={feedbackBusy} value={reason} onChange={(event) => setReason(event.target.value as FeedbackReason)}>{reasons.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Ghi chú<textarea disabled={feedbackBusy} maxLength={2000} rows={3} value={comment} onChange={(event) => setComment(event.target.value)} /></label><button className="btn-action" disabled={feedbackBusy || (reason === "OTHER" && !comment.trim())} onClick={() => void sendFeedback("NOT_HELPFUL")}>{feedbackBusy ? "Đang lưu…" : "Gửi phản hồi"}</button></div>}
            {feedbackMessage && <p aria-live="polite">{feedbackMessage}</p>}
          </div>}
          <div ref={conversationEndRef} />
        </div>
        <form className="rag-composer qa-composer" onSubmit={submit}>
          <label className="sr-only" htmlFor={documentScope ? "document-qa-question" : "qa-question"}>Nhập câu hỏi</label>
          <div className="rag-composer-field">
            <textarea
              ref={questionRef}
              id={documentScope ? "document-qa-question" : "qa-question"}
              aria-describedby={documentScope ? "document-qa-question-hint" : "qa-question-hint"}
              value={question}
              maxLength={3000}
              rows={1}
              placeholder={documentScope ? "Hỏi về tài liệu này…" : "Nhập câu hỏi về tài liệu…"}
              onChange={(event) => { setQuestion(event.target.value); setConfirmRepeat(false); pendingQuestion.current = event.target.value; saveQuestionDraft(sessionStorage, window.location.pathname, tokenOwner(token), event.target.value); }}
              onKeyDown={handleQuestionKeyDown}
              disabled={asking || openingHistory}
            />
            <button
              type="submit"
              className="rag-send-button"
              disabled={asking || openingHistory || cooldownSeconds > 0 || !question.trim()}
              aria-label="Gửi câu hỏi"
              title="Gửi câu hỏi"
            >
              <AnimatedIcon name="arrow" size={20} direction="up" />
            </button>
          </div>
          {confirmRepeat && <div className="qa-state">
            <p role="status">Câu hỏi này đã được trả lời trong cuộc trò chuyện. Bạn có muốn hỏi lại không?</p>
            <button type="button" className="qa-retry-button" disabled={asking || openingHistory || cooldownSeconds > 0} onClick={() => void sendQuestion(question.trim(), undefined, true)}>Vẫn gửi lại</button>
          </div>}
          <div className="rag-composer-hint" id={documentScope ? "document-qa-question-hint" : "qa-question-hint"}>
            <span>{cooldownSeconds > 0 ? `Có thể thử gửi lại sau ${cooldownSeconds} giây. Không tự động gửi lại.` : "Enter để gửi · Shift+Enter để xuống dòng"}</span>
            <span>{question.length}/3000</span>
          </div>
        </form>
      </section>
    </div>;
  if (documentScope) return content;
  return <Layout title="Hỏi đáp" activePath={activePath}>{content}</Layout>;
}

function CitationList({ citations, documentBasePath }: { citations: RagCitationDto[]; documentBasePath: string }) {
  if (citations.length === 0) return null;
  const documents = new Map(citations.map(({ document_id, document_title }) => [document_id, document_title]));
  return <details className="rag-citations">
    <summary>Nguồn trích dẫn ({documents.size})</summary>
    {Array.from(documents, ([id, title]) => <article key={id}><a href={`${documentBasePath}/${id}`}>{title}</a></article>)}
  </details>;
}

function HistoricalAnswer({ chat, documentBasePath }: { chat: ChatDto; documentBasePath: string }) {
  const answer = chat.answer ?? "Không có câu trả lời.";
  return <div className="qa-historical-answer"><div className="rag-message rag-message-user"><span className="rag-message-label">Bạn</span><p>{chat.question}</p></div><div className={`rag-message rag-message-assistant ${chat.status === "NO_CONTEXT" ? "no-context" : ""}`}><div className="rag-message-heading"><span className="rag-message-label">Hỏi đáp tài liệu</span>{statusLabel[chat.status] && <span className="rag-status">{statusLabel[chat.status]}</span>}</div><AnswerContent content={answer} />{chat.citations_unavailable && <p className="history-source-unavailable">Một hoặc nhiều nguồn không còn khả dụng do trạng thái hoặc quyền truy cập đã thay đổi.</p>}<CitationList citations={chat.citations} documentBasePath={documentBasePath} /></div></div>;
}

function LiveTurn({ turn, documentBasePath, onRetry, retryDisabled, retrySeconds }: { turn: ChatTurn; documentBasePath: string; onRetry: () => void; retryDisabled: boolean; retrySeconds: number }) {
  return <div className="rag-turn"><div className="rag-message rag-message-user"><span className="rag-message-label">Bạn</span><p>{turn.question}</p></div>{turn.response && <div className={`rag-message rag-message-assistant ${turn.response.status === "NO_CONTEXT" ? "no-context" : ""}`}><div className="rag-message-heading"><span className="rag-message-label">Hỏi đáp tài liệu</span>{statusLabel[turn.response.status] && <span className="rag-status">{statusLabel[turn.response.status]}</span>}</div><AnswerContent content={turn.response.answer} />{turn.response.documents && turn.response.documents.length > 0 && <ol className="rag-document-list">{turn.response.documents.map((document) => <li key={document.document_id}><a href={`${documentBasePath}/${document.document_id}`}>{document.document_title}</a>{document.document_code && <span> · {document.document_code}</span>}</li>)}</ol>}<CitationList citations={turn.response.citations} documentBasePath={documentBasePath} /></div>}{turn.error && <div className="rag-message rag-message-error" role="alert"><span className="rag-message-label">Hỏi đáp tài liệu</span><p>{turn.error}</p>{turn.retryRequest && <button type="button" className="qa-retry-button" disabled={retryDisabled} onClick={onRetry}>{retrySeconds > 0 ? `Thử lại sau ${retrySeconds} giây` : "Gửi lại câu hỏi"}</button>}</div>}{!turn.response && !turn.error && <div className="rag-message rag-message-assistant rag-message-loading"><span className="rag-message-label">Hỏi đáp tài liệu</span><p><span className="rag-typing-dot" /><span className="rag-typing-dot" /><span className="rag-typing-dot" /><span role="status">{ragStageLabels[turn.stage ?? "finding"]}…</span></p></div>}</div>;
}
