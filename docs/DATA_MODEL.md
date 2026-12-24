# Mô hình dữ liệu MongoDB

## Mốc hoạt động phiên

Collection `auth_sessions` lưu `_id` kiểu chuỗi, trùng `jti` do server cấp, và `expires_at` kiểu Date, bằng thời điểm thao tác gần nhất đã ghi nhận cộng 5 phút. TTL index `{ expires_at: 1 }` với `expireAfterSeconds: 0` dọn bản ghi cũ. Truy vấn luôn tự loại bản ghi quá hạn, kể cả trước khi TTL dọn. Cập nhật có điều kiện chỉ kéo dài bản ghi còn hạn và thao tác đăng xuất xóa bản ghi theo `jti`. Trình duyệt lưu mốc hoạt động gần nhất trong `sessionStorage` theo tab. Collection không lưu JWT, mật khẩu hoặc token NKS.

## Thùng rác, theo dõi, phản hồi — 2026-12-14

- documents.in_trash là boolean tùy chọn. Khi true phải có deleted_at và deleted_by, không có _active và không bật cleanup_pending. Index partial { in_trash: 1, deleted_at: -1 } dành cho in_trash=true. Khôi phục đặt lại _active=true, bỏ ba trường thùng rác và áp dụng lại unique index hiện có. Không tự chuyển dữ liệu xóa cũ.
- document_follows chứa user_id và document_id kiểu ObjectId, baseline kiểu Date bằng updated_at khi bắt đầu theo dõi. Unique index { user_id: 1, document_id: 1 }. Thông báo UPDATED dùng notification_reads hiện có với ID dạng documentId:UPDATED:0:epochMillis.
- feedback thêm reviewed_at kiểu Date và reviewed_by kiểu ObjectId tùy chọn. Hai trường bị xóa khi mở lại hoặc khi chủ sở hữu cập nhật phản hồi. Không lưu bản sao hội thoại.

## Tra nhật ký theo tên — 2026-12-07

Không đổi audit_logs hoặc ghi tên snapshot vào metadata. MongoAuditRepository lookup users(display_name,username) và documents(title,document_code; deleted_at không tồn tại) theo ObjectId và loại đối tượng. DTO thêm actor_username/resource_name/resource_code nullable, chỉ Admin. Regex tìm tên được escape, đối chiếu trước facet count/page. Không index hoặc migration mới; tham chiếu nguồn đã xóa không khôi phục tên từ metadata cũ.

## Phê duyệt chia sẻ ngoài — ADR-060 (2026-12-06)

document_public_shares thêm optional publication: `{policy_version:1, approved_by:string(ObjectId hex), approved_at:Date, approver_token_version:integer, document_fingerprint:string(SHA256 hex)}`. Chỉ backend ghi từ Admin đã xác thực; stamp không có trong public DTO hoặc client request. Hợp lệ khi fingerprint hiện tại khớp và approver còn ACTIVE/ADMIN với cùng token_version. Hash gồm source ID/ACL/phòng ban/allowlists đã sort/file_revision/content_revision/checksum/updated_at/title. Nội dung hoặc ACL quay lại giá trị cũ vẫn phải đổi updated_at qua API nên không tự phục hồi stamp.

Không backfill/migration/index mới, không auto approve legacy; record thiếu publication mặc định không công khai. Status/list Admin tính APPROVAL_REQUIRED, source/grant vô hiệu không lộ URL. Reapprove CAS revoke theo_id/active/document_id rồi insert record/code mới; active unique index hiện có chặn trùng, giữrecordold phục vụ đối chiếu. Update/revoke đều có expectedShareId, không thao tác theo document_id đơn thuần khi đã đọc snapshot.

## Câu hỏi gợi ý — ADR-059 (2026-12-06)

Không thêm field/collection/index/migration. Cache RAM chỉ giữ tối đa100entry mặc định, mỗi entry tối đa5chuỗi câu hỏi/max200ký tự và expiresAt, key SHA256 theo nguồn/phiên bản/model. Evidence không lưu cache hoặc DTO; không lưu prompts/chats/tài liệu giả định. Entry hết hạn được dọn khi request tiếp theo, LRU eviction trước insert; restart xóa toàn bộ cache. Request đang sinh được single-flight theo source key, mọi waiter phải kiểm quyền lại trước trả kết quả.

## Gửi lại và nhật ký — ADR-057/058 (2026-12-06)

- documents.submission_history là mảng tối đa100 `{action: APPROVED|REJECTED|WITHDRAWN|RESUBMITTED, actor_user_id: string, at: Date, reason?: string(max2000)}`. Chỉ DTO endpoint bản gửi cho owner/Admin trả mảng này, ngày dạng ISO. Dữ liệu cũ không cần backfill: khi gửi lại REJECTED chưa có history, lưu quyết định cũ trước event RESUBMITTED. Quyết định đang chờ được unset review_decision/review_reason/reviewed_at/reviewed_by; submitted_at/updated_at đổi cùng CAS.
- Thay tệp khi gửi lại archive currentFileVersion vào file_versions, tăng file_revision, giữ version v1/ID/created_by, không tạo chunk/embedding hoặc queue trước duyệt. Storage mới được xóa nếu commit thất bại. Giữ tệp cũ để Admin có thể đối chiếu; không công khai storage key qua DTO bản gửi.
- audit_logs giữ schema hiện có, thêm index `audit_recent(created_at:-1,_id:-1)`, `audit_action_recent(action:1,created_at:-1,_id:-1)`, `audit_actor_recent(actor_user_id:1,created_at:-1,_id:-1)` tại startup. API chỉ projection allowlist, không metadata. Không TTL hoặc migration dữ liệu.

## VieNeu warm runtime — ADR-055 (2026-12-05)

Không thêm field/collection/migration hoặc thay model identity của audio đã lưu. Việc giữ model giữa các section chỉ là runtime tối ưu; transcript, source_hash, content_revision, section index/offset, file format, lease/checkpoint và retained_versions giữ nguyên. Không lưu JSONL request hoặc nội dung/audio vào cache bền vững.

## Audio dài — ADR-054 (2026-12-05)

Không thêm field/collection/migration. `document_audio.lease_expires_at` được heartbeat cập nhật riêng bằng $max, guard id/status/expiry; sections và retained_versions không bị timer replace. Seed/pipeline revision chỉ thay provider model hash hiện có. Trước claim, tính BSON metadata dự kiến gồm transcript của phần sắp tạo và các bản giữ lại, giới hạn15MiB dự phòng dưới trần16MiB MongoDB; không lưu bản vượt giới hạn rồi mới báo lỗi. Tăng giới hạn tổng WAV qua cấu hình không tăng giới hạn record DB.

## Thông báo trạng thái — ADR-052 (2026-12-05)

`notification_reads`: `_id: ObjectId`, `user_id: ObjectId`, `notification_id: string`, `read_at: Date`; unique index `(user_id, notification_id)`. Upsert insert-only timestamp, idempotent khi gửi lại/đồng thời. `notification_id` có dạng `<document ObjectId>:<kind>:<file_revision>:<processing_attempt>`; attempt=0 trừ READY/FAILED. Đây là receipt, không lưu tiêu đề, đoạn trích, file hay bí mật. Nội dung thông báo đọc từ documents theo quyền và trạng thái hiện hành, mỗi tài liệu một mục; không lưu lịch sử sự kiện. Không cần backfill documents, bản có sẵn được projection ngay. TXT/MD chia lại chunk quá dài vẫn dùng document_chunks/canonical schema hiện có (ADR-053).

ADR-051 (2026-12-04): bulk creation ghi nhiều record vào users qua repository hiện có. Mỗi record auth_source=LOCAL, status=ACTIVE, token_version=0, password_hash=bcrypt, created_by=Admin; không lưu password thô, batch request, inputTSV hoặc collection mới. Unique username/email hiện có là hàng rào chống replay/concurrent. Kết quả từng dòng không lưu thành job, không transaction toàn batch. Không thay record CCCD.

ADR-050 (2026-12-04): generation mới chỉ dùng voice_id namespace vieneu__. Không đổi schema/collection, không rewrite voice_id/model/storage_key của Audio Version cũ; MP3/WAV cũ giữ nguyên và được nghe/tải theo quyền. Đổi catalogue provider có thể đổi hash model cho generation mới, không đổi file/version đã lưu.

ADR-049 (2026-12-03): FileType bổ sung TXT/MD cho documents và file_versions. Không thêm collection/field/migration. allow_original_view giữ boolean legacy nhưng luôn false trong DTO/write; không cấp quyền đọc original public. Canonical/chunk của TXT/MD dùng schema hiện có, source parser plain-text-v1.

F03 paginated reading (2026-11-26): không thêm field/collection/migration. PDF rendition của tab Nội dung lấy qua `/documents/{id}/preview?purpose=reading`, chỉ ở response và cache một tài liệu trong bộ nhớ API theo id/checksum/type. Số trang là page count của PDF dựng thực, không lưu vào canonical và không suy từ logical pages DOCX. Revision>0 giữ bản sửa tay; raw text/chunks/HTML nguồn/embedding không đổi.

F03 source Word reading (2026-11-26): endpoint `/documents/{id}/reading` là rendition HTML chỉ đọc, không thêm collection/field MongoDB hay migration. HTML/ảnh data URI tồn tại trong response và cache một tài liệu trong bộ nhớ API; không lưu vào `document_contents`, chunks, source formatting hoặc raw text. `{ format, html }` là DTO của endpoint mới; không phải dữ liệu client được phép gửi vào structured-document. Nội dung sửa tay revision>0 tiếp tục hiển thị từ canonical.

F03 reading layout (2026-11-26): không thêm collection/field hay sửa canonical. GET `/documents/{id}/text` có thể chiếu thêm giá trị style hiện có từ original DOCX chưa sửa tay; không thay raw text/documentId/element IDs/revision/content_hash. Chỉnh sửa revision>0 không bị ghi đè. `documentReadingFlow` chỉ tạo các thuộc tính `__readingStyle`/`__sourceElementIds` trong bộ nhớ UI, không nhận từ client ở API và không lưu vào document_contents. Dòng PDF được gộp hiển thị vẫn giữ tất cả ID/alias nguồn để search/focus. Tệp original/canonical/embedding/audio/relation không thay đổi khi xem.

Cập nhật F07 chọn lại nguồn: `conversation_context.summary_task?: { format: "prose" | "table"; document_ids: string[] }` giữ nhóm nguồn và định dạng đã xác thực. FAILED giữ tác vụ này cùng pending_action để gửi lại; không đưa answer thất bại vào planner. COMPLETED xóa pending_action nhưng giữ summary_task; CONVERSATION cảnh báo trùng giữ state này. Mỗi lần dùng vẫn kiểm tra owner/session/TTL/ACL/READY của toàn bộ binding; không migration, không nhận state từ client. `listed_document_ids` giữ nguyên thứ tự danh sách gần nhất qua các lần chọn vùng; không đánh lại số khi mất quyền.

ADR-039 mở rộng `conversation_context.pending_action.kind` thành `"document_summary" | "semantic_request"`. `semantic_request` giữ yêu cầu đang cần làm rõ qua `conversation_context.query` cùng format/filter; không lưu câu trả lời hoặc pipeline do model tạo. Kế hoạch được validate và dùng trong bộ nhớ cho lượt hiện tại, không thêm collection hoặc field plan công khai. `answer_document_ids` bao gồm cả nguồn lịch sử đã gửi vào planner có thể ảnh hưởng lượt hiện tại, kể cả không được trích dẫn; `conversation_context.document_ids` vẫn là nguồn đang chọn. History kiểm tra provenance cho cả CATALOG/CONVERSATION/NO_CONTEXT nếu có, không chỉ COMPLETED. Record cũ tiếp tục đọc được, cùng owner/session/TTL; không migration/reindex.

Tác vụ chờ làm rõ nguồn ngày 2026-11-24: `conversation_context.pending_action` tùy chọn có `{ kind: "document_summary", format: "prose" | "table", source_count?: number }`. Backend ghi trên lượt NO_CONTEXT yêu cầu xác định nguồn, cùng `query` và bộ lọc phạm vi; không ghi nội dung tài liệu hoặc nghĩa suy đoán của mã. Khi nhận tên/mã, chỉ nối với tác vụ ở lượt gần nhất cùng owner/session còn TTL, kiểm tra lại mã, ACL và READY rồi thực thi. Lượt hoàn tất hoặc chủ đề mới không mang pending_action. Trả lời làm rõ sai/thiếu mã tạo lượt NO_CONTEXT mới giữ tác vụ. Field nội bộ không nhận từ client và không có trong DTO; record cũ không có field tiếp tục đọc được, không migration/reindex.

Lịch sử theo cuộc trò chuyện 2026-11-24: mỗi lượt tiếp tục là một record chats. Danh sách phiên được tổng hợp theo `user_id` và `session_id` từ các lượt còn TTL, trả tiêu đề câu đầu, số lượt, thời gian đầu/cuối. Không thêm collection hay migration. Nội dung transcript tiếp tục được kiểm tra nguồn theo từng lượt trước khi trả về.

Cập nhật ngữ cảnh hội thoại 2026-11-24: chats có field tùy chọn `conversation_context` gồm `query` (câu độc lập đã xử lý), `filters` (các ID bộ lọc), `document_ids` (nguồn đang nhắc), `listed_document_ids` (thứ tự ID tài liệu thật đã hiển thị) và `shared_only` (giới hạn chia sẻ). ID trong object này lưu dạng chuỗi ObjectId hex. Không lưu bản sao nội dung tài liệu hoặc thống kê mới trong object. Field nội bộ không có trong ChatDto, dùng chung TTL của chat. Record cũ thiếu field vẫn tham chiếu nguồn cũ khi xác định được duy nhất tài liệu. `question` lưu nguyên câu hỏi sau trim, kể cả câu dài hơn 3.000 ký tự. Mỗi lần sử dụng phải kiểm tra lại quyền và trạng thái nguồn.

F07 hỏi đáp thông thường 2026-11-23: câu trả lời kiến thức phổ thông cũng dùng `CONVERSATION`, với cùng các quy tắc lưu trữ, lịch sử và chọn anchor như hội thoại xã giao. Giữ schema và record hiện có.

F07 timing/transport 2026-11-11: không thêm field/collection/index trong MongoDB. Duration theo bước chỉ là log vận hành allowlist, không ghi vào chats; SSE result tiếp tục dùng RagResponse/Chat hiện có. Nháp câu hỏi là trạng thái browser sessionStorage cùng tab/account/path với TTL 15 phút, không thuộc mô hình dữ liệu server và không chứa response/citation/context/JWT trong record nháp.

Cập nhật hội thoại xã giao 2026-11-08: chats.status bổ sung `CONVERSATION` cho phản hồi tĩnh chào/cảm ơn/tạm biệt/hỏi khả năng trợ lý. Các lượt này không có nguồn tài liệu: citations/retrieved_chunk_ids rỗng, không lưu answer_document_ids hoặc llm provider/model. Được lưu trong phiên/lịch sử/TTL hiện có; không cần quyền tài liệu để hiển thị lại lời chào cố định. Truy vấn lấy anchor tài liệu gần nhất trong owner/session bỏ qua CONVERSATION để lời cảm ơn không làm mất tham chiếu tài liệu. Không rewrite hoặc migrate record cũ.

Cập nhật Agent chỉ đọc 2026-11-08 / ADR-036: giữ collection chats, không lưu transcript/tool arguments. Lượt Agent COMPLETED lưu `answer_document_ids` gồm mọi tài liệu đã đưa vào kết quả công cụ (kể cả metadata/nguồn không trích dẫn và cả hai đầu quan hệ); `retrieved_chunk_ids` chỉ chứa ID chunk thật. Nguồn METADATA/RELATION lưu snapshot trong citation có loại nguồn và `chunk_id=null`; quyền của tất cả nguồn được kiểm tra lại khi đọc lịch sử. Nhánh metadata xác định CATALOG vẫn chỉ lưu thông báo chung theo quy tắc bên dưới. Không rewrite lịch sử cũ hoặc reindex tài liệu vì thêm Agent.

## 1. Quy ước chung

- Định danh dùng `ObjectId` và trả ra API dưới dạng string.
- Thời gian lưu UTC theo ISO 8601 ở API.
- Tên collection dùng snake_case; tên field dùng snake_case.
- Mọi collection nghiệp vụ có `created_at`; bản ghi cập nhật có `updated_at`.
- Không lưu tệp gốc trực tiếp trong Document; chỉ lưu `storage_key`. Với local đây là opaque UUID, với Google Drive đây là file ID do Drive trả về; trường này không bao giờ là local path hoặc public URL.
- Embedding nằm trong `document_chunks`, được lập chỉ mục bằng MongoDB Atlas Vector Search.
- Mọi truy vấn tài liệu mặc định loại `deleted_at != null`.

## 2. departments

```ts
{
  _id: ObjectId;
  name: string;
  code: string;                 // duy nhất, in hoa; ví dụ TCHC
  parent_id?: ObjectId;
  status: "ACTIVE" | "INACTIVE";
  created_at: Date;
  updated_at: Date;
}
```

Chỉ mục:

- Unique `{ code: 1 }`.
- `{ status: 1, name: 1 }`.

## 3. users

```ts
{
  _id: ObjectId;
  username: string;             // duy nhất, chuẩn hóa lowercase
  password_hash: string;
  display_name: string;
  email?: string;
  role: "ADMIN" | "USER";
  department_id?: ObjectId;     // bắt buộc đối với USER
  status: "ACTIVE" | "LOCKED";
  auth_source: "LOCAL" | "NKS"; // bản ghi cũ thiếu field được đọc như LOCAL
  avatar_url?: string;           // snapshot URL an toàn từ NKS, không phải source of truth local
  account_sync_status?: "SYNCED" | "FAILED";
  last_synced_at?: Date;         // chỉ cập nhật sau request upstream thật
  token_version: number;        // tăng khi khóa/mở khóa hoặc thu hồi phiên
  created_by?: ObjectId;
  last_login_at?: Date;
  created_at: Date;
  updated_at: Date;
}
```

Chỉ mục:

- Unique `{ username: 1 }`.
- Sparse unique `{ email: 1 }` nếu sử dụng email.
- `{ department_id: 1, status: 1 }`.
- `{ role: 1, status: 1, last_login_at: -1 }` phục vụ filter/sort User Management.

Không bao giờ trả `password_hash` hoặc thông tin bí mật qua API. Với `auth_source=NKS`, đăng nhập và khả năng sử dụng tài khoản được NKS quyết định; thao tác khóa/mở local bị từ chối để tránh hai trạng thái độc lập.

Hồ sơ mở rộng NKS, gồm số/ngày/nơi cấp và URL ảnh CCCD, không được lưu vào collection `users`. Collection chỉ cache tên/email/avatar an toàn và thời điểm/kết quả sync để hiển thị quản trị; NKS vẫn là source of truth. Backend giữ profile đầy đủ trong phiên NKS ở RAM và trả các trường CCCD qua `/auth/profile*` đã xác thực.

## 4. categories

```ts
{
  _id: ObjectId;
  name: string;
  code: string;
  description?: string;
  status: "ACTIVE" | "INACTIVE";
  created_at: Date;
  updated_at: Date;
}
```

Chỉ mục: unique `{ code: 1 }`.

## 5. documents

```ts
{
  _id: ObjectId;
  document_code?: string;       // tự sinh khi tải/gửi mới; mã legacy có thể thiếu, gửi lại/thay phiên bản giữ nguyên
  validity?: { from: string | null; until: string | null } | null; // YYYY-MM-DD, gồm cả hai ngày theo giờ Việt Nam. Thiếu hoặc null khi chưa đặt.
  title: string;
  description?: string;
  original_file_name: string;
  storage_key: string;            // opaque local key hoặc Google Drive file ID theo STORAGE_DRIVER
  file_type: "PDF" | "DOCX" | "DOC" | "XLS" | "XLSX" | "TXT" | "MD";
  mime_type: string;
  file_size: number;
  checksum_sha256: string;
  category_id: ObjectId;
  department_id: ObjectId;
  access_level: "PUBLIC" | "DEPARTMENT" | "RESTRICTED";
  allowed_department_ids: ObjectId[];
  allowed_user_ids: ObjectId[];
  version?: string;              // tạo mới luôn v1; revision0 cũ thiếu nhãn có fallback v1 ở DTO, không backfill
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED" | "PENDING_REVIEW" | "REJECTED" | "WITHDRAWN";
  submitted_at?: Date;            // marker luồng bản gửi, thiếu = tài liệu upload trực tiếp/cũ
  reviewed_at?: Date;
  reviewed_by?: string;           // ID tài khoản quyết định, như file_uploaded_by
  review_decision?: "APPROVED" | "REJECTED" | "WITHDRAWN";
  review_reason?: string;         // tối đa 2000 ký tự; bắt buộc khi REJECTED
  processing_attempts: number;
  processing_progress?: {          // DTO chỉ Admin; estimated stage progress
    stage: "READING" | "EXTRACTING" | "NORMALIZING" | "CHUNKING" | "EMBEDDING" | "SUMMARIZING" | "COMPLETED";
    percent: number;               // integer 0..100; 100 chỉ cùng commit READY
    completed_units?: number;      // extraction pages / persisted embedding chunks
    total_units?: number;
    updated_at: string;            // ISO 8601, mốc tiến độ gần nhất
  };
  processing_recoveries?: number;   // thiếu = 0; chỉ tăng khi recover lease hết hạn
  processing_resume?: boolean;      // internal, không trả DTO
  processing_checkpoint_attempt?: number; // canonical checkpoint đã lưu, internal
  processing_lease_id?: string;
  processing_lease_expires_at?: Date;
  processing_started_at?: Date;
  processing_completed_at?: Date;
  processing_error?: {
    code: string;               // mã an toàn, không chứa stack/secret
    message: string;
  };
  processing_source?: "ORIGINAL" | "CONTENT";
  content_revision?: number;
  indexed_content_revision?: number;
  ai_summary?: string;            // dữ liệu dẫn xuất, không phải canonical content
  ai_summary_status?: "PENDING" | "READY" | "FAILED" | "DISABLED"; // thiếu được đọc như PENDING
  ai_summary_model?: string;
  ai_summary_content_revision?: number;
  ai_summary_updated_at?: Date;
  ai_summary_lease_id?: string;    // chỉ nội bộ worker; không trả qua DTO
  ai_summary_lease_expires_at?: Date;
  ai_summary_attempts?: number;   // reset khi bắt đầu processing; giới hạn phục hồi riêng cho summary
  ai_summary_error?: {             // lỗi an toàn, chỉ Admin nhận qua API
    code: string;
    message: string;
  };
  embedding_model?: string;
  processing_fingerprint?: string; // SHA-256 của content hash + version/revision + model + cấu hình chunk
  chunk_count: number;
  created_by: ObjectId;
  created_at: Date;
  updated_at: Date;
  deleted_at?: Date;
  deleted_by?: ObjectId;
  cleanup_pending?: boolean;
  cleanup_error?: {
    code: string;
    message: string;
  };
}
```

Validation:

- `PUBLIC`: hai danh sách allowed để trống.
- `DEPARTMENT`: `department_id` bắt buộc; allowed để trống.
- `RESTRICTED`: phải có ít nhất một `allowed_department_ids` hoặc `allowed_user_ids`, trừ khi chỉ Admin được xem được xác nhận rõ.
- `checksum_sha256` dùng phát hiện bản tải lên trùng; chính sách conflict được xử lý ở F03.

Chỉ mục:

- Unique partial `{ document_code: 1 }` khi mã tồn tại và document chưa bị xóa.
- Unique partial `{ checksum_sha256: 1 }` với `deleted_at` không tồn tại.
- `{ status: 1, access_level: 1, department_id: 1 }`.
- `{ category_id: 1, created_at: -1 }`.
- Text index cho `document_code`, `title`, `description` nếu phù hợp cách triển khai keyword search.

ADR-047: documents có marker submitted_at được liệt kê qua endpoint bản gửi riêng. Index `document_submissions_owner` trên created_by/submitted_at DESC/_id, `document_submissions_queue` trên submitted_at DESC/_id, partial submitted_at exists. Unique checksum/code vẫn áp dụng với mọi bản chưa xóa. PENDING_REVIEW → PENDING (APPROVED), REJECTED hoặc WITHDRAWN; CAS theo updated_at/status/created_by/deleted_at. PENDING sau duyệt dùng worker hiện có. Các field review optional, không cần backfill tài liệu cũ. Tệp rejected/withdrawn còn private cho tới Admin xóa.

## 5.1. recently_opened_documents

```ts
{
  _id: ObjectId;
  user_id: ObjectId;
  document_id: ObjectId;
  opened_at: Date;
  created_at: Date;
}
```

Mỗi cặp `user_id`/`document_id` chỉ có một bản ghi; mở lại chỉ cập nhật `opened_at`. Collection không phải snapshot quyền: khi đọc lịch sử, backend luôn join với `documents`, áp ACL/trạng thái hiện tại và loại tài liệu đã soft-delete trước khi trả metadata. Cleanup tài liệu xóa cả các bản ghi mở liên quan.

Dashboard Admin tổng hợp trực tiếp collection này theo `opened_at` trong 7, 30 hoặc 365 ngày gần nhất tùy query `days` (mặc định 30; 1 năm = 365 ngày, không đổi schema): chỉ tính tài liệu hiện READY/chưa xóa, khử trùng `user_id` cho từng tài liệu và cho tổng người đọc. Top 10 theo số người xem giảm dần, lần mở gần nhất giảm dần, document ID tăng dần. DTO không trả danh tính người đọc. Mở lại không tăng số người xem; không có dữ liệu lượt mở lặp lại hoặc lượt xem ẩn danh. Không lưu thêm collection analytics.

Chỉ mục:

- Unique `{ user_id: 1, document_id: 1 }`.
- `{ user_id: 1, opened_at: -1 }`.

## 5.2. document_bookmarks

```ts
{
  _id: ObjectId;
  user_id: ObjectId;
  document_id: ObjectId;
  bookmarked_at: Date;
}
```

Bookmark thuộc riêng từng tài khoản. Việc thêm/xóa là idempotent; khi liệt kê, backend join với `documents`, áp ACL/trạng thái hiện tại và không trả tài liệu đã xóa hoặc ngoài quyền. Cleanup tài liệu xóa các bookmark liên quan.

Chỉ mục:

- Unique `{ user_id: 1, document_id: 1 }`.
- `{ user_id: 1, bookmarked_at: -1 }`.

## 5.3. document_public_shares

```ts
{
  _id: ObjectId;
  document_id: ObjectId;
  token_hash: string;
  short_code?: string;         // random URL-safe 144-bit; hiển thị lại link ổn định
  active: boolean;
  allow_download: boolean;
  allow_original_view?: boolean; // legacy field: ignored, responses/writes always false (ADR-049)
  allow_audio?: boolean;         // ADMIN thay đổi; Audio Version READY đúng nguồn/revision; thiếu trường: false
  allow_audio_download?: boolean; // chỉ hợp lệ khi allow_audio=true
  expires_at?: Date;
  created_by: ObjectId;
  created_at: Date;
  revoked_by?: ObjectId;
  revoked_at?: Date;
}
```

Link mới dùng short code ngẫu nhiên 144-bit, không tuần tự và không chứa ID nội bộ. Short code được lưu để tài khoản có quyền xem mở lại modal và copy cùng URL; hash vẫn được lưu để lookup tương thích token cũ. User có thể tạo share cho document `READY` trong ACL nhưng chỉ cấu hình/thu hồi share do mình tạo; Admin quản lý mọi share. Mỗi document chỉ có tối đa một share chưa thu hồi. Backend kiểm tra document `READY`, chưa xóa, chưa revoke, chưa hết hạn và download grant ở từng request. Relation public chỉ trả metadata của target có public share hợp lệ; target private được làm mờ hoàn toàn.

Cleanup tài liệu xóa các share liên quan; trong khoảng soft-delete tới cleanup, public service vẫn từ chối vì document đã bị đánh dấu xóa.

Chỉ mục:

- Unique `{ token_hash: 1 }`.
- Unique sparse `{ short_code: 1 }`.
- Unique một phần `{ document_id: 1 }` khi `active: true` (MongoDB không hỗ trợ `$exists: false` trong partial index). Thu hồi đặt `active: false` cùng `revoked_at`.
- `{ created_by: 1, created_at: -1 }` để lấy liên kết theo người tạo theo thứ tự mới nhất.

## 6. document_chunks

```ts
{
  _id: ObjectId;
  document_id: ObjectId;
  chunk_index: number;
  page_from?: number;
  page_to?: number;
  source_location?: string;     // ví dụ heading/section khi không có trang
  heading_path?: string[];
  section_number?: string;
  section_title?: string;
  element_ids: string[];        // ID phần tử trong document_contents tạo ra chunk
  table_id?: string;            // logical table chứa row
  source_row_ids?: string[];    // stable row ID trong document_contents
  content_type: "heading" | "paragraph" | "table" | "table_row" | "list" | "image" | "mixed";
  source_type?: "document" | "spreadsheet";
  sheet_name?: string;
  range?: string;
  row_from?: number;
  row_to?: number;
  column_from?: number;
  column_to?: number;
  content: string;
  content_hash: string;
  word_count: number;           // số từ thực tế dùng để giới hạn chunk
  token_count: number;          // tên cũ giữ tương thích trong giai đoạn migration
  document_version?: string;       // version metadata tại thời điểm chunk được lập chỉ mục
  content_revision: number;
  embedding: number[];
  embedding_model: string;
  processing_attempt: number;       // attempt đã tạo chunk; dùng loại kết quả worker cũ
  embedding_fingerprint?: string;   // SHA-256 model/dimensions/enabled/document prefix; checkpoint chỉ reuse khi khớp
  created_at: Date;
}
```

Chỉ mục:

- Unique `{ document_id: 1, chunk_index: 1 }`.
- `{ document_id: 1 }` để xóa/reprocess.
- Text index trên `content` cho keyword retrieval; cấu hình ngôn ngữ phải được kiểm thử với tiếng Việt và có thể dùng `default_language: none` nếu stemmer mặc định làm sai mã/từ.
- Atlas Vector Search index trên `embedding`; filter fields phải cho phép lọc `document_id` hoặc metadata quyền được chọn trong thiết kế F06.

`document_chunks` là dữ liệu dẫn xuất để tìm kiếm và có thể xóa/tạo lại từ `document_contents`. Không sửa chunk trực tiếp. Không coi metadata quyền trong chunk là nguồn sự thật độc lập. Quyền hiện hành được xác định từ Document; nếu denormalize để tối ưu, F02/F06 phải có cơ chế đồng bộ và test chống quyền cũ.

Sau ADR-035 (2026-11-08), chunk mới có `embedding_model=OLLAMA_EMBEDDING_MODEL` và `embedding` đúng `EMBEDDING_DIMENSIONS`. Chunk Gemini cũ phải được reindex từ `document_contents`; cùng số chiều không làm hai vector model tương thích. Lịch sử `llm_provider=gemini` giữ nguyên; lượt mới dùng `ollama`. Không đổi schema hoặc sửa lại lịch sử.

Khi dựng DTO search/citation, `page_number` trong OpenAPI lấy từ `page_from`; `source_location` dùng cho DOCX hoặc vị trí không có số trang. Không được tự tạo số trang nếu parser không cung cấp.

## 7. document_extractions

```ts
{
  _id: ObjectId;
  document_id: ObjectId;
  processing_attempt: number;
  raw_text: string;                 // bản parser gốc để đối chiếu, không đưa vào log/API
  raw_structured_document?: {       // physical elements/bbox/font trước StructureNormalizer
    documentId: string;
    type: "structured_document";
    parserVersion: string;
    pages: StructuredPage[];
  };
  raw_checksum_sha256: string;
  created_at: Date;
}
```

Chỉ mục: unique `{ document_id: 1, processing_attempt: 1 }`. Worker phải còn đúng lease và attempt trước/sau khi ghi; bản raw không thay thế tệp gốc trong private storage. `raw_structured_document` là dữ liệu audit/debug của extractor, không dùng cho display/search. PDF canonical trong `document_contents` được dựng bằng `StructureNormalizer` từ physical elements; DOC/DOCX/XLS/XLSX đã phát logical block theo cấu trúc nguồn nên không chạy rule nối dòng PDF.

## 8. document_contents

```ts
{
  _id: ObjectId;
  document_id: ObjectId;
  structured_document: {
    documentId: string;
    type: "structured_document";
    parserVersion: string;
    revision?: number;              // bản cũ không có revision được xem là 0
    pages: Array<{
      pageNumber: number;
      width: number;
      height: number;
      elements: Array<{
        id: string;
        type: "heading" | "paragraph" | "table" | "list" | "image";
        order: number;
        text?: string;
        media_ref?: string;       // opaque ref tới ảnh trong tệp gốc; không phải storage path hay URL public
        media_type?: "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/bmp" | "image/tiff";
        ocr_applied?: boolean;     // text của image element là transcription OCR khi true
        runs?: Array<{             // inline emphasis; nối text của mọi run phải bằng text của element
          text: string;
          bold?: boolean;
          italic?: boolean;
          underline?: boolean;
        }>;
        rows?: string[][];       // raw/debug compatibility, không dùng trực tiếp cho semantic table
        headers?: Array<{
          column: number;
          text: string;
        }>;
        normalized_rows?: Array<{
          id: string;
          type: "group_header" | "data";
          page: number;
          source_element_id: string;
          source_row_index: number;
          cells: Array<{
            column: number;
            text: string;
            rowspan: number;
            colspan: number;
          }>;
          raw_cells: string[];
          normalization_status: "normalized" | "needs_review";
          context?: { label: string; text: string; name?: string; code?: string };
        }>;
        source_element_ids?: string[];
        page_from?: number;
        page_to?: number;
        normalization_status?: "normalized" | "needs_review";
        bbox?: [number, number, number, number];
        source_bboxes?: [number, number, number, number][]; // bbox từng physical line sau khi ghép logical block
        line_id?: string;             // ID physical line khi element chưa ghép
        source_line_ids?: string[];   // physical lines tạo thành canonical element
        region_id?: string;           // vùng layout/reading flow trên trang
        column_index?: number;        // 0 = spanning, 1..n = cột trái sang phải
        style?: {
          bold?: boolean;
          italic?: boolean;
          underline?: boolean;
          alignment?: "left" | "center" | "right" | "justify";
          fontSize?: number;
          lineSpacing?: number;     // hệ số line-height, ví dụ 1.5
          spaceBefore?: number;     // point
          spaceAfter?: number;      // point
          indentLeft?: number;      // point
          indentRight?: number;     // point
          firstLineIndent?: number; // point; âm là hanging indent
        };
      }>;
    }>;
  };
  content_hash: string;
  content_revision: number;
  source_checksum_sha256: string;
  processing_attempt?: number;     // fence checkpoint canonical; worker cũ không ghi đè attempt mới
  created_at: Date;
  updated_at: Date;
}
```

Unique index `{ document_id: 1 }`. Đây là source of truth cho nội dung có cấu trúc dùng để lập chỉ mục. Admin update dùng compare-and-set theo `structured_document.revision`; không ghi đè `document_extractions.raw_text` hoặc tệp gốc. Sau khi sửa, document chuyển `PENDING` với `processing_source=CONTENT`; worker tái tạo chunk/embedding từ `document_contents` rồi chỉ chuyển `READY` khi `indexed_content_revision=content_revision`.

Theo ADR-037, worker lưu canonical checkpoint trước khi embedding, đánh dấu attempt trên document và contents. Chunk checkpoint cùng collection `document_chunks`, mang model/hash/attempt và chỉ truy vấn nội bộ worker; trạng thái PROCESSING/PENDING/FAILED không tham gia Search/RAG. Hoàn tất kiểm tra đúng số chunk thuộc attempt hiện tại trước commit READY. Missing field trên record cũ không yêu cầu migration; marker không được đưa ra DTO. Chỉ field tiến độ allowlist được trả cho Admin sau ACL.

Với PDF, reading order phải được dựng từ physical line, region/column và alignment trước canonicalization; cấm sort toàn bộ element theo `y/x` rồi nối text. `bbox` canonical là union phục vụ hiển thị, còn `source_bboxes` và `source_line_ids` giữ hình học từng dòng để audit/định vị. Với bảng, `rows` giữ ma trận raw để đối chiếu; `headers` và `normalized_rows` mới là canonical semantic/display source và viewer không được ưu tiên `rows` khi canonical rows tồn tại. Cell rỗng thật vẫn tồn tại với span `1x1`; vị trí bị merged cell phủ không sinh cell giả. Bảng continuation trên trang kế tiếp được gộp khi header/schema trùng, nhưng mỗi row vẫn giữ page, source element và source row index. Rule repair không đủ chắc chắn phải giữ raw cells và đặt `needs_review`.

## 9. document_relations

```ts
{
  _id: ObjectId;
  source_document_id: ObjectId;
  target_document_id?: ObjectId;
  target_url?: string;
  relation_type: "REFERENCES" | "ATTACHMENT" | "REPLACES" | "RELATED";
  note?: string;
  target_element_id?: string;
  created_by: ObjectId;
  created_at: Date;
}
```

Quy tắc:

- Có đúng một trong `target_document_id` hoặc `target_url`.
- Source khác target; source và target nội bộ tồn tại, chưa bị xóa và `READY` khi tạo.
- `target_url` tối đa 2.000 ký tự, chỉ dùng HTTP(S); hệ thống không tự tải nội dung URL.
- Unique trên source/target/type; với URL ngoài, unique trên source/target_url/type.
- Với `RELATED`, service chuẩn hóa cặp ID theo thứ tự cố định trước khi lưu để chống trùng ngược chiều; API hiển thị cả hai chiều.
- Với `REPLACES`, `source` là tài liệu mới và `target` là tài liệu bị thay thế.
- Xóa document phải xử lý relation có source hoặc target nội bộ tương ứng; không xóa tài nguyên URL ngoài.

## 9. chats

Đính chính số loại: danh mục hệ thống đọc trực tiếp collection categories, không suy từ số documents/chunks hay loại có tài liệu. Status CATALOG giữ nguyên; response không có total_documents khi đếm/liệt kê loại. Không đổi schema lưu trữ.

Nhánh hỏi đáp metadata dùng status `CATALOG` hiện có, không thêm collection. Tên loại/phòng ban/người đăng được đọc từ quan hệ `documents.category_id`, `documents.department_id`, `documents.created_by` tại thời điểm hỏi và sau kiểm tra quyền. Chỉ lưu answer thông báo chung, citations/chunk IDs rỗng, không giữ snapshot metadata hoặc tổng số trong lịch sử. Lượt hỏi metadata cụ thể có thể lưu `answer_document_ids` để tham chiếu tiếp, nhưng không lưu tên/metadata snapshot.

Mỗi bản ghi tương ứng một lượt hỏi đáp; `session_id` dùng nhóm lịch sử, không bắt buộc LLM sử dụng toàn bộ hội thoại làm ngữ cảnh.

```ts
{
  _id: ObjectId;
  session_id: string;
  user_id: ObjectId;
  question: string;
  answer?: string;
  status: "COMPLETED" | "CATALOG" | "CONVERSATION" | "NO_CONTEXT" | "FAILED";
  retrieved_chunk_ids: ObjectId[];
  answer_document_ids?: ObjectId[]; // toàn bộ nguồn vào câu trả lời RAG, kể cả nguồn không được trích dẫn; metadata cụ thể lưu tài liệu được trả
  conversation_context?: {
    query: string;
    filters?: { department_id?: string; category_id?: string; document_ids?: string[] };
    document_ids?: string[];
    listed_document_ids?: string[];
    summary_task?: { format: "prose" | "table"; document_ids: string[] };
    shared_only?: boolean;
    pending_action?: { kind: "document_summary" | "semantic_request"; format: "prose" | "table"; source_count?: number };
  };
  citations: Array<{
    document_id: ObjectId;
    document_code?: string;
    document_title: string;
    version?: string;
    page_number?: number;
    source_location?: string;
    chunk_id: ObjectId | null; // null khi nguồn là metadata/quan hệ cấp tài liệu
    source_kind?: "CHUNK" | "METADATA" | "RELATION"; // thiếu trên record cũ = CHUNK
    relation_id?: ObjectId;
    related_document_id?: ObjectId; // lịch sử phải lọc quyền cả tài liệu này
    excerpt: string;
  }>;
  retrieval_config: {
    keyword_candidate_k: number;
    vector_candidate_k: number;
    rrf_k: number;
    top_k: number;
    min_vector_score: number;
    search_mode: "KEYWORD" | "SEMANTIC" | "HYBRID";
  };
  llm_provider?: "ollama" | "gemini" | "openai";
  llm_model?: string;
  latency_ms: number;
  error_code?: string;
  created_at: Date;
  expires_at: Date;                // created_at + CHAT_RETENTION_DAYS
}
```

Chỉ mục: `{ user_id: 1, created_at: -1, _id: -1 }`, `{ session_id: 1, created_at: -1, _id: -1 }`, `{ created_at: -1, _id: -1 }` cho Admin và TTL `{ expires_at: 1 }` với `expireAfterSeconds: 0`. Cặp `created_at + _id` là tie-break ổn định cho phân trang.

## 10. feedback

```ts
{
  _id: ObjectId;
  chat_id: ObjectId;
  user_id: ObjectId;
  rating: "HELPFUL" | "NOT_HELPFUL";
  reason?: "WRONG_SOURCE" | "MISSING_INFORMATION" | "IRRELEVANT" | "OTHER";
  comment?: string;
  created_at: Date;
  updated_at: Date;
  expires_at: Date;                // cùng hạn với chat tương ứng
}
```

Chỉ mục: unique `{ chat_id: 1, user_id: 1 }` để một người chỉ có một đánh giá hiện hành cho một lượt trả lời; TTL `{ expires_at: 1 }` với `expireAfterSeconds: 0` để feedback không sống lâu hơn chat.

Retention lịch sử cấu hình bằng `CHAT_RETENTION_DAYS`, mặc định 90 ngày. Startup backfill `expires_at` cho chat cũ trước khi tạo TTL index. MongoDB TTL dọn bất đồng bộ nên thời điểm xóa vật lý có thể trễ ngắn so với hạn; Demo 1 không cung cấp API xóa lịch sử thủ công.

## 11. audit_logs

```ts
{
  _id: ObjectId;
  actor_user_id?: ObjectId;
  action: string;
  resource_type: string;
  resource_id?: ObjectId;
  request_id: string;
  outcome: "SUCCESS" | "FAILURE";
  metadata?: Record<string, string | number | boolean>;
  created_at: Date;
}
```

Không đưa password, JWT, secret, toàn bộ nội dung tài liệu, embedding hoặc prompt đầy đủ vào `metadata`.

## 12. Quy tắc xóa và xử lý lại

- Xóa document: ghi `deleted_at`, `deleted_by`, `cleanup_pending=true` trước để ẩn tài liệu ngay, sau đó enqueue cleanup tệp/chunk/relation. Thành công đặt `cleanup_pending=false`; thất bại giữ cờ và mã lỗi an toàn để tiến trình khởi động/maintenance retry. HTTP 204 chỉ xác nhận logical delete, không tuyên bố tệp vật lý đã bị hủy ngay.
- Retry chỉ từ `FAILED`: chuyển lại `PENDING`, reset recovery count, enqueue một job; worker claim bằng lease, tăng `processing_attempts`, dùng lại checkpoint canonical/vector hợp lệ của đợt gián đoạn nếu có. Request retry đồng thời phải tạo tối đa một attempt mới. `PROCESSING` hết lease được worker sweep định kỳ requeue có giới hạn theo ADR-037; không phụ thuộc phiên người dùng.
- Demo 1 không re-index document `READY`. Đổi model hoặc cấu hình chunking trên dữ liệu đã READY cần migration/feature riêng.
- Chỉ chuyển `READY` sau khi số chunk và embedding hợp lệ đã được lưu đầy đủ.

## 13. document_audio (F03.3)

Tiến độ tạo âm thanh: record hiện hành có `total_sections?: number` nguyên dương, được lưu khi claim generation từ số phần canonical đã chia; số phần đã hoàn thành là `sections.length` đã persist. Không lưu trong retained_versions và xóa khỏi record khi bắt đầu cleanup/xóa Audio. Record cũ không cần migration. DTO Admin có `generation_progress?: { completed_sections, total_sections }` chỉ khi PENDING/PROCESSING còn lease và biết tổng số phần; USER/public không nhận field này. Không trả transcript/đường dẫn của phần đang xử lý. Tiến độ phần không phải thời gian ước tính; cần kiểm tra nguồn/quyền lần cuối trước READY.

Từ 2026-11-06, Audio Version có `is_partial?: boolean` (kể cả trong `retained_versions`); thiếu trường tương đương false. Khi tạo giọng bị lỗi sau ít nhất một section đã lưu, worker kiểm tra lại ACL, READY, revision/source hash và CAS/lease rồi lưu READY với `is_partial: true`, `error` an toàn và chỉ các section/timing đã lưu thành công. Không có section hoặc nguồn/quyền/lease không hợp lệ thì không công bố bản dở. Tạo lại giữ bản dở trong lịch sử như các bản READY khác; yêu cầu tạo không tái sử dụng bản dở như một bản đầy đủ. Không tự gọi lại provider hoặc tiếp tục generation; Play phát phần đã lưu.

Một record hiện hành cho mỗi document, unique index `{ document_id: 1 }`. `_id`, `document_id`, `created_by` dùng ObjectId; `id` là UUID generation mới mỗi lần tạo lại/xóa. Không TTL-delete record vì cần giữ tham chiếu file để cleanup.

```ts
{
  _id: ObjectId;
  document_id: ObjectId;
  id: string;
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  content_revision: number;
  source_hash: string; // hash title + revision + canonical entries; chống re-extract dùng lại revision
  voice_id: string;
  voice_name: string;
  model: string;
  duration_seconds: number; // tổng timing alignment provider
  sections: Array<{
    index: number;
    element_id: string | null;
    text: string;
    start_seconds: number;
    duration_seconds: number;
    content_type: "audio/mpeg" | "audio/wav";
    storage_key: string;
  }>;
  cleanup_keys: string[];
  created_by: ObjectId;
  created_at: Date;
  updated_at: Date;
  lease_expires_at: Date;
  error: string | null; // thông báo an toàn, không phải raw exception
}
```

Sections là playlist file nhỏ, không ghép MP3/WAV bằng cách nối byte. `element_id` chỉ phục vụ timing/transcript của tài liệu hiện tại, không tạo quan hệ chính thức tới đoạn của tài liệu đích. API không trả storage keys/source hash/model/lease; public không trả document ID hoặc created_by. Public chỉ nhận Audio READY khớp revision và source hash hiện tại.

Claim đầu tiên dùng unique document index. Tạo lại/xóa dùng compare-and-swap generation cũ và kiểm tra lease. Worker chỉ lưu khi generation/status/lease trong DB còn hiệu lực. File đã lưu dở và cleanup_keys còn lại được dọn khi retry/regenerate/delete; lỗi storage giữ record FAILED để thử lại. Play không gọi provider. Xóa document dọn Audio trước và giữ generation lock đến khi document mutation kết thúc, kể cả chưa có Audio; nếu Audio đang chạy hoặc cleanup lỗi thì từ chối xóa document để Admin thử lại sau.

Audio Version: voice_id cho generation mới có namespace piper__<voice> hoặc elevenlabs__<voice>; voice_name hiển thị engine và giọng. Trường/schema không đổi; bản cũ tiếp tục phát file đã lưu.

## Audio Version history — ADR-030
Mỗi document_audio vẫn có document_id unique, generation/CAS/lease hiện hành; thêm retained_versions optional (mảng snapshot READY gồm id, document_id, status, content_revision, source_hash, voice_id/name, model, sections/storage_key, duration, created_by/at, updated_at, error). Không lồng snapshot đệ quy. Nested created_by là string ID, top-level created_by là BSON ObjectId như trước. deleting_version_id optional đánh dấu bản đang xóa để không playback phần bị dọn. Bản ghi cũ thiếu các trường này được coi lịch sử rỗng, không cần migration. Xóa riêng giữ nguyên ID/timestamp/file các bản khác. Partial files của generation FAILED được cleanup khi retry; file READY cũ không đưa vào cleanup khi tạo lại.
### OpenAI planner — 2026-11-30

Không thêm collection hoặc field nghiệp vụ. `llm_provider/llm_model` của chat vẫn là Ollama sinh câu trả lời; không gán OpenAI vào hai field này. Key ở môi trường backend, không lưu database. Danh tính/thời gian/token của planner chỉ là telemetry `rag_timing`.
### OpenAI generation — ADR-043, 2026-11-30

Mở rộng giá trị `chat_messages.llm_provider` thêm `openai` cho lượt RAG do OpenAI sinh. `llm_model` lưu `OPENAI_CHAT_MODEL`, không gán model planner. Lịch sử Ollama/Gemini cũ giữ nguyên, không migration. `ai_summary.model` dùng model sinh tóm tắt đã cấu hình. Không thay embedding_model/vector/dimensions của chunk; vẫn dùng index Ollama hiện có. ADR-043 thay giới hạn “llm_provider luôn Ollama” ở phần planner-only ADR-042 khi bật remote generation. Key không lưu database.
### Phiên bản tệp gốc — ADR-044, 2026-12-02

Trong `documents` thêm các field tùy chọn, không cần migration:

```typescript
file_revision?: number; // mặc định0 với dữ liệu cũ; tăng nguyên tử mỗi lần thay tệp
file_updated_at?: Date; // thời điểm thay tệp, không thay bởi sửa metadata hoặc background summary
file_uploaded_by?: string;
file_versions?: Array<{
  archived_access?: { department_id: string; access_level: AccessLevel; allowed_department_ids: string[]; allowed_user_ids: string[] };
  revision: number; version?: string; original_file_name: string;
  storage_key: string; file_type: FileType; mime_type: string;
  file_size: number; checksum_sha256: string;
  uploaded_at: Date; uploaded_by: string; replaced_at?: Date;
}>;
```

Các ObjectId hiện có giữ nguyên; actor trong metadata snapshot file dùng string ID. Mỗi CAS thay current và push snapshot cũ; không lưu raw canonical/chunk/audio vào array này. Active checksum/code unique index giữ nguyên. content_revision reset0 vì nguồn mới chưa chỉnh tay; processing_attempts không reset. Tài liệu PENDING/PROCESSING/FAILED không tham gia RAG. Chunk/canonical được worker tạo lại và loại bỏ chunk attempt cũ trước READY.

Trong `chats` thêm `source_read_at?: Date` nội bộ do server đặt lúc bắt đầu request, không đưa vào DTO/nhận từ client. Dùng cùng documents.file_updated_at để ngăn ngữ cảnh bản cũ sau thay file; dữ liệu cũ dùng created_at. Catalog SearchDocument nội bộ mang file_revision/file_updated_at/chunk_count, không mở thêm field bảo mật trong response. Lịch sử trả DTO file version không có storage_key, checksum hoặc actor nội bộ.

## Hiệu lực và tùy chọn hội thoại

Ngày bắt đầu hiệu lực của tài liệu mới được tính theo Asia/Ho_Chi_Minh từ created_at khi tải trực tiếp hoặc reviewed_at khi duyệt. Chưa duyệt thì chưa có hiệu lực. Chỉ cho sửa ngày kết thúc.
Các lượt trong cùng hội thoại của một chủ sở hữu có thể có session_title (chuỗi), pinned và hidden (boolean, mặc định false). Ẩn không thay đổi thời hạn lưu. Khôi phục chỉ áp dụng với lượt đã ẩn còn hạn.

## Xóa vĩnh viễn từ thùng rác

Trong documents, purge_started đánh dấu việc xóa đã bắt đầu và chặn khôi phục. GET /admin/trash trả trường boolean này cho từng hàng. purge_until là thời hạn giữ quyền dọn tệp (Date, 5 phút). Khi lỗi giữ bản ghi để Admin thử lại. Chỉ xóa bản ghi cuối cùng sau khi dọn tệp, phiên bản, âm thanh và dữ liệu phụ thuộc. Giữ lịch sử kiểm toán và hội thoại theo chính sách riêng.

### UI/UX lần 14

- Lúc archive tệp READY, lưu `archived_access` trong cùng cập nhật revision. ACL snapshot sử dụng ID chuỗi. Tệp bị từ chối khi thay ở bước gửi lại và bản lưu legacy thiếu snapshot chỉ Admin được đọc. API so sánh kiểm quyền hiện tại và quyền riêng cho từng revision.
- Mã mới do server tạo theo mã phòng ban, thời gian `Asia/Ho_Chi_Minh` và hậu tố ba chữ số. Dùng unique partial index hiện có để phân xử xung đột mã và cấp hậu tố khác. Gửi lại/thay phiên bản giữ mã.
- Metadata tác giả được đọc từ tệp hiện tại khi cần; người tải lấy từ `file_uploaded_by` hoặc `created_by` ở bản đầu. Không thêm trường tác giả hoặc suy luận khi tệp thiếu dữ liệu.
- Bộ lọc Hồ sơ join `document_bookmarks` hoặc `document_follows` theo người dùng sau ACL/READY và tính tổng trước khi trả trang.
- Bản thu âm mới lưu `file_revision` của tệp nguồn, kể cả khi đưa vào lịch sử âm thanh. Với bản cũ thiếu trường này, User chỉ đọc được khi tài liệu chưa thay tệp hoặc bản thu khớp dấu vân tay nội dung hiện hành.
