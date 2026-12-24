export interface HealthResponse {
  status: "ok";
  timestamp: string;
}

export interface ErrorResponse {
  error: { code: string; message: string; details?: Array<Record<string, unknown>> };
  request_id: string;
}

export type Role = "ADMIN" | "USER";
export type UserStatus = "ACTIVE" | "LOCKED";
export type AccountSyncStatus = "SYNCED" | "FAILED" | "NOT_SYNCED" | "NOT_APPLICABLE";
export type AuthSource = "LOCAL" | "NKS";
export type MasterStatus = "ACTIVE" | "INACTIVE";
export type AccessLevel = "PUBLIC" | "DEPARTMENT" | "RESTRICTED";
export const INITIAL_DOCUMENT_VERSION = "v1";
export const MAX_BULK_USERS = 50;
export const SESSION_IDLE_TIMEOUT_MS = 5 * 60_000;
export interface SessionActivityResponse { data: { access_token: string; token_type: "Bearer"; expires_in: number } }
export interface BulkUserResult { row: number; status: "CREATED" | "CONFLICT" | "INVALID" | "FAILED"; user?: UserDto; message?: string }
export interface BulkUsersResponse { data: { created_count: number; failed_count: number; results: BulkUserResult[] } }
export type DocumentStatus = "PENDING" | "PROCESSING" | "READY" | "FAILED" | "PENDING_REVIEW" | "REJECTED" | "WITHDRAWN";
export const FILE_TYPES = ["PDF", "DOCX", "DOC", "XLS", "XLSX", "TXT", "MD"] as const;
export const DEFAULT_NKS_PROFILE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export type FileType = typeof FILE_TYPES[number];
export const FILE_TYPE_FILTER_GROUPS = [
  { id: "PDF", label: "PDF", fileTypes: ["PDF"] },
  { id: "WORD", label: "DOCX", fileTypes: ["DOC", "DOCX"] },
  { id: "SPREADSHEET", label: "XLSX", fileTypes: ["XLS", "XLSX"] },
  { id: "TEXT", label: "TXT / MD", fileTypes: ["TXT", "MD"] },
] as const satisfies readonly { id: string; label: string; fileTypes: readonly FileType[] }[];
export type FileTypeFilterGroupId = typeof FILE_TYPE_FILTER_GROUPS[number]["id"];

export interface StructuredElementStyleDto {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  alignment?: "left" | "center" | "right" | "justify";
  fontSize?: number;
  lineSpacing?: number;
  spaceBefore?: number;
  spaceAfter?: number;
  indentLeft?: number;
  indentRight?: number;
  firstLineIndent?: number;
}

export interface StructuredTextRunDto {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface StructuredTableCellDto {
  text: string;
  row: number;
  column: number;
  rowspan?: number;
  colspan?: number;
  is_header?: boolean;
  address?: string;
  formula?: string;
  value?: string | number | boolean | null;
  style?: StructuredElementStyleDto;
}

export interface NormalizedTableHeaderDto {
  column: number;
  text: string;
}

export interface NormalizedTableCellDto {
  column: number;
  text: string;
  rowspan: number;
  colspan: number;
  style?: StructuredElementStyleDto;
}

export interface NormalizedTableContextDto {
  label: string;
  text: string;
  name?: string;
  code?: string;
}

export interface NormalizedTableRowDto {
  id: string;
  type: "group_header" | "data";
  page: number;
  source_element_id: string;
  source_row_index: number;
  cells: NormalizedTableCellDto[];
  raw_cells: string[];
  normalization_status: "normalized" | "needs_review";
  context?: NormalizedTableContextDto;
}

export interface StructuredElementDto {
  id: string;
  type: "heading" | "paragraph" | "table" | "list" | "image";
  order: number;
  text?: string;
  runs?: StructuredTextRunDto[];
  bbox?: [number, number, number, number];
  source_bboxes?: [number, number, number, number][];
  line_id?: string;
  source_line_ids?: string[];
  region_id?: string;
  column_index?: number;
  rows?: string[][];
  cells?: StructuredTableCellDto[][];
  headers?: NormalizedTableHeaderDto[];
  normalized_rows?: NormalizedTableRowDto[];
  source_element_ids?: string[];
  page_from?: number;
  page_to?: number;
  normalization_status?: "normalized" | "needs_review";
  heading_level?: number;
  heading_number?: string;
  heading_title?: string;
  list_level?: number;
  list_marker?: string;
  caption?: string;
  media_ref?: string;
  media_type?: string;
  ocr_applied?: boolean;
  source_type?: "document" | "spreadsheet";
  sheet_name?: string;
  range?: string;
  row_from?: number;
  row_to?: number;
  column_from?: number;
  column_to?: number;
  style?: StructuredElementStyleDto;
}

export interface StructuredPageDto {
  pageNumber: number;
  width: number;
  height: number;
  elements: StructuredElementDto[];
}

export interface StructuredDocumentDto {
  documentId: string;
  type: "structured_document";
  parserVersion: string;
  revision?: number;
  pages: StructuredPageDto[];
}

export interface UserDto {
  id: string;
  username: string;
  display_name: string;
  email: string | null;
  role: Role;
  department_id: string | null;
  status: UserStatus;
  auth_source: AuthSource;
  avatar_url: string | null;
  account_sync_status: AccountSyncStatus;
  last_synced_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountProfileDto {
  display_name: string;
  avatar_url: string | null;
  firstname?: string | null;
  lastname?: string | null;
  email?: string | null;
  phone?: string | null;
  intro?: string | null;
  gender?: string | null;
  dob?: string | null;
  pob?: string | null;
  id_number?: string | null;
  id_date?: string | null;
  id_place?: string | null;
  cccd_front_url?: string | null;
  cccd_back_url?: string | null;
}

export interface DocumentAudioSectionDto {
  index: number;
  element_id: string | null;
  text: string;
  start_seconds: number;
  duration_seconds: number;
  content_type: string;
}

export interface DocumentAudioDto {
  generation_progress?: { completed_sections: number; total_sections: number };
  id: string;
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  content_revision: number;
  is_stale: boolean;
  is_partial?: boolean;
  voice_id: string;
  voice_name: string;
  duration_seconds: number;
  created_at: string;
  updated_at: string;
  created_by?: string;
  error: string | null;
  sections: DocumentAudioSectionDto[];
}

export interface DocumentAudioResponse {
  data: { audio: DocumentAudioDto | null; versions: DocumentAudioDto[]; can_manage: boolean; can_generate: boolean; voices: Array<{ id: string; name: string }> };
}

export interface LoginResponse {
  data: {
    access_token: string;
    token_type: "Bearer";
    expires_in: number;
    user: UserDto;
    account_profile: AccountProfileDto;
  };
}

export interface DepartmentDto {
  id: string;
  name: string;
  code: string;
  parent_id: string | null;
  status: MasterStatus;
  created_at: string;
  updated_at: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: MasterStatus;
  created_at: string;
  updated_at: string;
}

export interface ProcessingProgressDto {
  stage: "READING" | "EXTRACTING" | "NORMALIZING" | "CHUNKING" | "EMBEDDING" | "SUMMARIZING" | "COMPLETED";
  percent: number;
  completed_units?: number;
  total_units?: number;
  updated_at: string;
}

export interface DocumentValidity { from: string | null; until: string | null }

export function validityStatus(period: DocumentValidity | null | undefined, today: string) {
  if (!period?.from && !period?.until) return "UNSPECIFIED";
  if (period.from && today < period.from) return "UPCOMING";
  if (period.until && today > period.until) return "EXPIRED";
  return "ACTIVE";
}

export interface DocumentDto {
  validity?: DocumentValidity | null;
  id: string;
  document_code: string | null;
  title: string;
  description: string | null;
  original_file_name: string;
  file_type: FileType;
  mime_type: string;
  file_size: number;
  checksum_sha256: string;
  category_id: string;
  department_id: string;
  access_level: AccessLevel;
  allowed_department_ids?: string[];
  allowed_user_ids?: string[];
  version: string | null;
  status: DocumentStatus;
  submitted_at?: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  review_reason?: string | null;
  review_decision?: "APPROVED" | "REJECTED" | "WITHDRAWN" | null;
  submission_history?: { action: "APPROVED" | "REJECTED" | "WITHDRAWN" | "RESUBMITTED"; actor_user_id: string; at: string; reason?: string }[];
  processing_attempts?: number;
  processing_progress?: ProcessingProgressDto | null;
  processing_error?: { code: string; message: string } | null;
  chunk_count: number;
  ai_summary: string | null;
  ai_summary_status: "PENDING" | "READY" | "FAILED" | "DISABLED";
  ai_summary_model: string | null;
  ai_summary_content_revision: number | null;
  ai_summary_updated_at: string | null;
  ai_summary_error?: { code: string; message: string } | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RecentlyOpenedDocumentDto extends DocumentDto {
  recently_opened_at: string;
}

export interface BookmarkedDocumentDto extends DocumentDto {
  bookmarked_at: string;
}

export interface PublicDocumentShareStatusResponse {
  data: { active: boolean; can_manage: boolean; approval_required?: boolean; document_updated_at?: string; document_access_level?: AccessLevel; short_code: string | null; allow_download: boolean; allow_original_view?: boolean; allow_audio?: boolean; allow_audio_download?: boolean; expires_at: string | null; created_at: string | null };
}

export interface PublicDocumentShareCreatedResponse {
  data: { short_code: string; allow_download: boolean; allow_original_view?: boolean; allow_audio?: boolean; allow_audio_download?: boolean; expires_at: string | null; created_at: string };
}

export interface PublicDocumentResponse {
  data: {
    document_code: string | null;
    title: string;
    description: string | null;
    file_type: FileType;
    file_size: number;
    version: string | null;
    updated_at: string;
    ai_summary: string | null;
    ai_summary_status: "PENDING" | "READY" | "FAILED" | "DISABLED";
    ai_summary_updated_at: string | null;
    content: string;
    allow_download: boolean;
    allow_original_view?: boolean;
    category_name?: string | null;
    allow_audio?: boolean;
    allow_audio_download?: boolean;
    audio?: DocumentAudioDto | null;
    relations: Array<{ relation_type: RelationType; title: string; document_code?: string | null; summary?: string | null; file_type?: FileType; version?: string | null; updated_at?: string; match_text?: string | null; short_code?: string; target_url?: string; requires_login: boolean; target_element_id?: string | null }>;
    structured: Omit<StructuredDocumentDto, "documentId"> | null;
  };
}

export type RelationType = "REFERENCES" | "ATTACHMENT" | "REPLACES" | "RELATED";

export interface DocumentRelationDto {
  id: string;
  source_document_id: string;
  target_document_id: string | null;
  target_url: string | null;
  relation_type: RelationType;
  note: string | null;
  target_element_id?: string | null;
  created_by: string;
  created_at: string;
  target_document?: DocumentDto; // To be populated when reading
}

export type SearchMode = "KEYWORD" | "SEMANTIC" | "HYBRID";
export type ChunkContentType = StructuredElementDto["type"] | "table_row" | "mixed";

export interface SearchResultDto {
  match_type: "CHUNK" | "METADATA";
  chunk_id: string | null;
  chunk_index: number | null;
  document_id: string;
  document_code: string | null;
  title: string;
  version: string | null;
  page_number: number | null;
  source_location: string | null;
  heading_path: string[];
  section_number: string | null;
  section_title: string | null;
  element_ids: string[];
  table_id: string | null;
  source_row_ids: string[];
  content_type: ChunkContentType | null;
  source_type: "document" | "spreadsheet" | null;
  sheet_name: string | null;
  range: string | null;
  row_from: number | null;
  row_to: number | null;
  column_from: number | null;
  column_to: number | null;
  token_count: number | null;
  word_count: number | null;
  document_version: string | null;
  content_revision: number | null;
  occurrence_count: number;
  excerpt: string;
  score: number;
}

export interface SearchResponse {
  data: SearchResultDto[];
  meta: { page: number; limit: number; total: number; total_matches: number; total_documents: number; total_occurrences: number; total_pages: number };
}

export interface RagCitationDto {
  document_id: string;
  document_code?: string;
  document_title: string;
  version?: string;
  page_number?: number;
  source_location?: string;
  chunk_id: string | null;
  source_kind?: "CHUNK" | "METADATA" | "RELATION";
  relation_id?: string;
  related_document_id?: string;
  excerpt: string;
}

export interface RagRequest {
  question: string;
  session_id?: string;
  context_chat_id?: string;
  filters?: { department_id?: string; category_id?: string; document_ids?: string[] };
}

export type RagProgressStage = "understanding" | "finding" | "building_context" | "generating" | "checking";
export type RagStreamEvent =
  | { event: "progress"; data: { stage: RagProgressStage } }
  | { event: "result"; data: RagResponse }
  | { event: "failure"; data: { status: number; code: string } };

export interface AttachmentAnswerResponse {
  data: { answer: string; sources: string[]; limited: boolean };
}

export interface RagResponse {
  data: {
    chat_id: string;
    session_id: string;
    status: "COMPLETED" | "CATALOG" | "CONVERSATION" | "NO_CONTEXT";
    answer: string;
    citations: RagCitationDto[];
    documents?: { document_id: string; document_title: string; document_code?: string; version?: string }[];
    total_documents?: number;
    latency_ms: number;
  };
}

export interface ChatDto {
  id: string;
  session_id: string;
  question: string;
  answer: string | null;
  status: "COMPLETED" | "CATALOG" | "CONVERSATION" | "NO_CONTEXT" | "FAILED";
  citations: RagCitationDto[];
  citations_unavailable: boolean;
  latency_ms: number;
  created_at: string;
}

export interface ChatListResponse {
  data: ChatDto[];
  meta: { page: number; limit: number; total: number; total_pages: number };
}

export interface ChatSessionDto {
  pinned?: boolean;
  session_id: string;
  title: string;
  turn_count: number;
  created_at: string;
  updated_at: string;
}

export interface ChatSessionListResponse {
  data: ChatSessionDto[];
  meta: ChatListResponse["meta"];
}

export type FeedbackRating = "HELPFUL" | "NOT_HELPFUL";
export type FeedbackReason = "WRONG_SOURCE" | "MISSING_INFORMATION" | "IRRELEVANT" | "OTHER";

export interface FeedbackRequest {
  chat_id: string;
  rating: FeedbackRating;
  reason?: FeedbackReason;
  comment?: string;
}

export interface FeedbackDto extends Omit<FeedbackRequest, "reason" | "comment"> {
  id: string;
  user_id: string;
  reason: FeedbackReason | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminMetricsDto {
  documents_by_status: Record<"PENDING" | "PROCESSING" | "READY" | "FAILED", number>;
  total_users: number;
  total_queries: number;
  feedback: { helpful: number; not_helpful: number };
  document_readership: {
    period_days: 7 | 30 | 365;
    unique_readers: number;
    documents_viewed: number;
    popular_documents: {
      document_id: string;
      title: string;
      document_code: string | null;
      file_type: string;
      viewer_count: number;
      last_opened_at: string;
    }[];
  };
}
export interface DocumentFileVersionDto {
  revision: number; version: string | null; original_file_name: string; file_type: FileType;
  file_size: number; uploaded_at: string; replaced_at: string | null; is_current: boolean;
}
export interface NotificationDto {
  id: string;
  kind: "UPDATED" | "SUBMITTED" | "UPLOADED" | "REVIEW_REQUESTED" | "APPROVED" | "REJECTED" | "WITHDRAWN" | "READY" | "FAILED";
  document_id: string;
  document_title: string;
  title: string;
  message: string;
  created_at: string;
  read: boolean;
  href: string;
}
export interface AuditLogDto {
  id: string; action: string; outcome: "SUCCESS" | "FAILURE";
  actor_user_id: string | null; actor_name: string | null;
  actor_username?: string | null; resource_name?: string | null; resource_code?: string | null;
  resource_type: string; resource_id: string | null; request_id: string; created_at: string;
}

export interface DocumentQuestionSuggestionsResponse {
  data: { questions: string[]; file_revision: number; content_revision: number; cached: boolean };
}
export interface AuditLogListResponse {
  data: AuditLogDto[];
  meta: { page: number; limit: number; total: number; total_pages: number };
}

const documentCodeClock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
export function documentCodePrefix(departmentCode: string, date: Date) {
  const parts = Object.fromEntries(documentCodeClock.formatToParts(date).map(({ type, value }) => [type, value]));
  return departmentCode + "-" + parts.year + parts.month + parts.day + "-" + parts.hour + parts.minute + parts.second;
}
