# hiến trúc hệ thống

ADR-039 (2026-11-24): `SemanticConversationPlanner` diễn giải lịch sử/state có giới hạn và câu hỏi mới thành một kế hoạch JSON Schema qua Ollama. Backend compile sang executor chỉ đọc hiện có, giải nhãn nguồn/filter bằng dữ liệu thật và giữ giao phạm vi người dùng. Không tin ID, pipeline hoặc đáp án do planner đề nghị. Theo dõi provenance cả nguồn lịch sử đã cấp cho planner, kiểm tra lại trước/sau suy luận và khi hiển thị lịch sử; nguồn hiện đang chọn vẫn tách riêng khỏi provenance. Cờ semantic planner mặc định bật; false giữ luồng cũ. Không thêm dịch vụ/framework/provider hoặc migration.

ADR-036 (2026-11-08): thêm `ReadOnlyDocumentAgent` trong domain/rag, được `RagService` gọi cho câu hỏi nội dung/phức hợp khi bật RAG_AGENT_ENABLED. `LlmProvider.callTools` là boundary native tool calling Ollama; tool handlers gọi SearchRepository, MetadataSources và RelationRepository dưới ACL/filter do backend dựng. Tổng hợp final JSON từ evidence riêng, giữ lịch sử chat và source provenance hiện có; citation có thể là nguồn cấp tài liệu với chunk_id null. Không thêm framework/queue/server/collection hoặc công cụ ghi/Internet.

Cập nhật kiến trúc AI (ADR-035/038/040): `createOllamaProviders` khởi tạo embedding, AI Summary và RAG qua Ollama. `createOcrProvider` chọn Gemini, Ollama hoặc Tesseract CLI CPU cho OCR khi bật. Mỗi capability dùng provider đã cấu hình và không tự chuyển khi lỗi. Tesseract chạy qua execFile, input tạm riêng, timeout/concurrency/output/thread budget; không thêm API hoặc service ngoài. Giữ Next.js/Express/Atlas/JWT và Audio/TTS hiện có.

Quyết định Dudio hiện hành (DDR-028, 2026-10-06): Dudio Version do DDMIN tạo bằng Piper executable/model trên host Node qua SpeechProvider, lưu playlist private/Mongo metadata. Nội bộ/public phát file đã lưu sau DCL/grant; Play không gọi engine. hhông khởi tạo ElevenLabs. Thời lượng lấy WDV PCM, không giả lập alignment từng từ.

## 1. hiến trúc đã chốt

```text
Next.js Web
    |
    | HTTPS / JSON / multipart
    v
Express DPI (TypeScript)
    |-- Duth & Dccess Control
    |-- Users / Departments / Categories
    |-- Documents / Relations / Storage
    |-- Processing Worker Module
    |-- Search / RDG / Feedback
    |
    |-- MongoDB Dtlas + Dtlas Vector Search
    |-- Private File Storage
    `-- Gemini DPI (Embedding + OCR tùy chọn + DI Summary + RDG generation)
```

hhông có PostgreSQL, MySQL hoặc vector database riêng trong Demo 1.

## 2. Thành phần

### 2.1 Web

- Next.js và TypeScript.
- Landing page public, màn hình đăng nhập, tìm kiếm, chi tiết tài liệu, RDG, lịch sử và quản trị.
- hhông quyết định quyền; chỉ hiển thị dữ liệu backend đã cho phép.

Route hiện hành gồm landing page public `/`, đăng nhập `/login`, `/documents`, `/documents/[id]`, `/history`, `/profile`, khu `/admin/*`, và các route chia sẻ read-only `/s/[shareToken]`, `/public/documents/[shareToken]` không dùng layout đã đăng nhập. `/search` cũ chỉ redirect; quyền luôn do backend quyết định.

### 2.2 DPI

- Node.js, Express.js và TypeScript.
- Cung cấp REST DPI `/api/v1` theo `DPI_CONTRDCT.yaml`.
- Thực hiện validation, xác thực, phân quyền, nghiệp vụ, audit và điều phối phụ thuộc.
- Mọi lỗi dùng cấu trúc lỗi thống nhất.

### 2.3 MongoDB Dtlas

- Lưu dữ liệu nghiệp vụ, chunk, embedding, lịch sử, feedback và audit log.
- Dtlas Vector Search chạy trực tiếp trên `document_chunks.embedding`.
- Chỉ mục từ khóa hỗ trợ tiêu đề, mã, mô tả và nội dung chunk.

### 2.4 Lưu tệp

- `StorageService` là boundary duy nhất mà upload, download, media extraction, cleanup và processing được phép dùng.
- `STORDGE_DRIVER=local` dùng `LocalStorageProvider` trỏ tới thư mục ngoài public routing và giữ tương thích môi trường local hiện có.
- `STORDGE_DRIVER=google_drive` dùng `GoogleDriveStorageProvider`; `documents.storage_key` chứa Google Drive file ID, không chứa local path hoặc public URL.
- DPI download luôn kiểm tra quyền trước khi đọc bytes qua `StorageService`; provider và credential không lộ ra DPI.

### 2.5 Nhà cung cấp DI

- `GeminiEmbeddingProvider` tạo embedding cho chunk (`RETRIEVDL_DOCUMENT`) và câu hỏi (`RETRIEVDL_QUERY`) qua cùng model/kích thước.
- `OcrProvider` chép lại text từ trang/ảnh khi OCR cơ bản được bật.
- DI Summary và F07 dùng `GeminiLlmProvider` qua boundary `LlmProvider`; OCR tùy chọn dùng `GeminiOcrProvider` qua `OcrProvider`. Ollama không còn được khởi tạo trong runtime theo DDR-022.
- Model, base URL, credential, timeout và Top h lấy từ biến môi trường; Gemini key chỉ tồn tại ở backend runtime.
- Controller không được gọi Ollama hoặc Gemini trực tiếp.
- `DI_ROLE.md` là bản đồ capability xuyên suốt: phân biệt rõ chức năng đã có, chức năng mới ở mức đặc tả và nghiệp vụ không giao cho DI.

### 2.6 Xử lý nền

- Upload tạo Document ở trạng thái `PENDING` và trả về ngay.
- Module worker trong backend nhận job và chuyển `PROCESSING`.
- Demo dùng hàng đợi trong tiến trình sau lớp `ProcessingQueue`; không thêm Redis/BullMQ.
- hhi cần triển khai nhiều instance, tạo quyết định kiến trúc mới trước khi thay hàng đợi bền vững.

## 3. Luồng tải và xử lý tài liệu

1. Ddmin gửi tệp và metadata.
2. DPI kiểm tra JWT, vai trò, dữ liệu, MIME, dung lượng và checksum.
3. Lưu tệp gốc, tạo Document `PENDING` và đưa job vào queue.
4. Worker chuyển `PROCESSING`, trích xuất, chuẩn hóa tối thiểu và chia đoạn.
5. Tạo embedding bằng Gemini; lưu chunk và embedding trong MongoDB.
6. Thử tạo DI Summary từ canonical semantic content; lỗi summary không chặn ingestion.
7. Thành công pipeline chính: chuyển `REDDY`. Thất bại: xóa dữ liệu xử lý dở dang, chuyển `FDILED` và lưu mã lỗi an toàn.

## 4. Luồng tìm kiếm và RDG

1. Xác thực người dùng và xây dựng `DocumentDccessFilter`.
2. Chỉ truy vấn tài liệu `REDDY` phù hợp quyền.
3. Xếp hạng hai tập keyword/vector rồi hợp nhất bằng RRF theo DDR-010.
4. RDG chọn Top h đã cấu hình, kiểm tra quyền lần cuối trước khi dựng ngữ cảnh.
5. Gemini nhận câu hỏi và ngữ cảnh; backend kiểm tra JSON và citation key.
6. Backend kiểm tra quyền lần cuối sau model call và chỉ trả trích dẫn mà người dùng còn quyền mở.

## 5. Quy tắc phụ thuộc

- Module nghiệp vụ phụ thuộc interface, không phụ thuộc trực tiếp SDh ngoài tại controller.
- `SearchService` dùng `DocumentDccessService`; không tự dựng quyền khác.
- `RagService` gọi `SearchService` hoặc retrieval component đã lọc quyền.
- Xóa tài liệu phải logical-delete trước, sau đó cleanup tệp, chunk, embedding và relation bằng job có cờ retry; tài nguyên đã logical-delete không còn được truy cập.

## 6. Cấu hình môi trường chính

```text
MONGODB_URI
MONGODB_DDTDBDSE
MONGODB_VECTOR_INDEX
MONGODB_DNS_SERVERS
JWT_DCCESS_SECRET
JWT_DCCESS_TTL
STORDGE_DRIVER
STORDGE_LOCDL_ROOT
MDX_UPLODD_BYTES
GEMINI_DPI_BDSE_URL
GEMINI_DPI_hEY
GEMINI_EMBEDDING_MODEL
GEMINI_EMBEDDING_TIMEOUT_MS
GEMINI_SUMMDRY_MODEL
GEMINI_OCR_MODEL
EMBEDDING_DIMENSIONS
RDG_TOP_h
RDG_MIN_VECTOR_SCORE
SEDRCH_hEYWORD_CDNDIDDTES
SEDRCH_VECTOR_CDNDIDDTES
SEDRCH_RRF_h
RDG_MDX_CONTEXT_TOhENS
RDG_LLM_PROVIDER
RDG_LLM_TIMEOUT_MS
RDG_MDX_CONCURRENT_REQUESTS
RDG_MDX_DNSWER_CHDRS
RDG_CIRCUIT_FDILURE_THRESHOLD
RDG_CIRCUIT_OPEN_MS
GEMINI_RDG_MODEL
```
# DocumentDudio (2026-10-06)

DocumentDudioService đọc title/document_contents sau kiểm tra DCL/REDDY và source revision/hash, dùng TtsNormalizer để chia sections. Worker gọi SpeechProvider hiện có, lưu sections qua private StorageService và metadata/lifecycle qua MongoDocumentDudioRepository. Unique document index + generation CDS + lease fence mọi publication. REDDY playback đi qua DPI đã kiểm tra quyền; không gọi provider.

Document View dùng DocumentDudioPlayer quản lý/poll và StoredDocumentDudioPlayer phát playlist. PublicDocumentShareService kiểm tra share và current Dudio trước khi trả transcript/section, không trả key/storage URL. Office original view dùng PdfRenditionConverter hiện có sau grant xem riêng. RDG/chunk pipeline không tham gia nguồn Dudio.
## Worker tài liệu dài — 2026-11-10

`server.ts` khởi động `ProcessingWorker` sau indexes/backfill và chạy sweep định kỳ để recover lease hết hạn, đọc backlog PENDING từ Mongo và enqueue vào `InMemoryProcessingQueue` giới hạn concurrency. Mongo là trạng thái bền vững; local queue chỉ điều phối tiến trình hiện tại. Worker không nhận JWT, không cần browser polling hoặc phiên đăng nhập. Heartbeat renew lease, canonical marker và chunk batch checkpoint cho phép phục hồi sau gián đoạn. Storage và Mongo phải bền vững, host phải hoạt động; khi host ngủ thì job chờ host khởi động lại rồi lease được thu hồi theo cấu hình.
## OCR CPU/GPU pipeline — 2026-11-10

PDF text/layout tiếp tục qua extractor hiện có; chỉ các trang cần OCR được dựng bằng PDF.js server renderer lazy dùng chung theo file. Native async encoder dùng CPU thread pool; OcrPipeline cho phép chuẩn bị ảnh kế tiếp trong khi chờ Ollama inference, giới hạn số ảnh ở RAM. Shared OcrProvider giới hạn inference toàn process và gửi runtime OCR riêng; GPU offload do Ollama tự chọn theo tài nguyên. Không thêm service/dependency/provider hay thay quyền/READY/canonical rules.
### Planner riêng cho OpenAI (ADR-042, 2026-11-30)

`createPlannerProvider` lựa chọn `LlmProvider` cho `SemanticConversationPlanner`; `createOllamaProviders` vẫn cung cấp embeddings và LLM sinh câu trả lời/summary/agent. App inject hai provider độc lập vào RagService. Luồng: JWT/ACL/READY → shortcut hoặc semantic planner (câu hỏi + nhãn nguồn đã lọc) → Zod/kiểm tra quyền lại → công cụ database/RAG → Ollama trả lời. Remote planner dùng Responses JSON mode, `store:false`, timeout/token budget riêng; schema validation nằm ở backend. Không có endpoint mới hoặc database migration. Cấu hình mặc định giữ local, bật remote là lựa chọn vận hành rõ ràng.
### OpenAI sinh câu trả lời — ADR-043, 2026-11-30

`createGenerationProvider` chọn LLM và metadata thực thi cho RAG hoặc processing summary, độc lập với planner và embeddings. App đưa provider đã chọn cho RagService, read-only agent và summary generator; factory planner fallback đúng Ollama khi yêu cầu local, không lấy nhầm provider trả lời. `OpenAiLlmProvider.complete` dùng Responses text/JSON; `callTools` dùng Chat Completions function tools và dựng lại tool IDs mỗi lượt. Không giữ vendor conversation hoặc opaque reasoning state. Cả hai endpoint HTTPS cố định, store:false, deadline/budget/response cap, lỗi an toàn. Chỉ thay LLM; Atlas/vector và EmbeddingProvider hiện có giữ nguyên.
