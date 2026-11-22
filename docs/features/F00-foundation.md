# F00 — Nền tảng dự án

## 1. Mục tiêu

Khởi tạo monorepo TypeScript có thể chạy, kiểm thử và build thống nhất cho Web, API và hợp đồng dùng chung. Feature này chưa chứa nghiệp vụ tài liệu hoặc RAG.

## 2. Phụ thuộc

Không có. Phải đọc `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md` và `.env.example` trước khi triển khai.

## 3. Phạm vi

- npm workspaces với `apps/web`, `apps/api`, `packages/contracts`.
- Next.js/TypeScript cho Web; Express/TypeScript cho API.
- ESLint, formatter, typecheck strict và test runner.
- Validate biến môi trường ngay khi tiến trình khởi động.
- Middleware request ID, JSON, CORS theo allowlist, 404 và error handler chuẩn.
- Endpoint `GET /api/v1/health` không yêu cầu JWT.
- Structured logging có che dữ liệu nhạy cảm.
- Launcher local kiểm tra API_PORT/WEB_PORT hợp lệ, khác nhau và chưa bị chiếm trước khi mở dịch vụ; báo cổng bận rõ ràng, không tự đổi cổng hoặc dừng tiến trình khác. Khi dừng trên Windows phải dừng cả cây tiến trình npm/watchers/server do launcher tạo.
- Khung adapter `StorageProvider`, `EmbeddingProvider`, `LlmProvider` và `ProcessingQueue`; chưa cần logic thật.

Ngoài phạm vi: kết nối Ollama thực tế, schema nghiệp vụ, upload, tìm kiếm và giao diện hoàn chỉnh.

## 4. Kết quả cần tạo

```text
package.json
tsconfig.base.json
.env.example
apps/api/src/app.ts
apps/api/src/server.ts
apps/api/src/config/env.ts
apps/api/src/common/errors/*
apps/api/src/common/middleware/*
apps/api/src/infrastructure/{storage,ollama,queue}/*
apps/web/src/app/*
packages/contracts/src/*
```

Root `package.json` phải cung cấp ít nhất:

```text
npm run dev
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run build
```

Không cấu hình script giả trả mã 0. Nếu workspace chưa có integration test, phải có một test health thực sự chạy qua HTTP app in-memory.

## 5. Hợp đồng health

Theo `API_CONTRACT.yaml`:

- `200`: `{ "status": "ok", "timestamp": "ISO-8601" }`.
- Không để lộ chuỗi kết nối, model, filesystem path hoặc stack trace.
- Nếu API chưa kết nối database ở F00, health chỉ là liveness; readiness được bổ sung khi F01 cấu hình MongoDB.

## 6. Quy tắc triển khai

- Bật `strict`, `noUncheckedIndexedAccess` và kiểm tra biến chưa dùng phù hợp.
- Cấu hình được đọc qua một module duy nhất; code nghiệp vụ không gọi `process.env` trực tiếp.
- Mọi lỗi API đi qua `AppError` và error middleware, trả `ErrorResponse` cùng `request_id`.
- Stack trace chỉ ghi ở server trong môi trường phát triển.
- CORS chỉ cho `WEB_ORIGIN`; không dùng `*` khi có Authorization header.
- Không commit `.env`, tệp upload, log hoặc dữ liệu model.

## 7. Kiểm thử bắt buộc

- Unit: config hợp lệ; thiếu biến bắt buộc; giá trị số sai miền.
- Integration: health trả 200 và đúng schema; route không tồn tại trả 404 chuẩn.
- Security: error response không có stack; request ID được trả/ghi nhất quán.
- Build: cả ba workspace build được từ repository sạch.

## 8. Tiêu chí hoàn thành

- Sáu script root đều chạy thành công.
- Có README cài đặt Node, MongoDB Atlas và Ollama ở mức cấu hình, chưa yêu cầu model chạy.
- `.env.example` đầy đủ nhưng không có secret thật.
- `CODEBASE_MAP.md`, `CURRENT_STATE.md` và `HANDOFF.md` phản ánh đường dẫn thực tế.
- Không có `any` không giải thích, secret hard-code hoặc dependency không dùng.
