# Current State

- Cập nhật: 2026-08-17.
- Giai đoạn: Implementation.
- Branch: `feature/F01-auth`.
- Commit: xem lịch sử Git của nhánh `feature/F01-auth`.
- Feature hiện tại: F01 — xác thực JWT và quản lý người dùng đã hoàn thành; F02 chưa triển khai.

## Đã hoàn thành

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
2. Triển khai F02 — access control dùng User hiện hành từ middleware F01 — trong lượt riêng.

## Blocker

- Không có blocker mã nguồn cho F01; snapshot GitHub dùng lịch sử sạch, không chứa commit cũ có credential.
- Việc vận hành còn lại ngoài source: rotate credential có dạng thật từng xuất hiện trong `.env.example`; việc này cần quyền MongoDB Atlas và không được AI tự thực hiện.
- Integration test dùng adapter in-memory có cùng contract repository; kết nối và lệnh `ping` bằng production artifact tới Atlas đã PASS trong lượt này.

## File liên quan

- `package.json`, `tsconfig.base.json`, `.env.example`, `.gitignore`.
- `scripts/dev.mjs`.
- `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/config/env.ts`.
- `apps/api/src/common/`, `apps/api/src/infrastructure/`, `apps/api/tests/`.
- `apps/web/src/app/`.
- `packages/contracts/src/index.ts`.
- `apps/api/src/domain/auth/`, `apps/api/src/interfaces/http/`.
- `apps/api/src/infrastructure/mongodb/`.
- `apps/api/src/scripts/`, `apps/api/tests/unit/demoUsersConfig.test.ts`.
- `apps/api/tests/unit/authService.test.ts`, `apps/api/tests/integration/auth.test.ts`.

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
