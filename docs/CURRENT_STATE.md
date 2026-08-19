# Current State

- Cập nhật: 2026-08-17.
- Giai đoạn: Implementation.
- Branch: `feature/F05-relations`.
- Commit: Xem lịch sử Git.
- Feature hiện tại: F05 — quản lý liên kết tài liệu.

## Đã hoàn thành

### F05 — Quản lý liên kết tài liệu
- Đã thêm model/DTO cho relations.
- Đã thêm `RelationService` (có logic chống vòng lặp cho loại quan hệ REPLACES) và `MongoRelationRepository`.
- Đã thêm endpoints `/api/v1/documents/:documentId/relations` (tạo/liệt kê quan hệ), DELETE `/api/v1/document-relations/:id`.
- Đã cập nhật workflow trích xuất nội dung PDF để xuất cấu trúc (`StructuredDocument`) với các phần tử `heading`, `paragraph`, `table` qua toạ độ X/Y bằng thư viện `pdf.js` (`pdf-parse`).
- Chuyển cấu trúc tài liệu sang các đoạn nội dung ngữ nghĩa (`SemanticConverter`) giúp cải thiện chất lượng embedding.
- Tự động quét các mã số tài liệu (VD: QT.TCHC.03) trong nội dung và tạo liên kết `REFERENCES` thông qua `ReferenceExtractor`.
- Tích hợp access control (chỉ xem được nếu user có quyền đọc).
- UI: đã tạo trang quản trị `/admin/documents/[documentId]` và trang cho user `/documents/[documentId]` để hiển thị chi tiết và quản lý các quan hệ tài liệu (REFERENCES, REPLACES, RELATED, ATTACHMENT).
- Typecheck, unit test và integration test PASS cho F05.

- Worker claim `PENDING` bằng lease/attempt, xác minh checksum, trích xuất PDF/DOCX/DOC/XLSX, lưu bản raw có checksum, chuẩn hóa tối thiểu và tạo chunk overlap kèm provenance/hash.
- Ghi đè phương thức chunking hỗ trợ cấu trúc theo element (`table` không bị cắt tùy ý nếu không cần thiết).
- Adapter Ollama gửi batch với timeout/backoff/retry hữu hạn; pipeline kiểm tra count, dimensions và số hữu hạn trước khi ghi.
- Chunk mang `processing_attempt`; repository kiểm tra lease trước/sau write, dọn attempt cũ, chống trùng bằng unique index và chỉ commit `READY` khi đầy đủ.
- Startup phục hồi lease hết hạn thành `FAILED/PROCESSING_STALE` và enqueue tài liệu `PENDING`; queue trong process khử trùng job cùng document.
- Metrics/log tối thiểu không chứa nội dung; parser, normalization, chunk, queue, embedding và recovery có unit test.

### F03

- Đã thêm model/DTO tài liệu, private local storage, MongoDB repository/index và đầy đủ endpoint list/detail/upload/download/update/delete/retry.
- Upload multipart stream vào tệp tạm có giới hạn bằng Multer; kiểm tra role Admin, extension/MIME/magic bytes, PDF mã hóa, cấu trúc/macro DOCX, kích thước, checksum SHA-256 và metadata trước khi tạo `PENDING`.
- User list/detail/download dùng `DocumentAccessService`; Admin có thể quản lý mọi trạng thái chưa xóa.
- Audit đủ năm sự kiện F03; retry `FAILED` dùng compare-and-set nguyên tử, enqueue lỗi đưa tài liệu về `FAILED` an toàn.
- Soft-delete ẩn tài liệu ngay; cleanup storage/chunk/relation cập nhật `cleanup_pending`, giữ lỗi an toàn và hỗ trợ maintenance retry.
- UI `/admin/documents` hỗ trợ upload, trạng thái và retry; UI `/documents` chỉ list/download tài liệu trong quyền.
- Storage contract test và integration test bao phủ upload, validation/role, READY access, download, đổi quyền tức thì, retry đồng thời và cleanup lỗi.
- Worker trích xuất/chunk/embedding đã được nối ở phần mã nguồn F04.

### F02

- API phòng ban/danh mục hỗ trợ liệt kê, tạo, xem chi tiết và cập nhật; mã được trim/uppercase và giữ unique kể cả khi bản ghi inactive.
- User đã xác thực chỉ đọc được master data `ACTIVE`; Admin đọc cả inactive và backend độc lập chặn mọi thao tác ghi của User.
- Cây phòng ban kiểm tra parent tồn tại/active, tự tham chiếu và chu trình; không cho deactivate khi còn User active hoặc tài liệu chưa xóa.
- `DocumentAccessService` là nguồn logic chung cho `CONSUME`/`MANAGE`, bao phủ `PUBLIC`, `DEPARTMENT`, `RESTRICTED`, trạng thái User, `READY` và soft-delete.
- MongoDB filter adapter chuyển ID sang `ObjectId` và tạo filter quyền trước retrieval/count; relation target dùng lại đúng query builder này.
- Luồng list tài liệu production đã nối trực tiếp MongoDB ACL adapter, bảo đảm `department_id` và allowlist dùng BSON `ObjectId` thay vì chuỗi.
- Upload/update tài liệu kiểm tra category và owner department đang active; allowlist được khử trùng, kiểm tra department active/user tồn tại và giữ đúng invariant theo access level.
- MongoDB adapter bảo đảm index unique code và index danh sách phòng ban khi API khởi động.
- UI quản trị tối thiểu tại `/admin/departments` và `/admin/categories`; thao tác Admin chỉ hiện sau khi `/auth/me` xác nhận role, còn API vẫn kiểm quyền độc lập.
- OpenAPI bổ sung operation xem chi tiết theo yêu cầu F02; contracts dùng chung có DTO master data và enum quyền/trạng thái tài liệu.
- Test hiện có 39 unit và 24 integration, không cần kết nối Atlas để chạy lặp lại.

### F01

- API `POST /auth/login`, `GET /auth/me`, `GET|POST /users`, `GET|PATCH /users/{userId}` và `PATCH /users/{userId}/status` đúng contract.
- Username được trim/lowercase; body/query/path được validate strict và field thừa bị từ chối.
- Mật khẩu hash bằng bcrypt; JWT có `sub`, `role`, `token_version`, `iat`, `exp`, `jti` và `department_id` khi có.
- Mỗi request bảo vệ tải lại User, kiểm tra `ACTIVE` và `token_version`; thay password/role/department hoặc status thu hồi token cũ.
- Backend chặn User thường khỏi `/users*` và bảo vệ Admin hoạt động cuối cùng khỏi bị khóa/hạ role.
- MongoDB adapter cho `users`, `departments`, `audit_logs`; tạo unique/index theo Data Model khi API khởi động.
- Có tùy chọn `MONGODB_DNS_SERVERS` để xử lý môi trường Node không phân giải được DNS SRV của Atlas; giá trị được validate là danh sách địa chỉ IP.
- Rate limit login lấy từ environment; audit không chứa password hoặc JWT.
- UI có màn hình đăng nhập và trang Admin tối thiểu để liệt kê, tạo, khóa/mở khóa tài khoản.
- Test dùng repository in-memory, không phụ thuộc Atlas hoặc thứ tự chạy: 10 unit và 13 integration tests (gồm 4 integration tests nền F00).
- Có lệnh `npm run seed:demo-users` để nạp idempotent `admin` và `user_tchc`/phòng `TCHC`; mật khẩu bắt buộc lấy từ environment. Hai credential đã được xác minh đăng nhập thành công qua `AuthService` với Atlas.

### F00

- Khởi tạo npm workspaces cho `apps/web`, `apps/api` và `packages/contracts`.
- Cấu hình TypeScript strict, ESLint không warning, Prettier, Jest và build theo dependency order.
- API production/dev chạy được; Web và API được khởi động đồng thời qua `npm run dev`.
- Validate environment tập trung ngay khi API khởi động, không hard-code secret/model/timeout/Top K trong source.
- Có request ID, structured logging không ghi query/body/header nhạy cảm, CORS allowlist, JSON parser, 404 và error handler chuẩn.
- Có `GET /api/v1/health` public đúng OpenAPI.
- Có interface `StorageProvider`, `EmbeddingProvider`, `LlmProvider` và `ProcessingQueue`.
- Unit test bao phủ config hợp lệ, biến bắt buộc bị thiếu và giá trị số sai miền.
- Integration/security test bao phủ health, 404, malformed JSON, CORS, không lộ stack và request ID nhất quán.

## Bước tiếp theo

1. Rotate MongoDB credential từng xuất hiện trong `.env.example` nếu credential đó đã từng có hiệu lực.
2. Cung cấp ít nhất một tệp (PDF, DOCX, DOC, hoặc XLSX) có provenance/verification trong manifest, rồi chạy pipeline thật tới `READY` trên Atlas.
3. Tạo Atlas Vector Search index theo `docs/HANDOFF.md` và xác nhận dimensions khớp model Ollama.

## Blocker

- Không có blocker mã nguồn cho F01; snapshot GitHub dùng lịch sử sạch, không chứa commit cũ có credential.
- Không có blocker mã nguồn cho F02. Test integration MongoDB xác minh filter BSON/ObjectId dùng trong production adapter; chưa chạy thao tác ghi thử lên Atlas để tránh làm thay đổi dữ liệu ngoài workspace.
- Việc vận hành còn lại ngoài source: rotate credential có dạng thật từng xuất hiện trong `.env.example`; việc này cần quyền MongoDB Atlas và không được AI tự thực hiện.
- Integration test dùng adapter in-memory có cùng contract repository; kết nối và lệnh `ping` bằng production artifact tới Atlas đã PASS trong lượt này.
- F04 chưa thể chuyển `DONE`: `data/demo/documents.csv` có 25 dòng `PENDING_DOWNLOAD`, không có tệp nguồn trong repository. Tự tải/đổi manifest thuộc luồng thu thập, xác minh dữ liệu F09 và không được giả định trong F04. Phải đợi bước 2 của mục Bước tiếp theo.

## File liên quan

- `package.json`, `tsconfig.base.json`, `.env.example`, `.gitignore`.
- `scripts/dev.mjs`.
- `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/config/env.ts`.
- `apps/api/src/common/`, `apps/api/src/infrastructure/`, `apps/api/tests/`.
- `apps/web/src/app/`.
- `packages/contracts/src/index.ts`.
- `apps/api/src/domain/auth/`, `apps/api/src/interfaces/http/`.
- `apps/api/src/domain/access/`, `apps/api/src/domain/masterData/`.
- `apps/api/src/infrastructure/mongodb/`.
- `apps/api/src/scripts/`, `apps/api/tests/unit/demoUsersConfig.test.ts`.
- `apps/api/tests/unit/authService.test.ts`, `apps/api/tests/integration/auth.test.ts`.
- `apps/api/tests/unit/documentAccessService.test.ts`, `apps/api/tests/unit/masterDataService.test.ts`.
- `apps/api/tests/integration/documentAccessFilters.test.ts`, `apps/api/tests/integration/masterData.test.ts`.

## Kết quả kiểm tra F00

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (4 tests)
npm run test:integration  PASS (4 tests)
npm run build             PASS
API production health     PASS
```

## Kết quả kiểm tra F01

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (10 tests)
npm run test:integration  PASS (13 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
Atlas connection + ping   PASS
seed:demo-users lần 1/2   PASS (không tạo trùng)
Demo credential login     PASS (ADMIN và USER/TCHC)
```

## Kết quả kiểm tra F02

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (34 tests)
npm run test:integration  PASS (20 tests)
npm run build             PASS
```

## Kết quả kiểm tra F03

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (39 tests)
npm run test:integration  PASS (24 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
```

## Kết quả kiểm tra F04

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (53 tests)
npm run test:integration  PASS (24 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
Ollama embedding local    PASS (1 vector, 768 dimensions, finite)
PDF/DOCX/DOC/XLSX parser  PASS
Manifest READY            BLOCKED (chưa có tệp nguồn thực sự)
```
