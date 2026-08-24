# Manifest dữ liệu demo

Thư mục này chứa metadata và kỳ vọng kiểm thử, không chứa sẵn tài liệu có quyền phân phối chưa được xác minh.

## Các file

- `documents.csv`: danh sách 25 tài liệu cần thu thập.
- `document_relations.csv`: 15 liên kết quy trình–biểu mẫu.
- `permission_matrix.csv`: tài khoản và kỳ vọng quyền tổng quát.
- `rag_questions.csv`: câu hỏi nháp để chuyên gia xác minh trước khi dùng đánh giá.
- `provenance.example.json`: mẫu sidecar; tạo một bản `<dataset_id>.provenance.json` cho mỗi tệp đã tải/chuyển đổi.

## Quy tắc cập nhật

- Không đổi `dataset_id` sau khi đã seed.
- Điền `original_file_name`, `original_sha256`, `ingest_sha256` sau khi tải và đối chiếu.
- Sidecar provenance là nguồn chi tiết về URL tải, công cụ/phiên bản chuyển đổi và người kiểm tra; các checksum trùng tên trong CSV phải khớp sidecar.
- Chỉ dùng `VERIFIED` khi con người đã mở và so sánh bản nguồn.
- Không lưu mật khẩu thật trong CSV. Script seed đọc mật khẩu demo từ biến môi trường hoặc sinh tạm thời rồi in một lần.
- CSV dùng UTF-8, dấu phẩy làm phân cách và bao chuỗi có dấu phẩy bằng dấu nháy kép.

Chi tiết thu thập và chuyển đổi xem `docs/DEMO_DATASET.md`.
