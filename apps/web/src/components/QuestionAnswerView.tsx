// Lucian UX/UI Prompt #452 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#452
"use client";
import { storeSearchNavigation } from "./SearchDocumentNavigation";

import WorkspaceFormDialog, { WorkspaceDialogHeader } from "./WorkspaceFormDialog";
import AnimatedIcon from "./AnimatedIcon";
import AnswerContent from "./AnswerContent";
import AnswerFeedback from "./AnswerFeedback";
import DocumentQuestionSuggestions from "./DocumentQuestionSuggestions";
import QuestionPrompts from "./QuestionPrompts";

import { ClipboardEvent, FormEvent, KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AttachmentAnswerResponse, ChatDto, ChatListResponse, ChatSessionDto, ChatSessionListResponse, RagCitationDto, RagResponse, RagProgressStage } from "@document-rag/contracts";
import AdminLayout from "./AdminLayout";
import UserLayout from "./UserLayout";
import { buildRagQuestionRequest, createChatSessionId, type RagQuestionRequest } from "./questionAnswerRequest";
import { forgetDocumentChatSession, readDocumentChatSession, rememberDocumentChatSession } from "./documentChatSession";
import { RagRequestError, ragStageLabels, readRagResponse, retryAfterSeconds } from "./ragTransport";
import { SESSION_EXPIRING_EVENT, clearQuestionDraft, expireSession, restoreQuestionDraft, saveQuestionDraft, tokenOwner } from "./sessionRecovery";

function resizeQuestionField(field: HTMLTextAreaElement) {
  const scrollTop = field.scrollTop;
  const limit = Number.parseFloat(window.getComputedStyle(field).maxHeight);
  field.style.overflowY = "hidden";
  field.style.height = "0px";
  const contentHeight = field.scrollHeight;
  field.style.height = `${Math.min(contentHeight, limit)}px`;
  if (contentHeight > limit) {
    field.style.overflowY = "auto";
    field.scrollTop = scrollTop;
  }
}

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const attachmentAccept = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg";
const attachmentExtension = /\.(?:pdf|docx|txt|md|png|jpe?g)$/iu;
const sampleQuestions = [
  { text: "Hệ thống có bao nhiêu loại tài liệu?", icon: "folder" as const },
  { text: "Liệt kê các phòng ban trong hệ thống", icon: "building" as const },
  { text: "Tôi có thể xem bao nhiêu tài liệu?", icon: "eye" as const },
  { text: "Liệt kê danh sách tài liệu tôi có thể xem", icon: "list" as const },
];

interface ChatTurn {
  id: number;
  question: string;
  response?: RagResponse["data"];
  attachmentAnswer?: AttachmentAnswerResponse["data"];
  attachmentNames?: string[];
  error?: string;
  stage?: RagProgressStage;
  retryRequest?: RagQuestionRequest;
  retryAt?: number;
  reply?: MessageReply;
}

interface MessageReply {
  chatId: string;
  sessionId: string;
  sender: "Bạn" | "Hỏi đáp tài liệu";
  excerpt: string;
}

function replyExcerpt(content: string) {
  const characters = Array.from(content.trim().replace(/\s+/gu, " "));
  return characters.length > 160 ? `${characters.slice(0, 160).join("")}…` : characters.join("");
}

export default function QuestionAnswerView({ admin = false, documentScope }: { admin?: boolean; documentScope?: { id: string; title: string } }) {
  const documentId = documentScope?.id;
  const [openingHistory, setOpeningHistory] = useState(Boolean(documentId));
  const [collapsed, setCollapsed] = useState(false);
  const [historyWidth, setHistoryWidth] = useState(268);
  const [action, setAction] = useState<{chat: ChatSessionDto; remove: boolean}>();
  const [name, setName] = useState("");
  const [actionError, setActionError] = useState("");
  const [undoId, setUndoId] = useState("");
  const [changing, setChanging] = useState(false);
  const historySequence = useRef(0);
  function resizeHistory(value: number) {
    const width = Math.min(440, Math.max(220, Math.round(value)));
    setHistoryWidth(width);
    try { localStorage.setItem("history-width", String(width)); } catch { /* Optional preference */ }
  }
  useEffect(() => {
    try {
      resizeHistory(Number(localStorage.getItem("history-width")) || 268);
      setCollapsed(localStorage.getItem("qa-history-closed") === "1");
    } catch { /* Optional preference */ }
  }, []);
  const [historyQuery, setHistoryQuery] = useState("");
  const [chats, setChats] = useState<ChatSessionDto[]>([]);
  const [historyTurns, setHistoryTurns] = useState<ChatDto[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [selected, setSelected] = useState<ChatDto>();
  const [reply, setReply] = useState<MessageReply>();
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(true);
  const historyPanel = useRef<HTMLDialogElement>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [question, setQuestion] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [attachmentError, setAttachmentError] = useState("");
  const [sessionId, setSessionId] = useState<string>();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const pendingQuestion = useRef("");
  const sending = useRef(false);
  const requestController = useRef<AbortController>();
  const nextTurnId = useRef(1);
  const conversationEndRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const owner = tokenOwner(token);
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
    const sequence = ++historySequence.current;
    setHistoryLoading(true); setHistoryError("");
    try {
      const response = await fetch(`${apiBase}/chat-sessions?page=${page}&limit=20&q=${encodeURIComponent(historyQuery.trim())}`, { headers: { authorization: `Bearer ${token}` } });
      if (response.status === 401) { expireSession(); return; }
      if (!response.ok) throw new Error();
      const body = await response.json() as ChatSessionListResponse;
      if (sequence !== historySequence.current) return;
      if (page > Math.max(1, body.meta.total_pages)) { setPage(Math.max(1, body.meta.total_pages)); return; }
      setChats(body.data); setTotalPages(Math.max(body.meta.total_pages, 1));
    } catch { if (sequence === historySequence.current) setHistoryError("Không thể tải lịch sử hỏi đáp."); }
    finally { if (sequence === historySequence.current) setHistoryLoading(false); }
  }, [page, token, historyQuery]);

  async function changeSession(id: string, update: { pinned?: boolean; title?: string; deleted?: boolean }) {
    if (changing) return;
    setChanging(true);
    try {
      const response = await fetch(apiBase + "/chat-sessions/" + encodeURIComponent(id), {
        method: "PATCH", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify(update),
      });
      if (!response.ok) throw new Error();
      if (update.deleted && id === sessionId) startNewConversation();
      if (update.deleted !== undefined) setUndoId(update.deleted ? id : "");
      if (page !== 1) setPage(1); else await loadHistory();
      if (action) setAction(undefined);
    } catch {
      const message = "Không thể cập nhật hội thoại. Hãy thử lại.";
      if (action) setActionError(message); else setHistoryError(message);
    }
    finally { setChanging(false); }
  }

  useEffect(() => {
    if (documentScope) return;
    historySequence.current++;
    const timer = setTimeout(() => void loadHistory(), historyQuery ? 250 : 0);
    return () => { clearTimeout(timer); };
  }, [documentScope, loadHistory, historyQuery]);
  const fetchChatPage = useCallback(async (id: string, pageNumber: number, signal?: AbortSignal) => {
    const response = await fetch(`${apiBase}/chats?session_id=${encodeURIComponent(id)}&page=${pageNumber}&limit=100`, {
      headers: { authorization: `Bearer ${token}` }, signal, cache: "no-store",
    });
    if (response.status === 401) { if (!signal?.aborted) expireSession(); return; }
    if (!response.ok) throw new Error("Chat history unavailable");
    return response.json() as Promise<ChatListResponse>;
  }, [token]);

  useEffect(() => {
    if (!documentId) return;
    const savedId = owner ? readDocumentChatSession(window, owner, documentId) : undefined;
    setSessionId(savedId); setSelected(undefined); setHistoryTurns([]); setTurns([]); setReply(undefined);
    setHistoryPage(1); setHistoryHasMore(false); setHistoryError("");
    setOpeningHistory(Boolean(savedId));
    if (!savedId) return;

    const controller = new AbortController();
    void fetchChatPage(savedId, 1, controller.signal).then((body) => {
      if (controller.signal.aborted || !body) return;
      setHistoryTurns([...body.data].reverse());
      setHistoryHasMore(body.meta.total_pages > 1);
      setSelected(body.data[0]);
    }).catch(() => {
      if (!controller.signal.aborted) setHistoryError("Chưa tải được cuộc trò chuyện của tài liệu này.");
    }).finally(() => {
      if (!controller.signal.aborted) setOpeningHistory(false);
    });
    return () => controller.abort();
  }, [documentId, owner, fetchChatPage]);

  useEffect(() => {
    const messages = conversationEndRef.current?.parentElement;
    if (messages) messages.scrollTop = messages.scrollHeight;
  }, [turns, selected]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const root = historyPanel.current?.closest<HTMLElement>(".workspace");
    if (!root || !viewport) return;
    function sync() {
      if (!root || !viewport) return;
      root.style.setProperty("--ask-height", viewport.height + "px");
      root.style.setProperty("--ask-top", viewport.offsetTop + "px");
    }
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      root.style.removeProperty("--ask-height");
      root.style.removeProperty("--ask-top");
    };
  }, [documentId]);

  useEffect(() => {
    const panel = historyPanel.current;
    if (!panel) return;
    const mobile = window.matchMedia("(max-width: 900px)");
    const syncPanel = () => {
      if (mobile.matches) {
        if (panel.open && !panel.matches(":modal")) panel.removeAttribute("open");
        if (mobileHistoryOpen && !panel.open) panel.showModal();
        if (!mobileHistoryOpen && panel.open) panel.close();
      } else {
        if (panel.matches(":modal")) panel.close();
        panel.setAttribute("open", "");
        setMobileHistoryOpen(false);
      }
    };
    syncPanel();
    mobile.addEventListener("change", syncPanel);
    return () => mobile.removeEventListener("change", syncPanel);
  }, [mobileHistoryOpen, documentScope]);
  useLayoutEffect(() => {
    if (questionRef.current) resizeQuestionField(questionRef.current);
  }, [question]);
  useEffect(() => {
    const field = questionRef.current;
    if (!field) return;
    let width = field.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (width === field.offsetWidth) return;
      width = field.offsetWidth;
      resizeQuestionField(field);
    });
    observer.observe(field, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  async function openChat(id: string, older = false) {
    if (asking || openingHistory) return;
    setOpeningHistory(true);
    setHistoryError("");
    try {
      const nextPage = older ? historyPage + 1 : 1;
      const body = await fetchChatPage(id, nextPage);
      if (!body) return;
      if (!documentId && !older && body.data.length === 0) throw new Error("Conversation unavailable");
      const chronological = [...body.data].reverse();
      setHistoryTurns((current) => older ? [...new Map([...chronological, ...current].map((chat) => [chat.id, chat])).values()] : chronological);
      setHistoryPage(nextPage); setHistoryHasMore(nextPage < body.meta.total_pages);
      if (!older) {
        setSelected(body.data[0]); setTurns([]); setSessionId(id); setReply(undefined); setAttachments([]); setAttachmentError("");
      }
    } catch { setHistoryError("Không thể mở cuộc trò chuyện này."); }
    finally { setOpeningHistory(false); }
  }

  async function sendQuestion(normalizedQuestion: string, retry?: { request: RagQuestionRequest; reply?: MessageReply }) {
    if (!normalizedQuestion || sending.current || openingHistory || Date.now() < cooldownUntil) return;
    pendingQuestion.current = normalizedQuestion;
    saveQuestionDraft(sessionStorage, window.location.pathname, tokenOwner(token), normalizedQuestion);
    if (!token) { expireSession(); return; }
    const files = !documentScope && !retry ? attachments : [];
    const attached = files.length > 0;
    const activeReply = attached ? undefined : retry ? retry.reply : reply;
    sending.current = true;
    const turnId = nextTurnId.current++;
    const previousSessionId = retry?.request.session_id ?? activeReply?.sessionId ?? selected?.session_id ?? sessionId;
    const activeSessionId = previousSessionId ?? createChatSessionId();
    if (!attached) {
      if (documentId && owner && !previousSessionId) rememberDocumentChatSession(window, owner, documentId, activeSessionId);
      setSessionId(activeSessionId); setSelected(undefined);
    }
    setQuestion(""); setReply(undefined);
    const payload = attached ? undefined : retry ? { ...retry.request, session_id: activeSessionId } : buildRagQuestionRequest(normalizedQuestion, {
      sessionId: activeSessionId, contextChatId: activeReply?.chatId, documentId: documentScope?.id,
    });
    setTurns((current) => [...current, { id: turnId, question: normalizedQuestion, reply: activeReply, stage: "understanding",
      ...(attached && { attachmentNames: files.map(file => file.name) }) }]);
    setAsking(true);
    let uploadError: string | undefined;
    try {
      requestController.current = new AbortController();
      if (attached) {
        const form = new FormData();
        form.set("question", normalizedQuestion);
        files.forEach(file => form.append("files", file));
        const response = await fetch(`${apiBase}/rag/attachments/query`, {
          method: "POST", headers: { authorization: `Bearer ${token}` }, body: form, signal: requestController.current.signal,
        });
        if (!response.ok) {
          const failure = await response.json().catch(() => undefined) as { error?: { message?: unknown } } | undefined;
          if (typeof failure?.error?.message === "string") uploadError = failure.error.message;
          throw new RagRequestError(response.status, retryAfterSeconds(response.headers.get("Retry-After")));
        }
        const { data } = await response.json() as AttachmentAnswerResponse;
        if (typeof data?.answer !== "string" || !Array.isArray(data.sources)) throw new Error("Invalid attachment answer");
        setTurns(current => current.map(turn => turn.id === turnId ? { ...turn, attachmentAnswer: data } : turn));
        pendingQuestion.current = ""; clearQuestionDraft(sessionStorage);
        return;
      }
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
      if (requestController.current?.signal.aborted) {
        setTurns(current => current.filter(turn => turn.id !== turnId));
        setQuestion(normalizedQuestion);
        setReply(activeReply);
        return;
      }
      const status = caught instanceof RagRequestError ? caught.status : 0;
      if (status === 401) { expireSession(); return; }
      const wait = caught instanceof RagRequestError ? caught.retryAfterSeconds : undefined;
      const timestamp = Date.now();
      const retryAt = timestamp + (wait ?? (status === 429 ? 5 : 0)) * 1000;
      setNow(timestamp);
      const missingReply = status === 404 && Boolean(payload?.context_chat_id);
      if (status === 429 || wait) setCooldownUntil(retryAt);
      const error = status >= 500 ? "Mình tạm thời chưa tra cứu được. Câu hỏi đã được giữ lại, bạn có thể thử lại sau."
        : attached ? uploadError ?? "Chưa nhận được câu trả lời cho tệp đính kèm. Bạn có thể gửi lại từ ô soạn thảo."
        : status === 403 ? "Tài khoản không còn quyền thực hiện yêu cầu. Vui lòng kiểm tra lại quyền truy cập."
        : status === 429 ? "Hệ thống đang bận hoặc bạn đã đạt giới hạn lượt hỏi. Câu hỏi đã được giữ lại."
          : status === 413 ? "Nội dung câu hỏi vượt kích thước yêu cầu. Bạn có thể chia thành nhiều tin nhắn."
          : status === 400 ? "Câu hỏi hoặc bộ lọc chưa hợp lệ. Vui lòng kiểm tra và gửi lại."
            : missingReply ? "Tin nhắn được trả lời không còn khả dụng. Bạn có thể gửi lại trong cuộc trò chuyện này mà không kèm trích dẫn."
              : "Chưa nhận được câu trả lời hoàn tất. Câu hỏi đã được giữ lại; bạn có thể gửi lại hoặc kiểm tra lịch sử trước khi thử lại.";
      setQuestion(normalizedQuestion);
      if (!missingReply && status !== 403) setReply(activeReply);
      const retryRequest = missingReply ? buildRagQuestionRequest(normalizedQuestion, { sessionId: activeSessionId, documentId: documentScope?.id }) : payload;
      setTurns((current) => current.map((turn) => turn.id === turnId ? { ...turn, error, retryRequest: status === 403 || status === 413 ? undefined : retryRequest, retryAt } : turn));
    } finally { sending.current = false; setAsking(false); }
  }

  function startNewConversation() {
    if (asking || openingHistory) return;
    if (documentId && owner && sessionId) forgetDocumentChatSession(window, owner, documentId, sessionId);
    setSelected(undefined); setQuestion(""); setSessionId(undefined); setTurns([]); setReply(undefined);
    setAttachments([]);
    setAttachmentError("");
    setHistoryTurns([]); setHistoryPage(1); setHistoryHasMore(false); setHistoryError("");
    pendingQuestion.current = ""; clearQuestionDraft(sessionStorage);
    questionRef.current?.focus();
  }

  function selectReply(chatId: string, replySessionId: string, sender: MessageReply["sender"], content: string) {
    if (sending.current || openingHistory || attachments.length || replySessionId !== sessionId) return;
    setReply({ chatId, sessionId: replySessionId, sender, excerpt: replyExcerpt(content) });
    questionRef.current?.focus();
  }

  function submit(event: FormEvent) { event.preventDefault(); void sendQuestion(question.trim()); }

  function addAttachments(files: File[]) {
    const accepted = files.filter(file => attachmentExtension.test(file.name));
    setAttachmentError(accepted.length < files.length ? "Chỉ hỗ trợ tệp PDF, DOCX, TXT, MD và ảnh PNG, JPEG." : "");
    if (!accepted.length) return;
    setAttachments(current => {
      const next = [...current];
      for (const file of accepted) {
        if (!next.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) next.push(file);
      }
      return next;
    });
    setReply(undefined);
  }

  function handleQuestionPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (documentScope || sending.current || openingHistory) return;
    const { files, items } = event.clipboardData;
    const transfer = files.length ? Array.from(files) : Array.from(items)
      .filter(item => item.kind === "file").flatMap(item => {
        const file = item.getAsFile();
        return file ? [file] : [];
      });
    if (!transfer.length) return;
    if (!event.clipboardData.getData("text/plain")) event.preventDefault();
    addAttachments(transfer.map(file => {
      if (attachmentExtension.test(file.name)) return file;
      if (file.type === "image/png" || file.type === "image/jpeg") {
        const extension = file.type === "image/png" ? "png" : "jpg";
        return new File([file], `anh-dan.${extension}`, { type: file.type, lastModified: file.lastModified });
      }
      return file;
    }));
  }

  function handleQuestionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendQuestion(question.trim()); }
  }

  const Layout = admin ? AdminLayout : UserLayout;
  const activePath = admin ? "/admin/ask" : "/ask";
  const documentBasePath = admin ? "/admin/documents" : "/documents";
  function groupLabel(chat: ChatSessionDto) {
    if (chat.pinned) return "Đã ghim";
    const date = new Date(chat.updated_at);
    const today = new Date();
    const days = (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000;
    return days <= 0 ? "Hôm nay" : days === 1 ? "Hôm qua" : days < 7 ? "7 ngày qua" : "Trước đó";
  }
  const content = <div className={documentScope ? "qa-document-workspace" : "qa-workspace" + (collapsed ? " history-collapsed" : "")}
    style={{ "--history-width": historyWidth + "px" } as React.CSSProperties}>
      {!documentScope && <button className="history-collapse" aria-expanded={!collapsed} onClick={() => {
        setCollapsed(!collapsed);
        try { localStorage.setItem("qa-history-closed", collapsed ? "0" : "1"); } catch { /* Optional */ }
      }}>{collapsed ? "Mở lịch sử" : "Thu gọn lịch sử"}</button>}
      {!documentScope && <div className="qa-mobile-toolbar">
        <button type="button" aria-expanded={mobileHistoryOpen} aria-controls="qa-session-history" onClick={() => setMobileHistoryOpen(open => !open)}><AnimatedIcon name="replay" size={18} />Lịch sử</button>
        <button type="button" disabled={asking || openingHistory} onClick={() => { setMobileHistoryOpen(false); startNewConversation(); }}><AnimatedIcon name="add" size={18} />Hỏi mới</button>
      </div>}
      {!documentScope && <dialog ref={historyPanel} onCancel={() => setMobileHistoryOpen(false)} id="qa-session-history" className={`qa-history${mobileHistoryOpen ? " is-mobile-open" : ""}`} aria-label="Lịch sử hỏi đáp">
        <button type="button" className="history-close" onClick={() => setMobileHistoryOpen(false)}>Đóng lịch sử</button>
        <div className="history-resize" role="separator" tabIndex={0} aria-label="Độ rộng lịch sử" aria-orientation="vertical"
          aria-valuemin={220} aria-valuemax={440} aria-valuenow={historyWidth}
          onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeHistory(event.clientX - event.currentTarget.parentElement!.getBoundingClientRect().left);
          }}
          onKeyDown={event => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault(); resizeHistory(historyWidth + (event.key === "ArrowLeft" ? -10 : 10));
            }
          }} />
        {undoId && <button disabled={changing} onClick={() => void changeSession(undoId, {deleted: false})}>Hoàn tác xóa</button>}
        <div className="qa-history-heading"><h2><AnimatedIcon name="replay" size={19} />Lịch sử hỏi đáp</h2><button type="button" onClick={startNewConversation} disabled={asking || openingHistory}><AnimatedIcon name="add" size={17} />Hỏi mới</button></div>
        {historyError && <p className="qa-state qa-state-error" role="alert">{historyError}</p>}
        {historyLoading && <p className="qa-state">Đang tải lịch sử…</p>}
        {!historyLoading && !historyError && chats.length === 0 && <p className="qa-state">{historyQuery ? "Không tìm thấy hội thoại phù hợp." : "Bạn chưa có cuộc trò chuyện nào."}</p>}
        <input type="search" aria-label="Tìm toàn bộ lịch sử" placeholder="Tìm toàn bộ lịch sử" maxLength={120} value={historyQuery} onChange={event => { setPage(1); setHistoryQuery(event.target.value); }} />
        <div className="qa-history-list">{chats.map((chat, index) => <div className="history-item" key={chat.session_id}>
          {(!index || groupLabel(chat) !== groupLabel(chats[index-1]!)) && <h4>{groupLabel(chat)}</h4>}<button type="button" disabled={asking || openingHistory} className={sessionId === chat.session_id ? "active" : ""} aria-pressed={sessionId === chat.session_id} onClick={() => { setMobileHistoryOpen(false); void openChat(chat.session_id); }}>
          <AnimatedIcon name="chat" size={17} /><span className="qa-history-entry"><strong title={chat.title}>{chat.pinned && "★ "}{chat.title}</strong><span>{new Date(chat.updated_at).toLocaleString("vi-VN", {day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})} · {chat.turn_count} lượt hỏi</span></span>
        </button>
          <HistoryOptions chat={chat} busy={changing} blockDelete={asking || openingHistory}
            pin={() => void changeSession(chat.session_id, {pinned: !chat.pinned})}
            edit={remove => { setActionError(""); setName(chat.title); setAction({chat, remove}); }} />
        </div>)}</div>
        {chats.length > 0 && <nav className="qa-pagination" aria-label="Phân trang lịch sử hỏi đáp"><button type="button" aria-label="Trang trước" disabled={historyLoading || page <= 1} onClick={() => setPage((value) => value - 1)}><AnimatedIcon name="arrow" size={16} direction="left" /></button><span>{page}/{totalPages}</span><button type="button" aria-label="Trang sau" disabled={historyLoading || page >= totalPages} onClick={() => setPage((value) => value + 1)}><AnimatedIcon name="arrow" size={16} /></button></nav>}
      </dialog>}
      {action && <WorkspaceFormDialog titleId="qa-action-title" busy={changing} onClose={() => setAction(undefined)}>
        <form className="qa-action-form" onSubmit={event => {
          event.preventDefault();
          const title = name.trim();
          if (!action.remove && (!title || title.length > 120)) {
            setActionError("Nhập tên hội thoại từ 1 đến 120 ký tự."); return;
          }
          setActionError("");
          void changeSession(action.chat.session_id, action.remove ? {deleted:true} : {title});
        }}>
          <WorkspaceDialogHeader titleId="qa-action-title" busy={changing} onClose={() => setAction(undefined)}>
            {action.remove ? "Xóa hội thoại?" : "Đổi tên hội thoại"}
          </WorkspaceDialogHeader>
          {action.remove ? <p>Hội thoại “{action.chat.title}” sẽ được xóa khỏi lịch sử của bạn.</p> :
            <label>Tên hội thoại (tối đa 120 ký tự)
              <input data-dialog-autofocus="" onFocus={event => event.currentTarget.select()}
                value={name} disabled={changing} aria-invalid={!!actionError}
                onChange={event => { setName(event.target.value); setActionError(""); }} />
            </label>}
          {actionError && <p role="alert">{actionError}</p>}
          <div className="workspace-dialog-actions"><button type="button" data-dialog-autofocus={action.remove ? "" : undefined} disabled={changing} onClick={() => setAction(undefined)}>Hủy</button>
            <button type="submit" disabled={changing} data-dialog-action={action.remove ? "danger" : "primary"}>{action.remove ? "Xóa" : "Lưu"}</button></div>
        </form>
      </WorkspaceFormDialog>}

      <section className={`qa-conversation-panel${documentScope ? " qa-document-question-panel" : ""}`} aria-label={documentScope ? `Hỏi đáp về ${documentScope.title}` : "Hỏi đáp tài liệu"}>
        <header className="qa-conversation-heading"><div className="qa-conversation-intro"><span className="feature-icon"><AnimatedIcon name="chat" size={22} /></span><div><h3>{documentScope ? "Hỏi đáp về tài liệu này" : "Hỏi đáp tài liệu"}</h3><p>{documentScope ? `Câu trả lời chỉ sử dụng nội dung của “${documentScope.title}”.` : "Hỏi kiến thức chung hoặc tra cứu tài liệu bạn có quyền đọc."}</p></div></div>{documentScope && sessionId && <button type="button" onClick={startNewConversation} disabled={asking || openingHistory}><AnimatedIcon name="add" size={17} />Hỏi mới</button>}</header>
        <div className="rag-conversation qa-conversation" aria-live="polite" aria-busy={asking || openingHistory}>
          {documentScope && openingHistory && <p className="qa-state" role="status">Đang tải cuộc trò chuyện…</p>}
          {documentScope && historyError && <p className="qa-state qa-state-error" role="alert">{historyError} {sessionId && <button type="button" className="qa-retry-button" disabled={asking || openingHistory} onClick={() => void openChat(sessionId)}>Tải lại</button>}</p>}
          {!openingHistory && historyTurns.length === 0 && turns.length === 0 && (
            <div className="qa-welcome">
              <h4>Bạn muốn tìm hiểu điều gì?</h4>
              {documentScope ? (
                <DocumentQuestionSuggestions documentId={documentScope.id} token={token} disabled={asking || openingHistory}
                  onSelect={sample => { setQuestion(sample); questionRef.current?.focus(); }} />
              ) : (
                <QuestionPrompts prompts={sampleQuestions} onSelect={sample => void sendQuestion(sample)} disabled={asking || openingHistory || cooldownSeconds > 0} />
              )}
            </div>
          )}
          {historyHasMore && sessionId && <button type="button" className="qa-retry-button" disabled={asking || openingHistory} onClick={() => void openChat(sessionId, true)}>Tải các lượt trước</button>}
          {historyTurns.map(chat => <HistoricalAnswer key={chat.id} chat={chat} documentBasePath={documentBasePath} token={token} feedbackDisabled={asking || openingHistory} replyDisabled={attachments.length > 0} onReply={(sender, value) => selectReply(chat.id, chat.session_id, sender, value)} />)}
          {turns.map(turn => <LiveTurn key={turn.id} turn={turn} documentBasePath={documentBasePath} token={token} feedbackDisabled={asking || openingHistory} replyDisabled={attachments.length > 0} retryDisabled={asking || openingHistory || cooldownSeconds > 0} retrySeconds={Math.max(0, Math.ceil(((turn.retryAt ?? 0) - now) / 1000))} onReply={(sender, value) => { if (turn.response) selectReply(turn.response.chat_id, turn.response.session_id, sender, value); }} onRetry={() => {
            if (turn.retryRequest) void sendQuestion(turn.question, { request: turn.retryRequest, reply: turn.retryRequest.context_chat_id ? turn.reply : undefined });
          }} />)}
          <div ref={conversationEndRef} />
        </div>
        <form className="rag-composer qa-composer" onSubmit={submit}>
          {attachmentError && <p className="qa-state qa-state-error" role="status">{attachmentError}</p>}
          {!documentScope && attachments.length > 0 && <div className="qa-attachment-selection">
            <ul aria-label="Tệp đã chọn">{attachments.map((file, index) => <li key={index}>
              <span>{file.name}</span>
              <button type="button" className="qa-reply-action" disabled={asking || openingHistory} aria-label={`Bỏ tệp ${file.name}`}
                onClick={() => setAttachments(current => current.filter((_, position) => position !== index))}><AnimatedIcon name="close" size={17} /></button>
            </li>)}</ul>
            <small>Ảnh và đoạn trích liên quan được gửi đến model Hỏi đáp đang cấu hình. Lượt hỏi này không lưu vào lịch sử.</small>
          </div>}
          {reply && <div className="qa-reply-draft" role="group" aria-label="Tin nhắn đang trả lời">
            <ReplyExcerpt reply={reply} />
            <button type="button" className="qa-reply-action" aria-label="Bỏ trích dẫn" title="Bỏ trích dẫn" onClick={() => { setReply(undefined); questionRef.current?.focus(); }}><AnimatedIcon name="close" size={18} /></button>
          </div>}
          <label className="sr-only" htmlFor={documentScope ? "document-qa-question" : "qa-question"}>Nhập câu hỏi</label>
          <div className="rag-composer-field">
            {!documentScope && <label className="qa-attachment-picker" title="Đính kèm tệp hoặc ảnh">
              <span className="sr-only">Đính kèm tệp hoặc ảnh</span>
              <input type="file" className="sr-only" multiple accept={attachmentAccept} disabled={asking || openingHistory}
                onChange={event => {
                  const chosen = Array.from(event.currentTarget.files ?? []);
                  event.currentTarget.value = "";
                  if (!chosen.length) return;
                  addAttachments(chosen);
                  questionRef.current?.focus();
                }} />
              <AnimatedIcon name="attach" size={20} />
            </label>}
            <textarea
              ref={questionRef}
              id={documentScope ? "document-qa-question" : "qa-question"}
              aria-describedby={documentScope ? "document-qa-question-hint" : "qa-question-hint"}
              value={question}
              rows={1}
              placeholder={documentScope ? "Hỏi về tài liệu này…" : "Nhập câu hỏi của bạn…"}
              onChange={(event) => { setQuestion(event.target.value); pendingQuestion.current = event.target.value; saveQuestionDraft(sessionStorage, window.location.pathname, tokenOwner(token), event.target.value); }}
              onKeyDown={handleQuestionKeyDown}
              onPaste={handleQuestionPaste}
              disabled={asking || openingHistory}
            />
            {asking ? <button type="button" className="rag-send-button" title="Dừng nhận câu trả lời"
              aria-label="Dừng nhận câu trả lời" onClick={() => requestController.current?.abort()}>
              <span aria-hidden="true">■</span>
            </button> : <button
              type="submit"
              className="rag-send-button"
              disabled={asking || openingHistory || cooldownSeconds > 0 || !question.trim()}
              aria-label="Gửi câu hỏi"
              title="Gửi câu hỏi"
            >
              <AnimatedIcon name="arrow" size={20} direction="up" />
            </button>}
          </div>
          <div className="rag-composer-hint" id={documentScope ? "document-qa-question-hint" : "qa-question-hint"}>
            <span>{cooldownSeconds > 0 ? `Có thể thử gửi lại sau ${cooldownSeconds} giây. Không tự động gửi lại.` : "Enter để gửi · Shift+Enter để xuống dòng"}</span>
          </div>
        </form>
      </section>
    </div>;
  if (documentScope) return content;
  return <Layout title="Hỏi đáp" activePath={activePath}>{content}</Layout>;
}

function CitationList({ citations, documentBasePath }: { citations: RagCitationDto[]; documentBasePath: string }) {
  if (citations.length === 0) return null;
  const sources = new Map<string, RagCitationDto>();
  for (const citation of citations) {
    const key = JSON.stringify([citation.document_id, citation.page_number, citation.source_location, citation.chunk_id, citation.excerpt]);
    sources.set(key, citation);
  }
  return <details className="rag-citations">
    <summary><span className="feature-inline"><AnimatedIcon name="document" size={16} />Nguồn trích dẫn ({sources.size})</span></summary>
    {Array.from(sources, ([key, source], index) => <article key={key}>
      <a href={`${documentBasePath}/${source.document_id}`} onClick={event => {
        const excerpt = source.source_kind === "METADATA" || source.source_kind === "RELATION" ? "" : source.excerpt;
        if (!source.page_number && !excerpt) return;
        try {
          const context = storeSearchNavigation([{ documentId: source.document_id, pageNumber: source.page_number ?? null,
            elementIds: [], highlight: "", citation: excerpt, version: source.version }]);
          event.currentTarget.search = "?searchContext=" + context + "&match=0";
        } catch { /* Keep the direct document link when storage is unavailable. */ }
      }}>[{index + 1}] {source.document_title}{source.page_number ? " · Trang " + source.page_number : source.source_location ? " · " + source.source_location : ""}</a>
    </article>)}
  </details>;
}

type ReplyHandler = (sender: MessageReply["sender"], content: string) => void;

function ReplyExcerpt({ reply }: { reply: MessageReply }) {
  return <blockquote className="qa-reply-excerpt">
    <strong>Trả lời {reply.sender}</strong>
    <span>{reply.excerpt}</span>
  </blockquote>;
}

function ReplyButton({ sender, disabled, onClick }: { sender: MessageReply["sender"]; disabled: boolean; onClick: () => void }) {
  const label = sender === "Bạn" ? "Trả lời câu hỏi này" : "Trả lời tin nhắn của trợ lý";
  return <button type="button" className="qa-reply-action qa-reply-button" title={label} aria-label={label} disabled={disabled} onClick={onClick}>
    <AnimatedIcon name="reply" size={18} /><span>Trả lời</span>
  </button>;
}

function HistoricalAnswer({ chat, documentBasePath, token, feedbackDisabled, replyDisabled, onReply }: { chat: ChatDto; documentBasePath: string; token: string; feedbackDisabled: boolean; replyDisabled: boolean; onReply: ReplyHandler }) {
  const answer = chat.answer ?? "Không có câu trả lời.";
  return <div className="qa-historical-answer">
    <div className="rag-message rag-message-user"><span className="rag-message-label">Bạn</span><p>{chat.question}</p>
      {chat.status !== "FAILED" && <ReplyButton sender="Bạn" disabled={feedbackDisabled || replyDisabled} onClick={() => onReply("Bạn", chat.question)} />}
    </div>
    <div className="rag-message rag-message-assistant">
      <span className="sr-only">Hỏi đáp tài liệu</span>
      <AnswerContent content={answer} />
      {chat.citations_unavailable && <p className="history-source-unavailable">Một hoặc nhiều nguồn không còn khả dụng do trạng thái hoặc quyền truy cập đã thay đổi.</p>}
      <CitationList citations={chat.citations} documentBasePath={documentBasePath} />
      {chat.answer && chat.status !== "FAILED" && !chat.citations_unavailable && <div className="qa-message-actions">
        <ReplyButton sender="Hỏi đáp tài liệu" disabled={feedbackDisabled || replyDisabled} onClick={() => onReply("Hỏi đáp tài liệu", answer)} />
        <AnswerFeedback key={`${chat.id}:${token}`} chatId={chat.id} token={token} disabled={feedbackDisabled} />
      </div>}
    </div>
  </div>;
}

function LiveTurn({ turn, documentBasePath, token, feedbackDisabled, replyDisabled, onReply, onRetry, retryDisabled, retrySeconds }: { turn: ChatTurn; documentBasePath: string; token: string; feedbackDisabled: boolean; replyDisabled: boolean; onReply: ReplyHandler; onRetry: () => void; retryDisabled: boolean; retrySeconds: number }) {
  const answer = turn.response?.answer;
  return <div className="rag-turn">
    <div className="rag-message rag-message-user"><span className="rag-message-label">Bạn</span>
      {turn.reply && <ReplyExcerpt reply={turn.reply} />}
      {turn.attachmentNames && <ul className="qa-attachment-sources" aria-label="Tệp đính kèm">{turn.attachmentNames.map((name, index) => <li key={index}>{name}</li>)}</ul>}
      <p>{turn.question}</p>
      {answer && <ReplyButton sender="Bạn" disabled={feedbackDisabled || replyDisabled} onClick={() => onReply("Bạn", turn.question)} />}
    </div>
    {turn.response && <div className="rag-message rag-message-assistant">
      <span className="sr-only">Hỏi đáp tài liệu</span>
      <AnswerContent content={turn.response.answer} />
      {turn.response.documents && turn.response.documents.length > 0 && <ol className="rag-document-list">{turn.response.documents.map(document => <li key={document.document_id}><a href={`${documentBasePath}/${document.document_id}`}>{document.document_title}</a>{document.document_code && <span> · {document.document_code}</span>}</li>)}</ol>}
      <CitationList citations={turn.response.citations} documentBasePath={documentBasePath} />
      <div className="qa-message-actions">
        {answer && <ReplyButton sender="Hỏi đáp tài liệu" disabled={feedbackDisabled || replyDisabled} onClick={() => onReply("Hỏi đáp tài liệu", answer)} />}
        <AnswerFeedback key={`${turn.response.chat_id}:${token}`} chatId={turn.response.chat_id} token={token} disabled={feedbackDisabled} />
      </div>
    </div>}
    {turn.attachmentAnswer && <div className="rag-message rag-message-assistant">
      <AnswerContent content={turn.attachmentAnswer.answer} />
      {turn.attachmentAnswer.sources.length > 0 && <details className="rag-citations"><summary>Tệp nguồn</summary>
        <ul className="qa-attachment-sources">{turn.attachmentAnswer.sources.map((name, index) => <li key={index}>{name}</li>)}</ul></details>}
      {turn.attachmentAnswer.limited && <p className="history-source-unavailable">Một phần nội dung tệp không đọc được hoặc nằm ngoài đoạn trích đã xử lý.</p>}
    </div>}
    {turn.error && <div className="rag-message rag-message-error" role="alert"><span className="rag-message-label">Hỏi đáp tài liệu</span><p>{turn.error}</p>{turn.retryRequest && <button type="button" className="qa-retry-button" disabled={retryDisabled} onClick={onRetry}>{retrySeconds > 0 ? `Thử lại sau ${retrySeconds} giây` : turn.reply && !turn.retryRequest.context_chat_id ? "Gửi lại không kèm trích dẫn" : "Gửi lại câu hỏi"}</button>}</div>}
    {!turn.response && !turn.attachmentAnswer && !turn.error && <div className="rag-message rag-message-assistant rag-message-loading"><span className="rag-message-label">Hỏi đáp tài liệu</span><p><span className="rag-typing-dot" /><span className="rag-typing-dot" /><span className="rag-typing-dot" /><span role="status">{turn.attachmentNames ? "Đang xử lý tệp đính kèm" : ragStageLabels[turn.stage ?? "finding"]}…</span></p></div>}
  </div>;
}

function HistoryOptions({chat, busy, blockDelete, pin, edit}: {
  chat: ChatSessionDto; busy: boolean; blockDelete: boolean; pin: () => void; edit: (remove: boolean) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const panel = menu.current!;
    panel.setAttribute("popover", "auto");
    const sync = () => setOpen(panel.matches(":popover-open"));
    panel.addEventListener("toggle", sync);
    return () => panel.removeEventListener("toggle", sync);
  }, []);
  useEffect(() => {
    if (!open) return;
    const panel = menu.current!;
    const dismiss = () => panel.hidePopover();
    const list = panel.closest(".qa-history-list");
    list?.addEventListener("scroll", dismiss);
    window.addEventListener("resize", dismiss);
    return () => {
      list?.removeEventListener("scroll", dismiss);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);
  function close() {
    menu.current?.hidePopover();
    trigger.current?.focus({preventScroll:true});
  }
  function show() {
    const panel = menu.current!;
    const rect = trigger.current!.getBoundingClientRect();
    panel.showPopover();
    const top = window.visualViewport?.offsetTop ?? 0;
    const bottom = top + (window.visualViewport?.height ?? innerHeight);
    panel.style.left = Math.max(8, Math.min(rect.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 8)) + "px";
    panel.style.top = Math.max(top + 8, rect.bottom + panel.offsetHeight + 12 <= bottom ?
      rect.bottom + 4 : rect.top - panel.offsetHeight - 4) + "px";
    panel.querySelector("button")?.focus({preventScroll:true});
  }
  return <>
    <button type="button" className="qa-options" ref={trigger} aria-haspopup="menu" aria-expanded={open}
      disabled={busy} aria-label={"Tùy chọn " + chat.title}
      onPointerDown={event => { if (open) event.preventDefault(); }}
      onClick={() => open ? close() : show()}
      onKeyDown={event => { if (event.key === "ArrowDown") { event.preventDefault(); show(); } }}>•••</button>
    <div className="qa-options-menu" role="menu" aria-label="Thao tác hội thoại" ref={menu}
      onKeyDown={event => {
        if (event.key === "Escape" || event.key === "Tab") {
          event.preventDefault(); close(); return;
        }
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          items.at(event.key === "Home" ? 0 : -1)?.focus();
          return;
        }
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
        }
      }}>
      <button role="menuitem" onClick={() => { close(); pin(); }}><AnimatedIcon name="pin" size={18} crossed={chat.pinned}/>{chat.pinned ? "Bỏ ghim" : "Ghim"}</button>
      <button role="menuitem" onClick={() => { close(); edit(false); }}><AnimatedIcon name="pencil" size={18}/>Đổi tên</button>
      <button role="menuitem" disabled={blockDelete} onClick={() => { close(); edit(true); }}><AnimatedIcon name="trash" size={18}/>Xóa</button>
    </div>
  </>;
}
