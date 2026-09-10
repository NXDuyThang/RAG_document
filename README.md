# Bộ tài liệu triển khai hệ thống quản lý tài liệu và RAG

Bộ tài liệu này là nguồn tham chiếu thống nhất để con người hoặc AI triển khai bản Demo 1 của hệ thống quản lý tài liệu nội bộ doanh nghiệp.

## Công nghệ đã chốt

- Giao diện: Next.js và TypeScript.
- Backend: Node.js, Express.js và TypeScript.
- Dữ liệu nghiệp vụ và véc-tơ: MongoDB Atlas và MongoDB Atlas Vector Search.
- Lưu tệp demo: thư mục riêng không public, truy cập thông qua backend.
- Mô hình nhúng và LLM: Ollama, gọi qua lớp adapter.
- Xác thực: JWT; tài khoản do Admin quản lý.

Không tự thay thế các lựa chọn trên bằng Python, FastAPI, PostgreSQL, MySQL, Qdrant, Milvus hoặc ChromaDB.

## Thứ tự đọc dành cho AI mới

1. `AGENTS.md`.
2. `docs/PROJECT_BRIEF.md`.
3. `docs/SCOPE_DEMO_1.md`.
4. `docs/AI_ROLE.md` nếu công việc liên quan tới AI.
5. `docs/CURRENT_STATE.md`.
6. Đặc tả feature đang thực hiện trong `docs/features/`.
7. Phần liên quan trong `docs/API_CONTRACT.yaml`, `docs/DATA_MODEL.md` và `docs/SECURITY_RULES.md`.
8. Chỉ đọc các file mã nguồn được chỉ ra trong `docs/CODEBASE_MAP.md` và `docs/CURRENT_STATE.md`.

## Thứ tự triển khai

`F00 → F01 → F02 → F03 → F05 → F04 → F06 → F07 → F08 → F09`

Mỗi feature phải trải qua ba lượt: chốt đặc tả, triển khai và review độc lập. Chỉ chuyển feature khi lint, typecheck, test, integration test và build đều đạt.

Không bắt buộc có hai AI để hệ thống hoạt động. Một AI có thể viết code và tự kiểm tra, nhưng với F01–F07 nên dùng lượt review độc lập: AI thứ nhất triển khai, AI thứ hai chỉ đọc diff/tìm lỗi, sau đó AI thứ nhất sửa finding hợp lệ. Không để hai AI đồng thời sửa cùng file. Prompt tương ứng nằm trong `prompts/IMPLEMENT_FEATURE.md` và `prompts/REVIEW_FEATURE.md`.

## Cấu trúc

- `docs/`: yêu cầu, kiến trúc, hợp đồng API, mô hình dữ liệu và bàn giao.
- `docs/features/`: đặc tả độc lập F00–F09.
- `data/demo/`: manifest dữ liệu, quan hệ, ma trận quyền và câu hỏi đánh giá.
- `prompts/`: prompt chuẩn cho AI triển khai và review.

## Trạng thái bộ dữ liệu

Các CSV đã xác định danh sách và quan hệ dự kiến, nhưng hàng đang mang trạng thái `PENDING_DOWNLOAD`, `PENDING_SOURCE_CHECK` hoặc `UNVERIFIED`. Đây là chủ ý để không biến dữ liệu chưa đọc thành ground truth. Trước buổi demo, làm theo `docs/DEMO_DATASET.md`, tải tệp từ nguồn công khai, ghi checksum, đối chiếu bản chuyển đổi và chỉ seed ở chế độ strict sau khi đã đổi trạng thái thành `VERIFIED`.

Tệp nguồn VIMARU không được đóng gói sẵn trong bộ này vì quyền phân phối bản sao phải được người triển khai xác nhận.

Tài liệu SRS gốc vẫn là tài liệu nghiệp vụ tham chiếu. Khi có mâu thuẫn, dùng thứ tự ưu tiên trong `AGENTS.md` và ghi quyết định mới vào `docs/DECISIONS.md`.

## Thiết lập F00–F01

### Yêu cầu

- Node.js 20.12 trở lên và npm.
- Một MongoDB Atlas connection string; F01 kết nối khi API khởi động và tạo index `users`.
- Ollama dùng cho các feature xử lý/RAG sau này. F00 chưa yêu cầu tải hoặc chạy model.

### Cài đặt

```powershell
npm ci
Copy-Item .env.example .env
```

Điền `.env` bằng credential cục bộ của môi trường triển khai. Không đặt secret thật trong `.env.example`, source, log hoặc browser bundle. Các model, timeout, Top K, giới hạn upload và connection string đều lấy từ environment.

Khởi động Web và API đồng thời:

```powershell
npm run dev
```

- Web: `http://localhost:3000` theo `WEB_PORT`.
- API: `http://localhost:4000` theo `API_PORT`.
- Liveness: `GET http://localhost:4000/api/v1/health`.

Health chỉ kiểm tra tiến trình API; kết nối MongoDB và tạo index là điều kiện để server F01 khởi động thành công.

Nếu Node báo `querySrv ECONNREFUSED` với URI `mongodb+srv`, có thể đặt `MONGODB_DNS_SERVERS` trong `.env` thành danh sách IP DNS phân cách bằng dấu phẩy. Chỉ dùng resolver được môi trường triển khai cho phép; để trống để giữ DNS mặc định của Node.

F01 không có đăng ký công khai. Nạp Admin đầu tiên qua quy trình dữ liệu quản trị được kiểm soát (seed Demo chính thức thuộc F09), sau đó đăng nhập tại Web và quản lý tài khoản ở `/admin/users`.

### Kiểm tra

```powershell
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run build
```

`npm run format` định dạng source/config; `npm run lint` cũng chạy kiểm tra formatter trước ESLint.
