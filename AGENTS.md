# Quy tắc làm việc dành cho AI

## 1. Thứ tự ưu tiên nguồn sự thật

Khi có mâu thuẫn, áp dụng theo thứ tự:

1. Yêu cầu trực tiếp mới nhất đã được người dùng xác nhận.
2. `docs/SCOPE_DEMO_1.md`.
3. Đặc tả feature tương ứng trong `docs/features/`.
4. `docs/API_CONTRACT.yaml`, `docs/DATA_MODEL.md`, `docs/SECURITY_RULES.md`.
5. `docs/ARCHITECTURE.md` và `docs/DECISIONS.md`.
6. Các tài liệu tổng quan còn lại.

Không tự giải quyết mâu thuẫn bằng cách chọn công nghệ hoặc mở rộng phạm vi. Hãy ghi rõ blocker và dừng phần bị ảnh hưởng.

## 2. Nguyên tắc phạm vi

- Mỗi lượt chỉ triển khai một feature hoặc một sub-feature đã xác định.
- Không xây liên kết tới câu, đoạn hoặc điều khoản; Demo 1 chỉ liên kết toàn tài liệu.
- Không tự sinh liên kết chính thức. Mọi liên kết do Admin tạo hoặc xác nhận.
- Không triển khai OCR nâng cao, fine-tuning, huấn luyện LLM hoặc hệ thống gợi ý quy mô lớn.
- Không gọi tài liệu trong hệ thống là “tài liệu pháp luật” theo mặc định; đây là tài liệu nội bộ doanh nghiệp. Dữ liệu trường đại học chỉ là dữ liệu công khai dùng thử.

## 3. Công nghệ bắt buộc

- Next.js + TypeScript.
- Node.js + Express.js + TypeScript.
- MongoDB Atlas + MongoDB Atlas Vector Search.
- Ollama thông qua `EmbeddingProvider` và `LlmProvider`.
- JWT cho xác thực.

Không thay bằng Python/FastAPI, cơ sở dữ liệu quan hệ hoặc vector database khác nếu chưa có quyết định mới trong `docs/DECISIONS.md`.

## 4. Quy tắc thay đổi mã nguồn

- Kiểm tra `git status` trước khi sửa và không ghi đè thay đổi chưa liên quan.
- Chỉ sửa file cần thiết cho feature. Nếu phải sửa ngoài phạm vi, giải thích trong kết quả.
- Không cài dependency mới nếu chưa nêu mục đích, rủi ro và lựa chọn thay thế.
- Không đổi API hoặc mô hình dữ liệu mà không cập nhật tài liệu tương ứng.
- Không hard-code bí mật, model Ollama, Top K, giới hạn tệp hoặc chuỗi kết nối.
- Không tự commit hoặc push trừ khi người dùng yêu cầu.
- Sau khi kiểm thử, dừng các server, watcher, trình duyệt kiểm thử và tiến trình nền do AI khởi động; xác nhận các cổng đã dùng được giải phóng. Không để dịch vụ chạy nền sau bàn giao, trừ khi người dùng yêu cầu rõ ràng. Không dừng dịch vụ không liên quan.

## 5. Quy tắc validation và bảo mật

- Validate body, query, path parameter và metadata tải tệp tại ranh giới API.
- Kiểm tra quyền tại backend; ẩn nút giao diện không được xem là phân quyền.
- Lọc quyền trước tìm kiếm, lấy chunk, xếp hạng lại, gửi ngữ cảnh vào Ollama và trả trích dẫn.
- Không trả tiêu đề, ID, đoạn trích, quan hệ hoặc đường dẫn của tài liệu ngoài quyền.
- Chỉ tài liệu `READY` được tham gia tìm kiếm ngữ nghĩa và RAG.
- Không ghi log mật khẩu, JWT, chuỗi kết nối, nội dung tệp đầy đủ hoặc prompt chứa dữ liệu nhạy cảm.

## 6. Kiểm thử bắt buộc

Mỗi feature phải có:

- Trường hợp hợp lệ.
- Dữ liệu không hợp lệ.
- Chưa xác thực.
- Không đủ quyền.
- Không tìm thấy tài nguyên.
- Xung đột hoặc gửi lại yêu cầu khi nghiệp vụ có thể bị trùng.

Trước khi báo hoàn thành, chạy:

```bash
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run build
```

Nếu một lệnh chưa tồn tại, feature F00 phải bổ sung lệnh đó; không được báo PASS bằng cách bỏ qua.

## 7. Bàn giao

Sau khi feature đạt kiểm tra:

- Cập nhật `docs/CURRENT_STATE.md`.
- Cập nhật `docs/HANDOFF.md` khi cách cài đặt hoặc vận hành thay đổi.
- Cập nhật `docs/CODEBASE_MAP.md` khi thêm module hoặc entry point.
- Cập nhật OpenAPI và Data Model khi hợp đồng thay đổi.
- Báo file đã sửa, test đã thêm, kết quả lệnh và vấn đề còn tồn tại.
