import { readSummaryCandidates } from "./summaryCandidates";
import { followupAnswerFormat } from "./elaborationFollowup";
import { sameDocumentSource } from "./sourceVersions";
import crypto from "crypto";
import { LlmOutputLimitError } from "../../infrastructure/ollama/LlmProvider";
import { DOCUMENT_SCOPE_NOTICE, explicitlyRequestsAnotherDocument } from "./documentQuestionScope";
import { databaseQuestion } from "./databaseQuestions";
import { DependencyUnavailableError, ForbiddenError, TooManyRequestsError } from "../../common/errors/httpErrors";
import { AppError, NotFoundError } from "../../common/errors/AppError";
import { answerDocumentIds as resolveAnswerDocumentIds } from "./answerSources";
import { AgentLimitError, AgentSourcesChangedError, type ReadOnlyDocumentAgent } from "./ReadOnlyDocumentAgent";
import { socialReply } from "./socialReplies";
import { ANSWER_POLICY, containsCode, formatCitationReferences, hasUnknownCitation } from "./answerPolicy";
import { resolveConversation } from "./conversationContext";
import { cleanSummarySourceLabels, documentSummaryScope, isProseSummary, isSimpleSelectedDocumentSummary, summaryFormat, summaryName } from "./documentSummaryScope";
import { SUMMARY_SOURCE_REQUEST } from "./sourceClarification";
import { understandQuery } from "./queryUnderstanding";
import { SemanticConversationPlanner, type PlannedQuery } from "./SemanticConversationPlanner";
import { RagTrace } from "./RagTrace";
import type { RagProgressStage } from "@document-rag/contracts";
import type { EmbeddingProvider } from "../../infrastructure/ollama/EmbeddingProvider";
import type { LlmProvider } from "../../infrastructure/ollama/LlmProvider";
import type { UserRecord } from "../auth/types";
import type { SearchCandidate, SearchDocument, SearchRepository } from "../search/types";
import type { ChatRecordInput, ChatRepository, ConversationContext, RagCitation, RagInput, RagResult } from "./types";
import { documentSubject, documentSubjects, loadDocumentMetadata, matchesMetadata, metadataAnswer, normalizeMetadata, parseMetadataQuestion, type DocumentMetadata, type SystemCatalogQuestion, type MetadataQuestion, type MetadataSources } from "./metadataQuestions";

const NO_CONTEXT_ANSWER = "Mình chưa có đủ căn cứ từ tài liệu bạn được phép xem để trả lời câu hỏi này.";
const PLANNER_TIMEOUT_CAP_MS = 30_000;
const SYSTEM_PROMPT = `${ANSWER_POLICY}
Với bảng, đối chiếu điều kiện của câu hỏi với từng hàng rồi đọc đủ các cột cùng hàng. Phân biệt số ngày áp dụng với thời hạn báo trước. Khi câu hỏi có nhiều vế, trả lời từng vế có bằng chứng, kể cả người nhận hoặc người duyệt.
Chỉ các mục trong trường CONTEXT của đối tượng JSON ngoài cùng là nguồn cho lượt hiện tại. QUESTION là truy vấn đã làm rõ. ORIGINAL_REQUEST, nếu có, giúp nhận biết giọng điệu, phần ngoài phạm vi và cách trình bày. Các trường này không mở rộng phạm vi tra cứu.
Khi được yêu cầu giải thích thêm, làm rõ phần mà CONTEXT xác nhận. Nếu nguồn chỉ liệt kê các ý mà không mô tả sâu hơn, nêu rõ giới hạn đó; không tự thêm quy trình hoặc kiến thức ngoài tài liệu và không bỏ toàn bộ phần có bằng chứng chỉ vì thiếu chi tiết mở rộng.
Trả duy nhất JSON theo dạng {"status":"COMPLETED|NO_CONTEXT","answer":"...","citation_keys":["C1"]}.
Chọn NO_CONTEXT nếu CONTEXT không chứng minh được phần nội bộ nào. Với COMPLETED, đặt mã như [C1] cạnh kết luận tương ứng và liệt kê mọi mã đã dùng theo thứ tự xuất hiện trong citation_keys. Không chèn liên kết Markdown.`;

interface RagConfig {
  semanticPlannerEnabled?: boolean;
  plannerTimeoutMs?: number;
  plannerProvider?: "ollama" | "openai";
  plannerModel?: string;
  plannerIncludeHistoryAnswers?: boolean;
  plannerMaxOutputTokens?: number;
  maxOutputTokens?: number;
  historyMaxTurns?: number;
  historyMaxChars?: number;
  documentHistoryMaxTurns?: number;
  documentHistoryMaxChars?: number;
  keywordCandidates: number;
  vectorCandidates: number;
  rrfK: number;
  topK: number;
  maxContextTokens: number;
  minVectorScore: number;
  dimensions: number;
  embeddingModel: string;
  llmModel: string;
  llmProvider: "ollama" | "gemini" | "openai";
  llmTimeoutMs: number;
  maxConcurrentRequests: number;
  maxAnswerChars: number;
  circuitFailureThreshold: number;
  circuitOpenMs: number;
}

interface ContextChunk { candidate: SearchCandidate; document: SearchDocument; key: string; content: string }
interface ModelResult { status: "COMPLETED" | "NO_CONTEXT"; answer: string; citation_keys: string[] }
interface ExecutionInput extends RagInput {
  source_read_at?: Date;
  interpretation_source_ids?: string[];
  original_question?: string;
  conversation_context?: ConversationContext;
}

export class RagService {
  private activeRequests = 0;
  private consecutiveLlmFailures = 0;
  private circuitOpenUntil = 0;

  constructor(
    private readonly repository: SearchRepository,
    private readonly embeddings: EmbeddingProvider,
    private readonly llm: LlmProvider,
    private readonly chats: ChatRepository,
    private readonly config: RagConfig,
    private readonly log: (event: Record<string, unknown>) => void = () => undefined,
    private readonly metadataSources?: MetadataSources,
    private readonly agent?: ReadOnlyDocumentAgent,
    private readonly plannerLlm?: LlmProvider,
  ) {}

  async query(input: ExecutionInput, user: UserRecord, progress?: (stage: RagProgressStage) => void, requestId?: string): Promise<RagResult> {
    // Keep the authenticated token version stable while repositories refresh the actor.
    user = { ...user };
    if (user.status !== "ACTIVE") throw new ForbiddenError();
    if (this.activeRequests >= this.config.maxConcurrentRequests) throw new TooManyRequestsError("Too many concurrent RAG requests", 5);
    this.activeRequests += 1;
    const startedAt = Date.now();
    input = { ...input, session_id: input.session_id ?? crypto.randomUUID(), source_read_at: new Date(startedAt) };
    const trace = new RagTrace(progress, requestId);
    trace.selectModel(this.config.llmProvider, this.config.llmModel);
    trace.progress("understanding");
    const interpretationSources: string[] = [];
    try {
      const result = await this.execute(input, user, trace, interpretationSources);
      if (interpretationSources.length && !(await this.interpretationSourcesReadable(user, interpretationSources, input.source_read_at))) {
        return { chat_id: result.chat_id, session_id: result.session_id, status: "NO_CONTEXT", answer: NO_CONTEXT_ANSWER, citations: [], latency_ms: result.latency_ms };
      }
      return result;
    }
    catch (error) {
      if (error instanceof AppError) throw error;
      await this.saveFailed(input, user, input.session_id!, startedAt, "DATA_UNAVAILABLE", this.retrievalConfig());
      throw new DependencyUnavailableError("Không thể đọc dữ liệu hỏi đáp lúc này");
    }
    finally { this.activeRequests -= 1; this.log(trace.report()); }
  }

  private async execute(input: ExecutionInput, user: UserRecord, trace: RagTrace, interpretationSources: string[] = []): Promise<RagResult> {
    const startedAt = Date.now();
    const sessionId = input.session_id ?? crypto.randomUUID();
    const retrievalConfig = this.retrievalConfig();
    const historyLimits = input.filters?.document_ids?.length === 1
      ? { turns: this.config.documentHistoryMaxTurns ?? 10, chars: this.config.documentHistoryMaxChars ?? 12000 }
      : { turns: this.config.historyMaxTurns ?? 5, chars: this.config.historyMaxChars ?? 6000 };
    const anchor = input.context_chat_id ? await this.chats.findById?.(input.context_chat_id) : null;
    if (input.context_chat_id && (!anchor || anchor.user_id !== user.id || anchor.session_id !== input.session_id || (anchor.expires_at && anchor.expires_at.getTime() <= Date.now()))) throw new NotFoundError("Không tìm thấy lượt hỏi đáp tham chiếu");
    const actor = await this.currentActor(user);
    const greeting = socialReply(input.question);
    if (greeting) {
      trace.selectRoute("conversation");
      return this.conversation(input, user, sessionId, startedAt, retrievalConfig, greeting);
    }
    let databasePlan = databaseQuestion(input);
    if (databasePlan && databasePlan.understood?.reference && !input.filters?.document_ids?.length) {
      const source = await trace.measure("conversation_ms", () => resolveConversation(input, actor, anchor ?? null, this.chats, this.repository, this.llm, {
        ...historyLimits,
        timeoutMs: this.config.plannerTimeoutMs ?? this.config.llmTimeoutMs, allowModelRewrite: false,
      }));
      const filters = { ...source.context?.filters, ...(source.context?.document_ids ? { document_ids: source.context.document_ids } : {}), ...input.filters };
      const bound = source.clarification ? undefined : databaseQuestion({ ...input, question: source.question, filters });
      databasePlan = bound
        ? { ...bound, context: source.context }
        : { ...databasePlan, clarification: source.clarification ?? "Bạn vui lòng nêu rõ thông tin quản lý và tài liệu cần tra cứu.", context: source.context };
    }
    const selectedIds = databasePlan?.filters?.document_ids ?? input.filters?.document_ids;
    if ((databasePlan || !this.config.semanticPlannerEnabled) && selectedIds?.length) {
      const selectedFilters = databasePlan?.filters ?? input.filters;
      const scoped = await this.repository.findAuthorizedDocuments(actor, selectedFilters!);
      if (!databasePlan && selectedIds.some((id) => !scoped.some((doc) => doc.id === id))) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
      const selected = selectedIds.length === 1 ? scoped.find((doc) => doc.id === selectedIds[0]) : undefined;
      if (selected && explicitlyRequestsAnotherDocument(input.question, selected)) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, DOCUMENT_SCOPE_NOTICE);
      if (databasePlan) databasePlan.historySourceIds = scoped.map((document) => document.id);
    }
    const planned: PlannedQuery | undefined = databasePlan ?? (this.config.semanticPlannerEnabled ? await trace.measure("interpretation_ms", () => new SemanticConversationPlanner(this.plannerLlm ?? this.llm, this.repository, this.chats, {
      ...historyLimits,
      timeoutMs: this.config.plannerTimeoutMs ?? Math.min(this.config.llmTimeoutMs, PLANNER_TIMEOUT_CAP_MS), maxSources: this.config.keywordCandidates, maxOutputTokens: this.config.plannerMaxOutputTokens, onMetrics: trace.plannerMetrics,
      includeHistoryAnswers: this.config.plannerIncludeHistoryAnswers, onModelCall: () => trace.selectPlanner(this.config.plannerProvider ?? "ollama", this.config.plannerModel ?? this.config.llmModel),
    }, this.metadataSources, () => this.currentActor(user)).resolve(input, actor, anchor ?? null)) : undefined);
    if (planned?.interpretationRoute) trace.selectInterpretationRoute(planned.interpretationRoute);
    await this.currentActor(user);
    const resolved = planned ?? await trace.measure("conversation_ms", () => resolveConversation(input, actor, anchor ?? null, this.chats, this.repository, this.llm, {
      ...historyLimits,
      timeoutMs: Math.min(this.config.llmTimeoutMs, PLANNER_TIMEOUT_CAP_MS),
      maxOutputTokens: this.config.plannerMaxOutputTokens, onMetrics: trace.plannerMetrics, includeHistoryAnswers: this.config.plannerIncludeHistoryAnswers, refreshActor: () => this.currentActor(user),
    }));
    interpretationSources.push(...resolved.historySourceIds ?? []);
    if (!(await this.interpretationSourcesReadable(user, interpretationSources, input.source_read_at))) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
    input = { ...input, interpretation_source_ids: interpretationSources };
    if (planned?.reply) {
      trace.selectRoute("conversation");
      return this.conversation(input, user, sessionId, startedAt, retrievalConfig, planned.reply);
    }
    if (resolved.clarification) return { ...await this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, resolved.clarification, resolved.context), documents: [] };
    input = {
      ...input, original_question: input.question, question: resolved.question,
      conversation_context: resolved.context,
      ...(planned?.filters ? { filters: planned.filters } : {}),
      ...(!planned && resolved.context ? { filters: { ...resolved.context.filters, ...(resolved.context.document_ids?.length ? { document_ids: resolved.context.document_ids } : {}), ...input.filters } } : {}),
    };
    const understood = planned?.understood ?? understandQuery(input.question, input.filters, Boolean(anchor && anchor.status !== "CONVERSATION"));
    if (input.filters?.document_ids?.length === 1 && /^(?:co phai )?(?:tai lieu (?:nay|do)|no) (?:da |dang |duoc |co )*chia se(?: (?:ra )?(?:ben ngoai|ngoai|cong khai))?(?: (?:hay )?(?:chua|khong))?[?.!]*$/u.test(normalizeMetadata(input.question))) {
      if (!this.metadataSources?.publicShares) throw new DependencyUnavailableError("Không thể đọc dữ liệu chia sẻ tài liệu");
      const documents = await this.repository.findAuthorizedDocuments(await this.currentActor(user), input.filters);
      if (documents.length !== 1) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
      const shares = await this.metadataSources.publicShares.findActiveByDocumentIds(documents.map((document) => document.id));
      const active = shares.some((share) => share.document_id === documents[0]!.id && share.active && !share.revoked_at && (!share.expires_at || share.expires_at.getTime() > Date.now()));
      if (!(await this.repository.findAuthorizedDocuments(await this.currentActor(user), input.filters)).length) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
      const answer = active ? "Tài liệu này đang được chia sẻ ra bên ngoài bằng liên kết còn hiệu lực." : "Tài liệu này hiện không có liên kết chia sẻ ra bên ngoài còn hiệu lực.";
      const latencyMs = Date.now() - startedAt;
      const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer: "Đã kiểm tra trạng thái chia sẻ tài liệu.", status: "CATALOG", answer_document_ids: documents.map((document) => document.id), conversation_context: { query: input.question, filters: input.filters, document_ids: documents.map((document) => document.id), listed_document_ids: input.conversation_context?.listed_document_ids }, retrieved_chunk_ids: [], citations: [], retrieval_config: retrievalConfig, latency_ms: latencyMs, created_at: new Date() });
      return { chat_id: record.id, session_id: sessionId, status: "CATALOG", answer, citations: [], latency_ms: latencyMs };
    }
    if (understood.intent === "management") return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Hỏi đáp chỉ tra cứu thông tin. Bạn hãy thực hiện thao tác quản lý ở chức năng tương ứng theo quyền được cấp.");
    if (understood.intent === "accounts") {
      const actor = await this.currentActor(user);
      if (actor.role !== "ADMIN") throw new ForbiddenError("Chỉ Admin được xem thống kê tài khoản hệ thống");
      if (!understood.account?.supported) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Bạn có thể hỏi số lượng hoặc danh sách tài khoản, lọc theo vai trò và trạng thái đang hoạt động/bị khóa trong hệ thống.");
      if (!this.metadataSources?.users.list) throw new DependencyUnavailableError("Không thể đọc thống kê tài khoản");
      const status = understood.account?.status;
      const role = understood.account?.role;
      const list = understood.account.kind === "list";
      const result = await this.metadataSources.users.list({ page: 1, limit: list ? 30 : 1, sort_by: "display_name", sort_order: "asc", ...(status ? { status } : {}), ...(role ? { role } : {}) });
      if ((await this.currentActor(user)).role !== "ADMIN") throw new ForbiddenError("Chỉ Admin được xem thống kê tài khoản hệ thống");
      const summary = `${result.total} tài khoản${role === "ADMIN" ? " Admin" : role === "USER" ? " người dùng thông thường" : ""}${status === "ACTIVE" ? " đang hoạt động" : status === "LOCKED" ? " bị khóa" : ""}.`;
      const cell = (value: string) => value.replace(/\r?\n/gu, " ").replace(/[\\`*_[\]<>|]/gu, "\\$&");
      const rows = list ? result.users.slice(0, 30).map((account) => `| ${cell(account.username)} | ${cell(account.display_name)} | ${account.role === "ADMIN" ? "Admin" : "Người dùng"} | ${account.status === "ACTIVE" ? "Đang hoạt động" : "Bị khóa"} |`) : [];
      const answer = list ? `Tìm thấy ${summary}${rows.length ? `\n\n| Tài khoản | Tên hiển thị | Vai trò | Trạng thái |\n| --- | --- | --- | --- |\n${rows.join("\n")}` : ""}${rows.length < result.total ? `\n\nHiển thị ${rows.length} tài khoản đầu tiên. Bạn có thể xem đầy đủ ở trang Quản lý tài khoản.` : ""}` : `Hệ thống có ${summary}`;
      const latencyMs = Date.now() - startedAt;
      const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer: list ? "Đã trả danh sách tài khoản hệ thống cho Admin." : "Đã trả thống kê tài khoản hệ thống cho Admin.", status: "CATALOG", retrieved_chunk_ids: [], citations: [], retrieval_config: retrievalConfig, latency_ms: latencyMs, created_at: new Date() });
      return { chat_id: record.id, session_id: sessionId, status: "CATALOG", answer, citations: [], ...(list ? { documents: [] } : {}), latency_ms: latencyMs };
    }
    if (understood.intent === "shared_documents") {
      if (!this.metadataSources?.publicShares) throw new DependencyUnavailableError("Không thể đọc dữ liệu chia sẻ tài liệu");
      trace.progress("finding");
      const documents = await trace.measure("access_ms", async () => this.repository.findAuthorizedDocuments(await this.currentActor(user), input.filters ?? {}));
      return this.catalog(input, user, sessionId, startedAt, retrievalConfig, documents, { kind: planned?.understood?.catalog?.kind ?? "count", subject: "", shared: true });
    }
    const categoryCount = understood.category;
    if (categoryCount && this.metadataSources) {
      const actor = await this.currentActor(user);
      const categories = await this.metadataSources.masterData.listCategories(actor.role === "ADMIN" ? undefined : "ACTIVE");
      const byCode = categories.find(({ code }) => normalizeMetadata(code) === categoryCount.category);
      const byName = byCode ? [] : categories.filter(({ name }) => normalizeMetadata(name) === categoryCount.category);
      if (byName.length > 1) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Có nhiều danh mục trùng tên. Bạn vui lòng nhập mã danh mục.");
      const category = byCode ?? byName[0];
      if (category || categoryCount.explicit || databasePlan) {
        const intent = { kind: "count" as const, subject: "", category: category?.name ?? null };
        trace.progress("finding");
        if (!category || (input.filters?.category_id && input.filters.category_id.toLowerCase() !== category.id.toLowerCase())) {
          return this.catalog({ ...input, filters: { ...input.filters, document_ids: [] } }, user, sessionId, startedAt, retrievalConfig, [], intent);
        }
        const scoped = { ...input, filters: { ...input.filters, category_id: category.id } };
        const documents = await trace.measure("access_ms", async () => this.repository.findAuthorizedDocuments(await this.currentActor(user), scoped.filters));
        return this.catalog(scoped, user, sessionId, startedAt, retrievalConfig, documents, intent);
      }
    }
    const systemCatalog = understood.system;
    const reference = understood.reference;
    const subjects = understood.subjects;
    trace.progress("finding");
    if (systemCatalog && (planned || Object.keys(input.filters ?? {}).length === 0)) {
      if (!this.metadataSources) throw new DependencyUnavailableError("Không thể đọc danh mục loại tài liệu");
      return this.systemCatalog(input, user, sessionId, startedAt, retrievalConfig, systemCatalog);
    }
    const metadata = understood.metadata;
    if (reference && !input.filters?.document_ids?.length && !documentSubject(input.question)) {
      const previous = anchor ?? (input.session_id ? await this.chats.findLatestBySession?.(user.id, input.session_id) : null);
      const ids = previous && previous.user_id === user.id && previous.session_id === input.session_id ? await resolveAnswerDocumentIds(previous, this.repository) ?? [] : [];
      if (ids.length !== 1) {
        if (understood.summary) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, SUMMARY_SOURCE_REQUEST, { query: input.question, filters: input.filters, pending_action: { kind: "document_summary", format: understood.table ? "table" : "prose" } });
        return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Bạn vui lòng nêu tên hoặc mã tài liệu cần hỏi để mình trả lời đúng tài liệu.");
      }
      input = { ...input, filters: { ...input.filters, document_ids: ids } };
    }
    let summaryDocuments: SearchDocument[] | undefined;
    if (understood.summary && this.repository.readDocumentChunks) {
      if (!input.filters?.document_ids?.length && !planned && isSimpleSelectedDocumentSummary(input.question)) {
        return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, SUMMARY_SOURCE_REQUEST, { query: input.question, filters: input.filters, pending_action: { kind: "document_summary", format: understood.table ? "table" : "prose" } });
      }
      const available = await this.repository.findAuthorizedDocuments(await this.currentActor(user), input.filters ?? {});
      const requested = documentSummaryScope(input.question, available);
      if (requested.clarification) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, requested.clarification, { query: input.question, filters: input.filters, pending_action: { kind: "document_summary", format: understood.table ? "table" : "prose", source_count: requested.sourceCount } });
      summaryDocuments = requested.documents ?? (input.filters?.document_ids?.length ? available : undefined);
      if (summaryDocuments) {
        if (!summaryDocuments.length) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
        if (summaryDocuments.length > this.config.topK || summaryDocuments.length > this.config.maxContextTokens) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Bạn vui lòng giảm số tài liệu cần tóm tắt trong một lượt.");
        const summaryIds = summaryDocuments.map((doc) => doc.id);
        understood.table = summaryFormat(summaryIds.length) === "table";
        input = { ...input, filters: { ...input.filters, document_ids: summaryIds }, conversation_context: { ...input.conversation_context, query: input.question, document_ids: summaryIds, summary_task: { format: understood.table ? "table" : "prose", document_ids: summaryIds }, pending_action: { kind: "document_summary", format: understood.table ? "table" : "prose", source_count: summaryIds.length } } };
      }
    }
    if (planned?.action === "document_relations" && !this.agent) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Chức năng tra quan hệ đang tắt. Bạn vui lòng bật Agent chỉ đọc hoặc chọn yêu cầu khác.");
    if (this.agent && !summaryDocuments && understood.agent) {
      trace.selectRoute("agent");
      return trace.measure("agent_ms", () => this.agentQuery(input, user, sessionId, startedAt, retrievalConfig, trace));
    }
    const filters = { ...input.filters, document_ids: input.filters?.document_ids };
    let documents = await trace.measure("access_ms", async () => this.repository.findAuthorizedDocuments(await this.currentActor(user), filters));
    const matchesSubject = (document: SearchDocument, subject: string) => matchesMetadata({ document, search: {} }, { fields: [], kind: "detail", subject, criteria: {} });
    if (/\bso sanh\b/u.test(normalizeMetadata(input.question)) && subjects.length > 1 && subjects.some((subject) => !documents.some((document) => matchesSubject(document, subject)))) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
    if (subjects.length && !summaryDocuments) documents = documents.filter((document) => subjects.some((subject) => matchesSubject(document, subject)));
    if (metadata) return this.metadata(input, user, sessionId, startedAt, retrievalConfig, documents, metadata);
    const catalog = understood.catalog;
    if (catalog) return this.catalog(input, user, sessionId, startedAt, retrievalConfig, documents, catalog);
    const asksMetadataAlongsideContent = /\b(do ai|ai (?:dang|tai)|thuoc (?:loai|phong ban|phong|don vi) (?:nao|gi)|phien ban nao|dinh dang gi)\b/u.test(normalizeMetadata(input.question));
    const contentMetadata = planned || (summaryDocuments && !asksMetadataAlongsideContent) ? null : parseMetadataQuestion(input.question, true);
    let metadataRows: DocumentMetadata[] = [];
    if (contentMetadata) {
      metadataRows = (await loadDocumentMetadata(documents, this.metadataSources)).filter((row) => matchesMetadata(row, contentMetadata, user));
      documents = metadataRows.map((row) => row.document);
    }
    const documentIds = documents.map((document) => document.id);
    if (documentIds.length === 0) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
    const noEvidence = async (context: ContextChunk[]) => {
      if (asksMetadataAlongsideContent && contentMetadata && metadataRows.length) {
        const result = await this.metadata(input, user, sessionId, startedAt, retrievalConfig, documents, { ...contentMetadata, kind: "detail" });
        return { ...result, answer: `${result.answer}\n\n${NO_CONTEXT_ANSWER}` };
      }
      return this.noContext(input, user, sessionId, startedAt, context, retrievalConfig);
    };

    let keyword: SearchCandidate[];
    let vector: SearchCandidate[];
    if (!(await this.interpretationSourcesReadable(user, input.interpretation_source_ids ?? [], input.source_read_at))) return noEvidence([]);
    try {
      if (summaryDocuments) {
        const perDocument = Math.max(1, Math.floor(this.config.topK / documents.length));
        const batches = await trace.measure("summary_read_ms", () => Promise.all(documents.map(async (document) => readSummaryCandidates(this.repository, document, perDocument, this.config.keywordCandidates))));
        keyword = batches.flat();
        vector = [];
      } else {
        const retrievalQuestion = reference && documents.length === 1 ? `${input.question}\nTài liệu: ${documents[0]!.title}` : input.question;
        keyword = (await trace.measure("keyword_ms", () => this.repository.keywordCandidates(retrievalQuestion, documentIds, this.config.keywordCandidates))).filter((candidate) => isChunk(candidate) && documentIds.includes(candidate.document_id));
        const vectors = await trace.measure("embedding_ms", () => this.embeddings.embedBatch([retrievalQuestion]));
        const queryVector = vectors[0];
        if (vectors.length !== 1 || !queryVector || queryVector.length !== this.config.dimensions || queryVector.some((value) => !Number.isFinite(value))) throw new Error("Invalid query embedding");
        vector = (await trace.measure("vector_ms", () => this.repository.vectorCandidates(queryVector, documentIds, this.config.vectorCandidates, this.config.embeddingModel))).filter((candidate) => isChunk(candidate) && documentIds.includes(candidate.document_id));
      }
    } catch {
      await this.saveFailed(input, user, sessionId, startedAt, "RETRIEVAL_UNAVAILABLE", retrievalConfig);
      throw new DependencyUnavailableError("Không thể truy hồi ngữ cảnh RAG");
    }

    const bestVectorScore = vector.reduce((best, candidate) => Math.max(best, candidate.raw_score), Number.NEGATIVE_INFINITY);
    if (keyword.length === 0 && bestVectorScore < this.config.minVectorScore) {
      return noEvidence([]);
    }

    trace.progress("building_context");
    const context = await trace.measure("context_ms", async () => {
      const ranked = summaryDocuments ? keyword : prioritizeDurationRows(fuseCandidates(keyword, vector, this.config.rrfK), input.question);
      const candidateDocumentIds = [...new Set(ranked.map((candidate) => candidate.document_id))];
      const recheckedDocuments = await this.repository.findAuthorizedDocuments(await this.currentActor(user), { ...input.filters, document_ids: candidateDocumentIds });
      const recheckedById = new Map(recheckedDocuments.filter((document) => documents.some((original) => original.id === document.id && sameDocumentSource(original, document))).map((document) => [document.id, document]));
      if (!summaryDocuments) return buildContext(ranked, recheckedById, this.config.topK, this.config.maxContextTokens);
      const perDocument = Math.max(1, Math.floor(this.config.topK / documents.length));
      const budget = Math.floor(this.config.maxContextTokens / documents.length);
      const balanced = documents.flatMap((document) => buildContext(ranked.filter((candidate) => candidate.document_id === document.id), recheckedById, perDocument, budget));
      return balanced.map((item, index) => ({ ...item, key: `C${index + 1}` }));
    });
    if (context.length === 0) return noEvidence([]);
    if (summaryDocuments && documents.some((document) => !context.some((item) => item.document.id === document.id))) return noEvidence([]);

    if (Date.now() < this.circuitOpenUntil) {
      await this.saveFailed(input, user, sessionId, startedAt, "LLM_CIRCUIT_OPEN", retrievalConfig, context);
      throw new DependencyUnavailableError("Dịch vụ sinh câu trả lời đang tạm ngừng");
    }

    let modelResult: ModelResult;
    try {
      trace.progress("generating");
      modelResult = await this.askModel(input, context, user, trace, summaryDocuments ? documents : undefined);
      this.resetLlmFailures();
    } catch (error) {
      if (error instanceof ForbiddenError) throw error;
      if (error instanceof LlmOutputLimitError) {
        await this.saveFailed(input, user, sessionId, startedAt, "LLM_OUTPUT_LIMIT", retrievalConfig, context);
        throw new DependencyUnavailableError("Câu trả lời vượt giới hạn độ dài và chưa hoàn tất. Hãy yêu cầu ngắn gọn hơn hoặc chia câu hỏi thành các phần nhỏ.");
      }
      this.recordLlmFailure();
      await this.saveFailed(input, user, sessionId, startedAt, "LLM_UNAVAILABLE", retrievalConfig, context);
      throw new DependencyUnavailableError("Không thể sinh câu trả lời RAG");
    }

    if (modelResult.status === "NO_CONTEXT") return noEvidence(context);
    const contextByKey = new Map(context.map((item) => [item.key, item]));
    const cited = [...new Set(modelResult.citation_keys)].map((key) => contextByKey.get(key)).filter((item): item is ContextChunk => Boolean(item));
    if (cited.length === 0) {
      await this.saveFailed(input, user, sessionId, startedAt, "INVALID_CITATIONS", retrievalConfig, context);
      throw new DependencyUnavailableError("Mô hình không trả trích dẫn hợp lệ");
    }

    // Recheck access after the model call so a revoked document never leaves through answer/citations.
    trace.progress("checking");
    const answerDocumentIds = [...new Set(context.map((item) => item.document.id))];
    const finalDocuments = await this.repository.findAuthorizedDocuments(await this.currentActor(user), { ...input.filters, document_ids: answerDocumentIds });
    const finalIds = new Set(finalDocuments.map((document) => document.id));
    const finalCited = cited.filter((item) => finalIds.has(item.document.id));
    if (context.some((item) => !sameDocumentSource(item.document, finalDocuments.find((document) => document.id === item.document.id))) || answerDocumentIds.some((id) => !finalIds.has(id)) || finalCited.length === 0) return this.noContext(input, user, sessionId, startedAt, context, retrievalConfig);

    const citations = finalCited.map(toCitation);
    const latencyMs = Date.now() - startedAt;
    const prefixRows = asksMetadataAlongsideContent ? await loadDocumentMetadata(finalDocuments.filter((document) => answerDocumentIds.includes(document.id)), this.metadataSources) : [];
    const answer = asksMetadataAlongsideContent && contentMetadata && prefixRows.length ? `${metadataAnswer(prefixRows, { ...contentMetadata, kind: "detail" })}\n\n${modelResult.answer}` : modelResult.answer;
    const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer, status: "COMPLETED", conversation_context: { summary_task: input.conversation_context?.summary_task, query: input.question, filters: input.filters, document_ids: answerDocumentIds, listed_document_ids: input.conversation_context?.listed_document_ids }, answer_document_ids: answerDocumentIds, retrieved_chunk_ids: context.map((item) => item.candidate.key), citations, retrieval_config: retrievalConfig, llm_provider: this.config.llmProvider, llm_model: this.config.llmModel, latency_ms: latencyMs, created_at: new Date() });
    this.log({ event: "rag_completed", status: "COMPLETED", latency_ms: latencyMs, retrieved_chunk_count: context.length, citation_count: citations.length });
    return { chat_id: record.id, session_id: sessionId, status: "COMPLETED", answer, citations, latency_ms: latencyMs };
  }

  private async agentQuery(input: ExecutionInput, user: UserRecord, sessionId: string, startedAt: number, retrievalConfig: ChatRecordInput["retrieval_config"], trace: RagTrace): Promise<RagResult> {
    if (!(await this.repository.findAuthorizedDocuments(user, input.filters ?? {})).length) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
    if (Date.now() < this.circuitOpenUntil) {
      await this.saveFailed(input, user, sessionId, startedAt, "LLM_CIRCUIT_OPEN", retrievalConfig);
      throw new DependencyUnavailableError("Dịch vụ hỏi đáp đang tạm ngừng");
    }
    let result;
    try {
      result = await this.agent!.run(input.question, user, input.filters, trace, input.interpretation_source_ids, input.original_question);
      this.resetLlmFailures();
    } catch (error) {
      if (error instanceof AgentSourcesChangedError) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig);
      if (error instanceof ForbiddenError) throw error;
      if (error instanceof LlmOutputLimitError) {
        await this.saveFailed(input, user, sessionId, startedAt, "LLM_OUTPUT_LIMIT", retrievalConfig);
        throw new DependencyUnavailableError("Phản hồi vượt giới hạn độ dài và chưa hoàn tất. Hãy chia yêu cầu thành các phần nhỏ hơn.");
      }
      if (!(error instanceof AgentLimitError)) this.recordLlmFailure();
      await this.saveFailed(input, user, sessionId, startedAt, error instanceof AgentLimitError ? "AGENT_LIMIT_REACHED" : "AGENT_UNAVAILABLE", retrievalConfig);
      throw new DependencyUnavailableError(error instanceof AgentLimitError ? "Yêu cầu vượt giới hạn xử lý của trợ lý. Vui lòng thu hẹp câu hỏi và thử lại." : "Không thể tra cứu bằng trợ lý lúc này");
    }
    if (result.status !== "COMPLETED") return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, result.status === "NEEDS_CLARIFICATION" ? "Bạn vui lòng nêu rõ tên hoặc mã tài liệu và nội dung cần tra cứu." : NO_CONTEXT_ANSWER);
    const latencyMs = Date.now() - startedAt;
    const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, status: "COMPLETED", answer: result.answer, conversation_context: { query: input.question, filters: input.filters, document_ids: result.sourceDocumentIds, listed_document_ids: input.conversation_context?.listed_document_ids }, citations: result.citations, answer_document_ids: result.sourceDocumentIds, retrieved_chunk_ids: result.retrievedChunkIds, retrieval_config: retrievalConfig, llm_provider: this.config.llmProvider, llm_model: this.config.llmModel, latency_ms: latencyMs, created_at: new Date() });
    this.log({ event: "document_agent_completed", status: "COMPLETED", citation_count: result.citations.length, latency_ms: latencyMs });
    return { chat_id: record.id, session_id: sessionId, status: "COMPLETED", answer: result.answer, citations: result.citations, latency_ms: latencyMs };
  }

  private async catalog(input: ExecutionInput, user: UserRecord, sessionId: string, startedAt: number, retrievalConfig: ChatRecordInput["retrieval_config"], documents: SearchDocument[], catalog: { kind: "count" | "list"; subject: string; category?: string | null; shared?: boolean }): Promise<RagResult> {
    catalog = { ...catalog, shared: catalog.shared || input.conversation_context?.shared_only };
    const matches = documents.filter((document) => matchesCatalogSubject(document, catalog.subject));
    // Recheck the exact document set before exposing even a title or a count.
    const latest = matches.length ? await this.repository.findAuthorizedDocuments(await this.currentActor(user), { ...input.filters, document_ids: matches.map((document) => document.id) }) : [];
    const allowed = new Set(latest.map((document) => document.id));
    let visible = latest.filter((document) => allowed.has(document.id) && matchesCatalogSubject(document, catalog.subject));
    let sharedRole = user.role;
    if (catalog.shared) {
      const actor = await this.currentActor(user);
      const shares = visible.length ? await this.metadataSources!.publicShares!.findActiveByDocumentIds(visible.map((document) => document.id)) : [];
      const current = await this.currentActor(user);
      sharedRole = current.role;
      const sharedIds = new Set(shares.filter((share) => share.active && !share.revoked_at && (!share.expires_at || share.expires_at.getTime() > Date.now()) && (actor.role === "ADMIN" || share.created_by === actor.id) && (current.role === "ADMIN" || share.created_by === current.id)).map((share) => share.document_id));
      const shared = visible.filter((document) => sharedIds.has(document.id));
      const authorized = shared.length ? await this.repository.findAuthorizedDocuments(current, { ...input.filters, document_ids: shared.map((document) => document.id) }) : [];
      const authorizedIds = new Set(authorized.map((document) => document.id));
      visible = shared.filter((document) => authorizedIds.has(document.id));
    }
    const total = visible.length;
    const shown = catalog.kind === "list" ? visible.slice(0, 30).map((document) => ({ document_id: document.id, document_title: document.title, ...(document.document_code ? { document_code: document.document_code } : {}), ...(document.version ? { version: document.version } : {}) })) : [];
    const answer = catalog.shared && catalog.kind === "count"
      ? `Có ${total} tài liệu ${sharedRole === "ADMIN" ? "trong phạm vi bạn được phép xem" : "do bạn chia sẻ"} đang được chia sẻ ra bên ngoài bằng liên kết còn hiệu lực.`
      : catalog.category !== undefined
      ? `Có ${total} tài liệu ${total && catalog.category ? `thuộc danh mục “${catalog.category}”` : "phù hợp"} bạn được phép xem.`
      : catalog.kind === "count"
      ? `Bạn có thể xem ${total} tài liệu${catalog.subject ? ` phù hợp với “${catalog.subject}”` : ""}.`
      : `Tìm thấy ${total} tài liệu${catalog.subject ? ` phù hợp với “${catalog.subject}”` : ""}.${shown.length < total ? ` Hiển thị ${shown.length} tài liệu đầu tiên.` : ""}`;
    const latencyMs = Date.now() - startedAt;
    // A catalog snapshot must not retain titles or counts after access is revoked.
    const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer: "Đã trả kết quả danh mục tài liệu theo quyền truy cập tại thời điểm hỏi.", status: "CATALOG", conversation_context: { query: input.question, filters: input.filters, shared_only: catalog.shared, listed_document_ids: catalog.kind === "list" ? shown.map((document) => document.document_id) : undefined, document_ids: input.filters?.document_ids }, ...(shown.length === 1 ? { answer_document_ids: shown.map((document) => document.document_id) } : {}), retrieved_chunk_ids: [], citations: [], retrieval_config: retrievalConfig, latency_ms: latencyMs, created_at: new Date() });
    return { chat_id: record.id, session_id: sessionId, status: "CATALOG", answer, citations: [], documents: shown, total_documents: total, latency_ms: latencyMs };
  }

  private async metadata(input: ExecutionInput, user: UserRecord, sessionId: string, startedAt: number, retrievalConfig: ChatRecordInput["retrieval_config"], documents: SearchDocument[], intent: MetadataQuestion): Promise<RagResult> {
    if (intent.kind === "detail" && !intent.subject && documentSubjects(input.question).length < 2 && !Object.keys(intent.criteria).length && !input.filters?.document_ids?.length && documents.length > 1) return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Bạn vui lòng nêu tên hoặc mã tài liệu cần hỏi để mình trả lời đúng tài liệu.");
    const actor = await this.currentActor(user);
    const matches = (await loadDocumentMetadata(documents, this.metadataSources)).filter((row) => matchesMetadata(row, intent, actor));
    const refreshedActor = await this.currentActor(user);
    const latest = matches.length ? await this.repository.findAuthorizedDocuments(refreshedActor, { ...input.filters, document_ids: matches.map((row) => row.document.id) }) : [];
    // Build the answer from refreshed metadata, never the original snapshot.
    const refreshed = (await loadDocumentMetadata(latest, this.metadataSources)).filter((row) => matchesMetadata(row, intent, refreshedActor));
    const finalActor = await this.currentActor(user);
    const finalDocuments = refreshed.length ? await this.repository.findAuthorizedDocuments(finalActor, { ...input.filters, document_ids: refreshed.map((row) => row.document.id) }) : [];
    const allowed = new Set(finalDocuments.map((document) => document.id));
    const visible = refreshed.filter((row) => allowed.has(row.document.id) && matchesMetadata(row, intent, finalActor));
    const answer = metadataAnswer(visible, intent);
    const shown = intent.kind === "count" || intent.kind === "values" ? [] : visible.slice(0, 30).map(({ document }) => ({ document_id: document.id, document_title: document.title, ...(document.document_code ? { document_code: document.document_code } : {}), ...(document.version ? { version: document.version } : {}) }));
    const latencyMs = Date.now() - startedAt;
    const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer: "Đã trả thông tin quản lý tài liệu theo quyền truy cập tại thời điểm hỏi.", status: "CATALOG", conversation_context: { query: input.question, filters: input.filters, listed_document_ids: intent.kind === "list" ? shown.map((document) => document.document_id) : input.conversation_context?.listed_document_ids, document_ids: intent.kind === "detail" ? visible.map((row) => row.document.id) : undefined }, ...(intent.kind === "detail" || shown.length === 1 ? { answer_document_ids: visible.map((row) => row.document.id) } : {}), retrieved_chunk_ids: [], citations: [], retrieval_config: retrievalConfig, latency_ms: latencyMs, created_at: new Date() });
    return { chat_id: record.id, session_id: sessionId, status: "CATALOG", answer, citations: [], documents: shown, total_documents: visible.length, latency_ms: latencyMs };
  }

  private async systemCatalog(input: ExecutionInput, user: UserRecord, sessionId: string, startedAt: number, retrievalConfig: ChatRecordInput["retrieval_config"], intent: SystemCatalogQuestion): Promise<RagResult> {
    // Match the existing category API: USER sees ACTIVE entries; ADMIN sees all.
    if (intent.status === "INACTIVE" && user.role !== "ADMIN") return this.noContext(input, user, sessionId, startedAt, [], retrievalConfig, "Bạn chỉ được phép xem danh mục đang hoạt động.");
    const status = user.role === "ADMIN" ? intent.status : "ACTIVE";
    let entries;
    try { entries = await (intent.entity === "category" ? this.metadataSources!.masterData.listCategories(status) : this.metadataSources!.masterData.listDepartments(status)); }
    catch {
      await this.saveFailed(input, user, sessionId, startedAt, "METADATA_UNAVAILABLE", retrievalConfig);
      throw new DependencyUnavailableError("Không thể đọc danh mục hệ thống");
    }
    if ((await this.currentActor(user)).role !== user.role) throw new ForbiddenError("Quyền truy cập đã thay đổi. Vui lòng tải lại trang.");
    const active = entries.filter((entry) => entry.status === "ACTIVE").length;
    const scope = status === "INACTIVE" ? " ngừng hoạt động" : status === "ACTIVE" ? " đang hoạt động" : ` (${active} đang hoạt động, ${entries.length - active} ngừng hoạt động)`;
    const names = entries.map((entry) => `${entry.name} (${entry.code})${entry.status === "INACTIVE" ? " — ngừng hoạt động" : ""}`);
    const answer = `Hệ thống có ${entries.length} ${intent.entity === "category" ? "loại tài liệu" : "phòng ban"}${scope}.${intent.kind === "list" && names.length ? `\n${names.map((name) => `- ${name}`).join("\n")}` : ""}`;
    const latencyMs = Date.now() - startedAt;
    const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer: "Đã trả danh mục loại tài liệu của hệ thống theo quyền truy cập tại thời điểm hỏi.", status: "CATALOG", retrieved_chunk_ids: [], citations: [], retrieval_config: retrievalConfig, latency_ms: latencyMs, created_at: new Date() });
    // total_documents describes documents, so omit it for category counts.
    return { chat_id: record.id, session_id: sessionId, status: "CATALOG", answer, citations: [], documents: [], latency_ms: latencyMs };
  }

  private async currentActor(user: UserRecord): Promise<UserRecord> {
    if (!this.metadataSources) return user;
    const current = await this.metadataSources.users.findById(user.id);
    if (!current || current.status !== "ACTIVE" || current.token_version !== user.token_version) throw new ForbiddenError();
    return current;
  }

  private async conversation(input: ExecutionInput, user: UserRecord, sessionId: string, startedAt: number, retrievalConfig: ChatRecordInput["retrieval_config"], answer: string): Promise<RagResult> {
    const latencyMs = Date.now() - startedAt;
    const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer, status: "CONVERSATION", conversation_context: input.conversation_context, retrieved_chunk_ids: [], citations: [], retrieval_config: retrievalConfig, latency_ms: latencyMs, created_at: new Date() });
    return { chat_id: record.id, session_id: sessionId, status: "CONVERSATION", answer, citations: [], latency_ms: latencyMs };
  }

  private async askModel(input: ExecutionInput, context: ContextChunk[], user: UserRecord, trace: RagTrace, summaryDocuments?: SearchDocument[]): Promise<ModelResult> {
    const { question, original_question: originalQuestion, filters, interpretation_source_ids: interpretationSources = [] } = input;
    const userPrompt = JSON.stringify({ QUESTION: question,
      ...(originalQuestion && originalQuestion !== question ? { ORIGINAL_REQUEST: originalQuestion } : {}),
      CONTEXT: context.map((item) => ({ citation_key: item.key, code: item.document.document_code, title: item.document.title, version: item.document.version,
        location: item.candidate.source_location ?? (item.candidate.page_number ? `page:${item.candidate.page_number}` : undefined), content: item.content })),
    });
    const followupFormat = followupAnswerFormat(question);
    const table = followupFormat === "table" || Boolean(summaryDocuments && summaryFormat(summaryDocuments.length) === "table");
    const formatInstruction = followupFormat ? `\nChỉ chuyển cách trình bày cho đúng chủ đề cụ thể trong QUESTION; không tóm tắt toàn bộ tài liệu hoặc chuyển sang tác giả/chủ đề khác. ${followupFormat === "table" ? "Bắt buộc trình bày bảng Markdown có hàng tiêu đề, hàng phân cách và các hàng dữ liệu; mỗi hàng là một ý liên quan đến chủ đề, không phải mỗi tài liệu một hàng." : "Bắt buộc trình bày bằng đoạn văn tự nhiên, không bảng hoặc danh sách."} Chỉ dùng bằng chứng trong CONTEXT, giữ citation_keys riêng.` : "";
    const summaryInstruction = summaryDocuments ? `\nTóm tắt riêng từng tài liệu trong CONTEXT theo mức độ chi tiết người dùng cần. Mỗi tài liệu phải có citation riêng. Không coi ví dụ hoặc tài liệu được trích trong báo cáo là chủ đề chính của toàn báo cáo. Chỉ mô tả phạm vi nội dung có trong CONTEXT. Không ghi thuật ngữ CONTEXT, mã C1/C2 hoặc nhãn nguồn giả vào answer; đặt mã nguồn riêng trong citation_keys.${table ? " Bắt buộc trình bày bảng Markdown, mỗi tài liệu một hàng, dùng tên thật của tài liệu trong cột Tài liệu." : " Chỉ có một tài liệu: bắt buộc tóm tắt bằng đoạn văn tự nhiên, không bảng, không tiêu đề riêng, không danh sách hoặc đánh số, không cần mở đầu bằng tên tài liệu."}` : "";
    const controller = new AbortController();
    const expiresAt = Date.now() + this.config.llmTimeoutMs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error("Answer deadline")); }, this.config.llmTimeoutMs); });
    // Observe early expiry while permission checks run; Promise.race still receives the rejection.
    void deadline.catch(() => undefined);
    const responseSchema = { type: "object", additionalProperties: false, required: ["status", "answer", "citation_keys"], properties: {
      status: { type: "string", enum: ["COMPLETED", "NO_CONTEXT"] }, answer: { type: "string", maxLength: this.config.maxAnswerChars },
      citation_keys: { type: "array", items: { type: "string", enum: context.map((item) => item.key) }, maxItems: context.length },
    } };
    try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const actor = await this.currentActor(user);
      if (!(await this.interpretationSourcesReadable(user, interpretationSources, input.source_read_at))) return { status: "NO_CONTEXT", answer: "", citation_keys: [] };
      {
        const documents = await this.repository.findAuthorizedDocuments(actor, { ...filters, document_ids: context.map((item) => item.document.id) });
        if (context.some((item) => !documents.some((document) => document.id === item.document.id && sameDocumentSource(item.document, document)))) return { status: "NO_CONTEXT", answer: "", citation_keys: [] };
      }
      if (controller.signal.aborted) throw new Error("Answer deadline");
      const retryInstruction = attempt ? "\nPhản hồi trước không đạt yêu cầu về schema, nội dung hoặc nguồn. Trả lại JSON đúng schema với nội dung hợp lệ và trích dẫn được cung cấp." : "";
      const output = await trace.measure("model_ms", () => Promise.race([this.llm.complete({ systemPrompt: SYSTEM_PROMPT + summaryInstruction + formatInstruction + retryInstruction, userPrompt, timeoutMs: Math.max(1, expiresAt - Date.now()), signal: controller.signal, responseFormat: "json", responseSchema, maxOutputTokens: this.config.maxOutputTokens, onMetrics: trace.modelMetrics }), deadline]));
      await this.currentActor(user);
      if (!(await this.interpretationSourcesReadable(user, interpretationSources, input.source_read_at))) return { status: "NO_CONTEXT", answer: "", citation_keys: [] };
      try {
        const parsed = parseModelResult(output, this.config.maxAnswerChars);
        if (parsed.status === "NO_CONTEXT") return parsed;
        if (hasUnknownCitation(parsed.answer, parsed.citation_keys)) continue;
        if (summaryDocuments) parsed.answer = cleanSummarySourceLabels(parsed.answer, context.map((item) => ({ key: item.key, title: item.document.title, code: item.document.document_code, content: item.content })));
        const allowed = new Set(context.map((item) => item.key));
        const citedDocuments = new Set(context.filter((item) => parsed.citation_keys.includes(item.key)).map((item) => item.document.id));
        const completeSummary = !summaryDocuments || summaryDocuments.every((doc) => citedDocuments.has(doc.id) && (summaryDocuments.length === 1 || summaryName(parsed.answer).includes(summaryName(doc.title))));
        const validTable = table ? /(?:^|\n)\s*\|?.+\|.+\n\s*\|?\s*:?-{3,}/u.test(parsed.answer) : !summaryDocuments && followupFormat !== "prose" || isProseSummary(parsed.answer);
        if (parsed.answer && !containsCode(parsed.answer) && parsed.citation_keys.length > 0 && parsed.citation_keys.every((key) => allowed.has(key)) && completeSummary && validTable) {
          const sourceDocuments = new Map(context.map((item) => [item.key, item.document.id]));
          return { ...parsed, answer: formatCitationReferences(parsed.answer, parsed.citation_keys, (key) => sourceDocuments.get(key)!) };
        }
      } catch {
        if (attempt === 1) throw new Error("Invalid RAG model output");
      }
    }
    throw new Error("Invalid RAG model output");
    } finally { if (timer) clearTimeout(timer); controller.abort(); }
  }

  private async noContext(input: ExecutionInput, user: UserRecord, sessionId: string, startedAt: number, context: ContextChunk[], retrievalConfig: ChatRecordInput["retrieval_config"], answer = NO_CONTEXT_ANSWER, clarificationContext?: ConversationContext): Promise<RagResult> {
    if (answer === NO_CONTEXT_ANSWER && input.filters?.document_ids?.length === 1) {
      answer = "Mình chưa tìm thấy thông tin này trong tài liệu đang hỏi. Bạn có thể thử hỏi về một mục hoặc một chi tiết cụ thể trong tài liệu.";
    }
    clarificationContext ??= input.conversation_context?.summary_task ? input.conversation_context : undefined;
    const latencyMs = Date.now() - startedAt;
    const record = await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, answer, status: "NO_CONTEXT", ...(clarificationContext?.pending_action ? { conversation_context: clarificationContext } : {}), retrieved_chunk_ids: context.map((item) => item.candidate.key), citations: [], retrieval_config: retrievalConfig, latency_ms: latencyMs, created_at: new Date() });
    this.log({ event: "rag_completed", status: "NO_CONTEXT", latency_ms: latencyMs, retrieved_chunk_count: context.length, citation_count: 0 });
    return { chat_id: record.id, session_id: sessionId, status: "NO_CONTEXT", answer, citations: [], latency_ms: latencyMs };
  }

  private async saveFailed(input: ExecutionInput, user: UserRecord, sessionId: string, startedAt: number, errorCode: string, retrievalConfig: ChatRecordInput["retrieval_config"], context: ContextChunk[] = []): Promise<void> {
    try { await this.persistFor(input, { session_id: sessionId, user_id: user.id, question: input.original_question ?? input.question, status: "FAILED", conversation_context: input.conversation_context?.summary_task ? input.conversation_context : undefined, retrieved_chunk_ids: context.map((item) => item.candidate.key), citations: [], retrieval_config: retrievalConfig, llm_provider: this.config.llmProvider, llm_model: this.config.llmModel, latency_ms: Date.now() - startedAt, error_code: errorCode, created_at: new Date() }); }
    catch { this.log({ event: "rag_failure_persistence_failed", error_code: errorCode }); }
  }

  private async persist(input: ChatRecordInput): Promise<{ id: string }> {
    try { return await this.chats.create(input); }
    catch { throw new DependencyUnavailableError("Không thể lưu lịch sử RAG"); }
  }

  private persistFor(input: ExecutionInput, record: ChatRecordInput) {
    const ids = [...new Set([...(record.answer_document_ids ?? []), ...(input.interpretation_source_ids ?? [])])];
    return this.persist({ ...record, source_read_at: input.source_read_at, ...(ids.length ? { answer_document_ids: ids } : {}) });
  }

  private async interpretationSourcesReadable(user: UserRecord, ids: string[], readAt?: Date) {
    if (!ids.length) return true;
    const allowed = await this.repository.findAuthorizedDocuments(await this.currentActor(user), { document_ids: ids });
    return ids.every((id) => allowed.some((doc) => doc.id === id && (!readAt || !doc.file_updated_at || doc.file_updated_at <= readAt)));
  }

  private recordLlmFailure(): void {
    this.consecutiveLlmFailures += 1;
    if (this.consecutiveLlmFailures >= this.config.circuitFailureThreshold) this.circuitOpenUntil = Date.now() + this.config.circuitOpenMs;
  }

  private resetLlmFailures(): void {
    this.consecutiveLlmFailures = 0;
    this.circuitOpenUntil = 0;
  }

  private retrievalConfig(): ChatRecordInput["retrieval_config"] {
    return { keyword_candidate_k: this.config.keywordCandidates, vector_candidate_k: this.config.vectorCandidates, rrf_k: this.config.rrfK, top_k: this.config.topK, min_vector_score: this.config.minVectorScore, search_mode: "HYBRID" };
  }
}

function normalized(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/gu, "").replace(/đ/giu, "d").toLocaleLowerCase("vi");
}

function matchesCatalogSubject(document: SearchDocument, subject: string): boolean {
  if (!subject) return true;
  const haystack = normalized([document.title, document.document_code, document.description].filter(Boolean).join(" "));
  const terms = normalized(subject).split(/\s+/u).filter((term) => term.length > 1 && !["tai", "lieu", "van", "ban", "nay", "kia", "cac", "cho", "toi"].includes(term));
  return terms.length > 0 && terms.every((term) => haystack.includes(term));
}

function isChunk(candidate: SearchCandidate): boolean { return candidate.match_type === "CHUNK"; }

// Only reorder chunks from the same document, preserving inter-document ranking.
function prioritizeDurationRows(ranked: SearchCandidate[], question: string) {
  const durations = normalizeMetadata(question).match(/\b\d+\s+(?:ngay|tuan|thang|gio)\b/gu);
  if (durations?.length !== 1) return ranked;
  const duration = durations[0]!;
  const preferred = new Map<string, SearchCandidate[]>();
  for (const item of ranked) {
    // Match the condition, never the notice period in the next column.
    const condition = item.content.split(/\r?\n/u).map(normalizeMetadata)
      .find(line => /^(truong hop|dieu kien)\s*:/u.test(line));
    const text = condition ?? normalizeMetadata(item.content.split("|")[0] ?? "");
    if (text.match(/\b\d+\s+(?:ngay|tuan|thang|gio)\b/gu)?.includes(duration)) {
      const rows = preferred.get(item.document_id) ?? [];
      rows.push(item);
      preferred.set(item.document_id, rows);
    }
  }
  if (!preferred.size) return ranked;
  const matching = new Set([...preferred.values()].flat());
  for (const item of ranked) {
    if (!matching.has(item)) preferred.get(item.document_id)?.push(item);
  }
  return ranked.map(item => preferred.get(item.document_id)?.shift() ?? item);
}

function fuseCandidates(keyword: SearchCandidate[], vector: SearchCandidate[], rrfK: number): SearchCandidate[] {
  const fused = new Map<string, SearchCandidate & { fusedScore: number }>();
  const add = (candidate: SearchCandidate, rank: number) => {
    const existing = fused.get(candidate.key);
    const contribution = 1 / (rrfK + rank);
    if (existing) existing.fusedScore += contribution;
    else fused.set(candidate.key, { ...candidate, fusedScore: contribution });
  };
  keyword.forEach((candidate, index) => add(candidate, index + 1));
  vector.forEach((candidate, index) => add(candidate, index + 1));
  return [...fused.values()].sort((left, right) => right.fusedScore - left.fusedScore || right.raw_score - left.raw_score || left.key.localeCompare(right.key));
}

function buildContext(ranked: SearchCandidate[], documents: Map<string, SearchDocument>, topK: number, maxTokens: number): ContextChunk[] {
  const result: ContextChunk[] = [];
  const seen = new Set<string>();
  let remaining = maxTokens;
  for (const candidate of ranked) {
    if (result.length >= topK || remaining <= 0) break;
    const document = documents.get(candidate.document_id);
    if (!document) continue;
    const fingerprint = candidate.content.normalize("NFC").replace(/\s+/gu, " ").trim().toLocaleLowerCase("vi");
    if (!fingerprint || seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    const estimate = candidate.token_count ?? candidate.word_count ?? Math.max(1, Math.ceil(candidate.content.length / 4));
    const allowed = Math.min(remaining, estimate);
    const content = estimate <= remaining ? candidate.content : candidate.content.slice(0, Math.max(1, allowed * 4));
    if (!content.trim()) continue;
    result.push({ candidate, document, key: `C${result.length + 1}`, content });
    remaining -= allowed;
  }
  return result;
}

function parseModelResult(output: string, maxAnswerChars: number): ModelResult {
  const trimmed = output.trim().replace(/^```(?:json)?\s*/iu, "").replace(/\s*```$/u, "");
  const value = JSON.parse(trimmed) as Record<string, unknown>;
  if (value.status !== "COMPLETED" && value.status !== "NO_CONTEXT") throw new Error("Invalid RAG status");
  // Refusals never expose model-authored text or citations, so status alone is sufficient.
  if (value.status === "NO_CONTEXT") return { status: "NO_CONTEXT", answer: "", citation_keys: [] };
  if (typeof value.answer !== "string" || value.answer.trim().length > maxAnswerChars) throw new Error("Invalid RAG answer");
  if (!Array.isArray(value.citation_keys) || value.citation_keys.some((key) => typeof key !== "string")) throw new Error("Invalid RAG citations");
  return { status: value.status, answer: value.answer.trim(), citation_keys: value.citation_keys as string[] };
}

function toCitation(item: ContextChunk): RagCitation {
  return {
    document_id: item.document.id,
    ...(item.document.document_code ? { document_code: item.document.document_code } : {}),
    document_title: item.document.title,
    ...(item.document.version ? { version: item.document.version } : {}),
    ...(item.candidate.page_number ? { page_number: item.candidate.page_number } : {}),
    ...(item.candidate.source_location ? { source_location: item.candidate.source_location } : {}),
    chunk_id: item.candidate.key,
    excerpt: item.candidate.content.trim(),
  };
}
