# Chiến lược kiểm thử Demo 1

## 1. Mục tiêu

- Chứng minh nghiệp vụ đúng, đặc biệt là phân quyền xuyên suốt tài liệu và RAG.
- Phát hiện regression khi thay parser, embedding model, tham số search hoặc prompt.
- Tạo kết quả có thể tái lập với dữ liệu, model và cấu hình được ghi nhận.

## 2. Các tầng kiểm thử

### 2.1 Unit test

- Validator body/query/path và file metadata.
- Password/JWT helpers và account status.
- `canAccessDocument`/`buildDocumentAccessFilter` cho mọi access level.
- Document state machine và điều kiện retry.
- Relation validation: self-link, duplicate, direction và RELATED canonical pair.
- Chuẩn hóa tối thiểu và chunking bằng fixture có expected output cụ thể.
- Hợp nhất thứ hạng keyword/vector bằng RRF và giới hạn Top K.
- Citation builder không nhận chunk ngoài quyền.

Không dùng tiêu chí mơ hồ như “không mất quá nhiều nội dung”; fixture phải có expected heading, page, content/hash cụ thể.

### 2.2 Integration test

- API với MongoDB test database và storage tạm thời.
- Upload → PENDING → PROCESSING → READY.
- Upload lỗi → FAILED; retry không tạo chunk trùng.
- CRUD user/department/category/document/relation với 401/403/404/409.
- Keyword/vector/hybrid search có access filter.
- Gemini được mock ở test thông thường với response/timeout/error xác định; adapter embedding/OCR/generation kiểm tra contract mà không gửi dữ liệu thật. Kiểm tra live chỉ dùng câu thử vô hại.
- Xóa document xử lý chunk, relation và file.

### 2.3 End-to-end

Tối thiểu ba luồng:

1. Admin tạo user/phòng ban, upload tài liệu, chờ READY, tạo relation; User đúng phòng tìm và mở được.
2. User phòng khác không thấy tài liệu ở mọi bề mặt, kể cả relation và RAG.
3. User hỏi câu có nguồn, nhận câu trả lời và mở trích dẫn; câu không có nguồn trả `NO_CONTEXT`.

### 2.4 Contract test

- Validate OpenAPI.
- Test endpoint chính khớp status code và schema response.
- Kiểm tra mọi operation bảo vệ có `bearerAuth` và response lỗi chuẩn.

### 2.5 Security test

Theo danh sách trong `SECURITY_RULES.md`, tập trung IDOR, upload, quyền vector search, citation leak, JWT bị thu hồi và prompt injection.

## 3. Dữ liệu kiểm thử

- Unit fixture nhỏ, nằm trong repository và không phụ thuộc mạng.
- Integration dùng database riêng, reset giữa test suite.
- Demo dùng manifest trong `data/demo` và script seed idempotent.
- File `.doc` gốc không được upload trực tiếp; test conversion dùng bản DOCX/PDF đã kiểm tra.

## 4. Đánh giá retrieval

Mỗi câu hỏi `VERIFIED` phải có:

- Document/chunk liên quan đã xác nhận.
- Câu hỏi có đáp án hoặc `NO_ANSWER` rõ ràng.
- Department/access context.

Chỉ số:

- Recall@5: tỷ lệ câu có ít nhất một chunk đúng trong Top 5.
- MRR@10: vị trí của chunk đúng đầu tiên.
- Zero-result rate.
- Unauthorized retrieval count: bắt buộc bằng 0.

Mục tiêu khởi đầu cho Demo: Recall@5 ≥ 0,80 trên bộ câu hỏi verified; nếu không đạt, ghi cấu hình và phân tích, không chỉnh ground truth để làm đẹp kết quả.

## 5. Đánh giá câu trả lời RAG

- Citation validity: mọi citation trỏ tới document/chunk tồn tại và người dùng có quyền; bắt buộc 100%.
- Groundedness: các mệnh đề chính được nguồn hỗ trợ; chấm thủ công theo rubric 0–2.
- Answer relevance: trả lời đúng trọng tâm; rubric 0–2.
- No-context behavior: 100% câu `NO_ANSWER` không được bịa nội dung.
- Ghi model, embedding model, Top K, candidate K, prompt version và thời điểm chạy.

## 6. Hiệu năng

Trong môi trường thử nghiệm được mô tả rõ:

- API thông thường: p95 ≤ 2 giây với 50 người dùng đồng thời.
- Search: p95 ≤ 3 giây với tối đa 100.000 chunk.
- RAG: p95 ≤ 15 giây hoặc lỗi được kiểm soát; phụ thuộc Gemini embedding/generation và Atlas retrieval.
- Upload API trả Document/PENDING trong ≤ 3 giây.
- PDF text-based tối đa 100 trang đạt READY theo mục tiêu ≤ 5 phút trong cấu hình demo đã ghi nhận.

## 7. Quality gate mỗi feature

```bash
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run build
```

Feature không `DONE` nếu:

- Có test thất bại hoặc test bị skip không có lý do.
- Thiếu negative/authorization test.
- API hoặc Data Model đã đổi nhưng tài liệu chưa cập nhật.
- Có finding Critical/High chưa xử lý.

## 8. Báo cáo test

Mỗi lượt review ghi commit, môi trường, lệnh, kết quả, finding, cấu hình model và known limitation. Không chỉ ghi “test pass”.
