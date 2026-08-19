# Mô hình dữ liệu MongoDB

## 1. Quy ước chung

- Định danh dùng `ObjectId` và trả ra API dưới dạng string.
- Thời gian lưu UTC theo ISO 8601 ở API.
- Tên collection dùng snake_case; tên field dùng snake_case.
- Mọi collection nghiệp vụ có `created_at`; bản ghi cập nhật có `updated_at`.
- Không lưu tệp gốc trực tiếp trong Document; chỉ lưu `storage_key`.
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

Không bao giờ trả `password_hash` hoặc thông tin bí mật qua API.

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
  document_code?: string;       // mã nghiệp vụ như QT.TCHC.01
  title: string;
  description?: string;
  original_file_name: string;
  storage_key: string;
  file_type: "PDF" | "DOCX";
  mime_type: string;
  file_size: number;
  checksum_sha256: string;
  category_id: ObjectId;
  department_id: ObjectId;
  access_level: "PUBLIC" | "DEPARTMENT" | "RESTRICTED";
  allowed_department_ids: ObjectId[];
  allowed_user_ids: ObjectId[];
  version?: string;
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  processing_attempts: number;
  processing_lease_id?: string;
  processing_lease_expires_at?: Date;
  processing_started_at?: Date;
  processing_completed_at?: Date;
  processing_error?: {
    code: string;               // mã an toàn, không chứa stack/secret
    message: string;
  };
  embedding_model?: string;
  processing_fingerprint?: string; // SHA-256 của checksum + model + cấu hình chunk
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
  content: string;
  content_hash: string;
  token_count?: number;
  embedding: number[];
  embedding_model: string;
  processing_attempt: number;       // attempt đã tạo chunk; dùng loại kết quả worker cũ
  created_at: Date;
}
```

Chỉ mục:

- Unique `{ document_id: 1, chunk_index: 1 }`.
- `{ document_id: 1 }` để xóa/reprocess.
- Text index trên `content` cho keyword retrieval; cấu hình ngôn ngữ phải được kiểm thử với tiếng Việt và có thể dùng `default_language: none` nếu stemmer mặc định làm sai mã/từ.
- Atlas Vector Search index trên `embedding`; filter fields phải cho phép lọc `document_id` hoặc metadata quyền được chọn trong thiết kế F06.

Không coi metadata quyền trong chunk là nguồn sự thật độc lập. Quyền hiện hành được xác định từ Document; nếu denormalize để tối ưu, F02/F06 phải có cơ chế đồng bộ và test chống quyền cũ.

Khi dựng DTO search/citation, `page_number` trong OpenAPI lấy từ `page_from`; `source_location` dùng cho DOCX hoặc vị trí không có số trang. Không được tự tạo số trang nếu parser không cung cấp.

## 7. document_extractions

```ts
{
  _id: ObjectId;
  document_id: ObjectId;
  processing_attempt: number;
  raw_text: string;                 // bản parser gốc để đối chiếu, không đưa vào log/API
  raw_checksum_sha256: string;
  created_at: Date;
}
```

Chỉ mục: unique `{ document_id: 1, processing_attempt: 1 }`. Worker phải còn đúng lease và attempt trước/sau khi ghi; bản raw không thay thế tệp gốc trong private storage.

## 8. document_relations

```ts
{
  _id: ObjectId;
  source_document_id: ObjectId;
  target_document_id: ObjectId;
  relation_type: "REFERENCES" | "ATTACHMENT" | "REPLACES" | "RELATED";
  note?: string;
  created_by: ObjectId;
  created_at: Date;
}
```

Quy tắc:

- Source khác target.
- Hai document tồn tại và chưa bị xóa.
- Unique trên source/target/type.
- Với `RELATED`, service chuẩn hóa cặp ID theo thứ tự cố định trước khi lưu để chống trùng ngược chiều; API hiển thị cả hai chiều.
- Với `REPLACES`, `source` là tài liệu mới và `target` là tài liệu bị thay thế.
- Xóa document phải xử lý relation có source hoặc target tương ứng.

## 9. chats

Mỗi bản ghi tương ứng một lượt hỏi đáp; `session_id` dùng nhóm lịch sử, không bắt buộc LLM sử dụng toàn bộ hội thoại làm ngữ cảnh.

```ts
{
  _id: ObjectId;
  session_id: string;
  user_id: ObjectId;
  question: string;
  answer?: string;
  status: "COMPLETED" | "NO_CONTEXT" | "FAILED";
  retrieved_chunk_ids: ObjectId[];
  citations: Array<{
    document_id: ObjectId;
    document_code?: string;
    document_title: string;
    version?: string;
    page_number?: number;
    source_location?: string;
    chunk_id: ObjectId;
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
  llm_model?: string;
  latency_ms: number;
  error_code?: string;
  created_at: Date;
}
```

Chỉ mục: `{ user_id: 1, created_at: -1 }`, `{ session_id: 1, created_at: 1 }`.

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
}
```

Chỉ mục: unique `{ chat_id: 1, user_id: 1 }` để một người chỉ có một đánh giá hiện hành cho một lượt trả lời.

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
- Retry chỉ từ `FAILED`: chuyển lại `PENDING`, enqueue một job; worker claim bằng lease, tăng `processing_attempts`, xóa chunk dở dang rồi xử lý lại. Request retry đồng thời phải tạo tối đa một attempt mới.
- Demo 1 không re-index document `READY`. Đổi model hoặc cấu hình chunking trên dữ liệu đã READY cần migration/feature riêng.
- Chỉ chuyển `READY` sau khi số chunk và embedding hợp lệ đã được lưu đầy đủ.
