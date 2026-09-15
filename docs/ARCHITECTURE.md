# Kiến trúc hệ thống

## 1. Kiến trúc đã chốt

```text
Next.js Web
    |
    | HTTPS / JSON / multipart
    v
Express API (TypeScript)
    |-- Auth & Access Control
    |-- Users / Departments / Categories
    |-- Documents / Relations / Storage
    |-- Processing Worker Module
    |-- Search / RAG / Feedback
    |
    |-- MongoDB Atlas + Atlas Vector Search
    |-- Private File Storage
    |-- Ollama (Embedding + OCR + Chat mặc định)
    `-- Gemini API (AI Summary tùy chọn)
```

Không có PostgreSQL, MySQL hoặc vector database riêng trong Demo 1.

## 2. Thành phần

### 2.1 Web

- Next.js và TypeScript.
- Màn hình đăng nhập, tìm kiếm, chi tiết tài liệu, RAG, lịch sử và quản trị.
- Không quyết định quyền; chỉ hiển thị dữ liệu backend đã cho phép.

Route dự kiến: `/login`, `/documents`, `/documents/[id]`, `/search`, `/ask`, `/history`, cùng khu `/admin/users`, `/admin/departments`, `/admin/categories` và `/admin/documents`. Tên route có thể điều chỉnh ở F00 nhưng phải cập nhật `CODEBASE_MAP.md`; không gộp quyền vào logic UI.

### 2.2 API

- Node.js, Express.js và TypeScript.
- Cung cấp REST API `/api/v1` theo `API_CONTRACT.yaml`.
- Thực hiện validation, xác thực, phân quyền, nghiệp vụ, audit và điều phối phụ thuộc.
- Mọi lỗi dùng cấu trúc lỗi thống nhất.

### 2.3 MongoDB Atlas

- Lưu dữ liệu nghiệp vụ, chunk, embedding, lịch sử, feedback và audit log.
- Atlas Vector Search chạy trực tiếp trên `document_chunks.embedding`.
- Chỉ mục từ khóa hỗ trợ tiêu đề, mã, mô tả và nội dung chunk.

### 2.4 Lưu tệp

- `StorageService` là boundary duy nhất mà upload, download, media extraction, cleanup và processing được phép dùng.
- `STORAGE_DRIVER=local` dùng `LocalStorageProvider` trỏ tới thư mục ngoài public routing và giữ tương thích môi trường local hiện có.
- `STORAGE_DRIVER=google_drive` dùng `GoogleDriveStorageProvider`; `documents.storage_key` chứa Google Drive file ID, không chứa local path hoặc public URL.
- API download luôn kiểm tra quyền trước khi đọc bytes qua `StorageService`; provider và credential không lộ ra API.

### 2.5 Nhà cung cấp AI

- `OllamaEmbeddingProvider` tạo embedding cho chunk và câu hỏi.
- `OcrProvider` chép lại text từ trang/ảnh khi OCR cơ bản được bật.
- AI Summary chọn `OllamaLlmProvider` hoặc `GeminiLlmProvider` qua `AI_SUMMARY_PROVIDER`; F07 vẫn dùng boundary `LlmProvider` khi được triển khai.
- Model, base URL, credential, timeout và Top K lấy từ biến môi trường; Gemini key chỉ tồn tại ở backend runtime.
- Controller không được gọi Ollama hoặc Gemini trực tiếp.
- `AI_ROLE.md` là bản đồ capability xuyên suốt: phân biệt rõ chức năng đã có, chức năng mới ở mức đặc tả và nghiệp vụ không giao cho AI.

### 2.6 Xử lý nền

- Upload tạo Document ở trạng thái `PENDING` và trả về ngay.
- Module worker trong backend nhận job và chuyển `PROCESSING`.
- Demo dùng hàng đợi trong tiến trình sau lớp `ProcessingQueue`; không thêm Redis/BullMQ.
- Khi cần triển khai nhiều instance, tạo quyết định kiến trúc mới trước khi thay hàng đợi bền vững.

## 3. Luồng tải và xử lý tài liệu

1. Admin gửi tệp và metadata.
2. API kiểm tra JWT, vai trò, dữ liệu, MIME, dung lượng và checksum.
3. Lưu tệp gốc, tạo Document `PENDING` và đưa job vào queue.
4. Worker chuyển `PROCESSING`, trích xuất, chuẩn hóa tối thiểu và chia đoạn.
5. Tạo embedding bằng Ollama; lưu chunk và embedding trong MongoDB.
6. Thử tạo AI Summary từ canonical semantic content; lỗi summary không chặn ingestion.
7. Thành công pipeline chính: chuyển `READY`. Thất bại: xóa dữ liệu xử lý dở dang, chuyển `FAILED` và lưu mã lỗi an toàn.

## 4. Luồng tìm kiếm và RAG

1. Xác thực người dùng và xây dựng `DocumentAccessFilter`.
2. Chỉ truy vấn tài liệu `READY` phù hợp quyền.
3. Xếp hạng hai tập keyword/vector rồi hợp nhất bằng RRF theo ADR-010.
4. RAG chọn Top K đã cấu hình, kiểm tra quyền lần cuối trước khi dựng ngữ cảnh.
5. Ollama nhận câu hỏi và ngữ cảnh; backend kiểm tra định dạng kết quả.
6. Backend chỉ trả trích dẫn mà người dùng có quyền mở.

## 5. Quy tắc phụ thuộc

- Module nghiệp vụ phụ thuộc interface, không phụ thuộc trực tiếp SDK ngoài tại controller.
- `SearchService` dùng `DocumentAccessService`; không tự dựng quyền khác.
- `RagService` gọi `SearchService` hoặc retrieval component đã lọc quyền.
- Xóa tài liệu phải logical-delete trước, sau đó cleanup tệp, chunk, embedding và relation bằng job có cờ retry; tài nguyên đã logical-delete không còn được truy cập.

## 6. Cấu hình môi trường chính

```text
MONGODB_URI
MONGODB_DATABASE
MONGODB_VECTOR_INDEX
MONGODB_DNS_SERVERS
JWT_ACCESS_SECRET
JWT_ACCESS_TTL
STORAGE_DRIVER
STORAGE_LOCAL_ROOT
MAX_UPLOAD_BYTES
OLLAMA_BASE_URL
OLLAMA_CHAT_MODEL
OLLAMA_EMBEDDING_MODEL
OLLAMA_TIMEOUT_MS
RAG_TOP_K
RAG_MIN_VECTOR_SCORE
SEARCH_KEYWORD_CANDIDATES
SEARCH_VECTOR_CANDIDATES
SEARCH_RRF_K
RAG_MAX_CONTEXT_TOKENS
```
