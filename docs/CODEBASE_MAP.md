# Codebase Map

Cấu trúc thực tế sau F00:

```text
package.json                       # Quality gate và script dev toàn monorepo
tsconfig.base.json                 # TypeScript strict dùng chung
scripts/dev.mjs                    # Chạy Web và API đồng thời
apps/
  api/
    src/
      app.ts                       # Express app, middleware và health route
      server.ts                    # HTTP production/dev entry point
      config/env.ts                # Nguồn đọc và validate environment duy nhất
      common/
        errors/AppError.ts         # AppError và chuẩn hóa lỗi
        middleware/
          requestLogger.ts         # Request ID và structured access log
          errorHandler.ts          # ErrorResponse và safe error log
        errors/httpErrors.ts       # Lỗi 401/403/409/429 chuẩn
      domain/auth/
        types.ts                   # User, repository contract và DTO mapper
        AuthService.ts             # Login, JWT, vòng đời và luật Admin cuối cùng
      interfaces/http/
        authMiddleware.ts          # Xác thực token và tải User hiện hành
        authRoutes.ts              # Endpoint auth/users và login rate limit
        validation.ts              # Zod schema strict cho body/query/path
      infrastructure/
        mongodb/
          connection.ts            # MongoClient lifecycle
          authRepositories.ts      # users/departments/audit_logs và index
        storage/StorageProvider.ts
        ollama/EmbeddingProvider.ts
        ollama/LlmProvider.ts
        queue/ProcessingQueue.ts
      scripts/
        demoUsersConfig.ts        # Validate password seed từ environment
        seedDemoUsers.ts          # Nạp idempotent admin và nhân viên TCHC
    tests/
      unit/env.test.ts
      unit/authService.test.ts
      unit/demoUsersConfig.test.ts
      integration/health.test.ts
      integration/auth.test.ts
      helpers/inMemoryAuth.ts       # Adapter cô lập cho test F01
    tsconfig.build.json             # Chỉ emit source vào dist
  web/
    src/app/layout.tsx              # Next.js root layout
    src/app/page.tsx                # Login F01
    src/app/admin/users/page.tsx    # Quản trị tài khoản tối thiểu
    src/app/styles.css              # Giao diện login/admin responsive
packages/
  contracts/
    src/index.ts                    # Health, error, auth và User DTO dùng chung
```

Các thư mục module nghiệp vụ, MongoDB adapter và UI feature sẽ chỉ được thêm trong feature tương ứng.

## Quy tắc cập nhật

- Sau mỗi feature, ghi entry point, service chính và test tương ứng.
- Không liệt kê module dự kiến như thể đã tồn tại.
- `CURRENT_STATE.md` phải chỉ ra các đường dẫn liên quan đến feature đang làm.
