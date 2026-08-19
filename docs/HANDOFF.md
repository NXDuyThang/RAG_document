# Handoff

## 1. Điểm bắt đầu cho người/AI mới

Đọc theo thứ tự:

1. `AGENTS.md`.
2. `docs/PROJECT_BRIEF.md`.
3. `docs/SCOPE_DEMO_1.md`.
4. `docs/CURRENT_STATE.md`.
5. Feature đang thực hiện.
6. Phần API, Data Model và Security liên quan.
7. Các file mã nguồn được `docs/CODEBASE_MAP.md` chỉ ra.

Không cần đọc toàn bộ repository trước khi bắt đầu một feature.

## 2. Môi trường đã chốt

- Node.js LTS và npm.
- MongoDB Atlas project/cluster có quyền tạo search index.
- Ollama chạy cục bộ.
- Thư mục lưu tệp có quyền ghi và không nằm trong public web root.

Biến môi trường phải được mô tả trong `.env.example`; không đưa giá trị bí mật vào tài liệu hoặc commit.

### Vận hành F00

1. Dùng Node.js 20.12 trở lên.
2. Chạy `npm ci`.
3. Sao chép `.env.example` thành `.env` và thay toàn bộ placeholder nhạy cảm bằng giá trị cục bộ.
4. Chạy `npm run dev` để khởi động Web và API đồng thời.
5. Kiểm tra `GET /api/v1/health`; endpoint này là liveness và không yêu cầu JWT.

F00 chỉ validate cấu hình MongoDB/Ollama khi API khởi động, chưa kết nối các dependency này. Build production chạy `contracts`, sau đó `api`, rồi `web`; API artifact nằm tại `apps/api/dist/server.js`.

### Vận hành F01

- Điền `MONGODB_URI`, `MONGODB_DATABASE`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL`, `BCRYPT_ROUNDS`, `LOGIN_RATE_LIMIT_PER_15_MINUTES` và `NEXT_PUBLIC_API_BASE_URL` từ `.env.example`.
- API kết nối MongoDB lúc khởi động và bảo đảm các index của collection `users`; lỗi kết nối/index làm startup thất bại thay vì chạy ở trạng thái giả khỏe.
- Nếu Node báo `querySrv ECONNREFUSED` trong khi `Resolve-DnsName -Type SRV` vẫn thành công, đặt `MONGODB_DNS_SERVERS` thành danh sách IP DNS phân cách bằng dấu phẩy (ví dụ DNS do tổ chức cung cấp). Để trống biến này để dùng DNS mặc định của Node.
- F01 không có public registration. Tài khoản Admin đầu tiên phải được nạp bởi dữ liệu quản trị/seed được kiểm soát; bộ seed Demo chính thức thuộc F09 và mật khẩu không được đặt trong source.
- Production phải đi qua HTTPS. API tin một reverse proxy (`trust proxy = 1`) và từ chối endpoint nhận password nếu request không được đánh dấu secure.
- Web giữ access token trong `sessionStorage` và gửi Bearer token; trang `/admin/users` là UI quản trị tối thiểu, còn quyền thật luôn được kiểm tra ở API.

#### Nạp hai tài khoản đăng nhập demo

1. Đặt `DEMO_ADMIN_PASSWORD` và `DEMO_EMPLOYEE_PASSWORD` trong environment cục bộ; hai giá trị phải khác nhau và dài 8–128 ký tự.
2. Chạy `npm run seed:demo-users`.
3. Đăng nhập bằng `admin` (role `ADMIN`) hoặc `user_tchc` (role `USER`, phòng `TCHC`).

Lệnh có thể chạy lại: nó dùng username/code làm khóa, không tạo trùng tài khoản hoặc phòng ban. Nếu mật khẩu environment thay đổi, seed cập nhật hash và thu hồi token cũ. Seed không ghi mật khẩu hay hash vào log/repository.

Lưu ý bảo mật: một credential có dạng thật từng xuất hiện trong phiên bản được Git theo dõi của `.env.example`. File hiện tại đã dùng placeholder, nhưng người quản trị phải rotate credential nếu từng có hiệu lực và xử lý lịch sử Git trước khi chia sẻ repository ra ngoài.

### Vận hành F02

- API khởi động sẽ bảo đảm index `departments.code`, `departments(status,name)` và `categories.code`; lỗi tạo index làm startup thất bại.
- Trang `/admin/departments` và `/admin/categories` dùng cùng JWT trong `sessionStorage`. UI chỉ hiện thao tác ghi sau khi xác nhận role qua `/auth/me`; API vẫn là lớp phân quyền quyết định.
- F03 DONE: upload `multipart/form-data` dùng Multer stream vào tệp tạm có giới hạn; file được chuyển vào local private storage ngoài static path với key sinh phía server. UI tài liệu có tại `/admin/documents` và `/documents`; worker nội dung đã được triển khai trong phần mã nguồn F04.
- F02 đã DONE: mọi list/count tài liệu production dùng ACL filter BSON `ObjectId`; upload/update từ F03 cũng bắt buộc master data active và allowlist tồn tại, khử trùng đúng access level.
- Khi triển khai F03/F05/F06/F07, mọi MongoDB query tài liệu và relation target phải dùng `DocumentAccessService` qua `documentAccessFilters.ts`; không sao chép biểu thức ACL vào repository/controller mới.
- Deactivate phòng ban trả conflict nếu còn User active hoặc tài liệu chưa soft-delete. Phải chuyển các tham chiếu trước rồi gửi lại yêu cầu.

### Vận hành F04

- API khởi động bảo đảm index thường của `document_chunks`/`document_extractions`, chuyển lease hết hạn sang `FAILED/PROCESSING_STALE`, rồi enqueue các tài liệu `PENDING` chưa xóa.
- Ollama phải có model đúng `OLLAMA_EMBEDDING_MODEL`; vector trả về phải đúng `EMBEDDING_DIMENSIONS`. Pipeline chỉ gửi nội dung chunk theo batch, không gửi metadata quyền hay tệp gốc.
- Tạo Atlas Vector Search index tên bằng `MONGODB_VECTOR_INDEX` trên collection `document_chunks`. Với cấu hình mẫu `EMBEDDING_DIMENSIONS=768`, dùng definition:

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
    { "type": "filter", "path": "document_id" }
  ]
}
```

- Nếu đổi model hoặc dimensions, cập nhật `numDimensions` đồng thời và đợi Atlas báo index `READY` trước khi kiểm thử semantic search. Không dùng index thường `createIndex()` thay cho Atlas Vector Search index.
- Metrics trong process gồm queue depth, số job thành công/thất bại, thời gian xử lý trung bình và embedding latency trung bình; structured log chỉ ghi ID, attempt, model, batch size, latency/chunk count/error code, không ghi nội dung.
- Manifest `data/demo/documents.csv` hiện không chứa tệp đã xác minh và không có bản ghi PDF, nên acceptance “một PDF và một DOCX từ manifest đạt READY” phải chờ dữ liệu F09 hoặc người vận hành cung cấp tệp/provenance đã xác minh.

## 3. Quy trình một feature

1. Kiểm tra branch và working tree.
2. Đọc đặc tả và xác nhận dependency đã `DONE`.
3. Triển khai đúng phạm vi.
4. Chạy lint/typecheck/test/integration/build.
5. Review `git diff` bằng prompt độc lập.
6. Sửa finding hợp lệ và chạy lại kiểm tra.
7. Cập nhật `docs/CURRENT_STATE.md`, `docs/CODEBASE_MAP.md`, OpenAPI/Data Model nếu cần.
8. Người dùng quyết định commit/merge.

## 4. Những điều không được tự quyết

- Thay stack hoặc thêm database/queue mới.
- Mở đăng ký công khai.
- Bỏ qua lọc quyền trong search/RAG.
- Tự coi relation AI gợi ý là chính thức.
- Chấp nhận `.doc`/`.xls` trực tiếp mà không cập nhật scope và parser.

## 5. Khi gặp mâu thuẫn

Ghi vào phần Blocker của `docs/CURRENT_STATE.md`, nêu file và yêu cầu mâu thuẫn, sau đó dừng phần bị ảnh hưởng. Không âm thầm chọn một phương án.
