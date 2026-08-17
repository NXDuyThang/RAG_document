# F09 — Dữ liệu, seed và kịch bản demo

## 1. Mục tiêu

Tạo bộ seed lặp lại được và ba kịch bản chứng minh Demo 1 hoạt động bằng dữ liệu VIMARU đã được người triển khai tải, chuyển đổi và xác minh hợp lệ.

## 2. Phụ thuộc

F03–F08. Dùng toàn bộ manifest trong `data/demo/` và hướng dẫn `DEMO_DATASET.md`.

## 3. Đầu vào

- `documents.csv`: đúng 25 hàng và tệp tương ứng trong `data/demo/files/ingest`.
- `document_relations.csv`: 15 quan hệ đã kiểm tra nguồn.
- `permission_matrix.csv`: test quyền.
- `rag_questions.csv`: chỉ câu hỏi `VERIFIED` được tính metric.
- `<dataset_id>.provenance.json` cho từng tệp, theo schema của `provenance.example.json`.
- Biến môi trường cho password seed; không lưu password trong repository.

Seed strict phải dừng trước khi ghi nếu có hàng document chưa `VERIFIED`, thiếu checksum/tệp, MIME không khớp, quan hệ chưa verified hoặc mã tham chiếu không tồn tại.

## 4. Dữ liệu hệ thống

Tạo idempotent theo `code`/`username`:

- phòng ban `TCHC`, `PDT`, `CTSV`, `KHCN` và phòng `ADMIN` nếu model cần;
- danh mục `QUY_TRINH`, `BIEU_MAU`;
- `admin` role ADMIN;
- `user_tchc`, `user_pdt`, `user_ctsv`, `user_khcn` role USER đúng phòng;
- `locked_user` role USER, trạng thái LOCKED;
- 25 document từ manifest và 15 relation đã xác minh.

Không dùng tài khoản `manager_all` vì Demo 1 chỉ có hai role ADMIN/USER và không có quy tắc “quản lý xem mọi phòng ban”. Nếu cần, phải bổ sung nghiệp vụ quyền chính thức.

## 5. Cách seed

- `npm run seed:demo -- --validate`: chỉ validate CSV, tệp, checksum và tham chiếu; không ghi DB.
- `npm run seed:demo -- --strict`: upsert metadata, upload/đăng ký tệp qua service nghiệp vụ, chờ processing và tạo relations sau khi document READY.
- Không gọi thẳng collection theo cách bỏ qua validation/quyền/trạng thái của service, trừ phần bootstrap user đầu tiên đã được cô lập và audit.
- Chạy lần hai không tăng số user/document/relation/chunk.
- Không tự crawl mạng trong seed; việc tải nguồn là bước có kiểm soát riêng.

## 6. Kịch bản demo

### Kịch bản A — Liên kết tài liệu

1. Đăng nhập `user_pdt`.
2. Mở `QT.PDT.02`.
3. Xem danh sách biểu mẫu liên quan.
4. Nhấn `BM.01-QT.PDT.02` và mở chi tiết/tải tệp.
5. Chứng minh đây là liên kết toàn tài liệu, không phải liên kết một đoạn.

### Kịch bản B — Quyền xuyên suốt

1. `user_tchc` tìm tài liệu cùng phòng và PUBLIC thành công.
2. Thử mở/tìm document DEPARTMENT của PDT và nhận không có kết quả/404.
3. Admin xem được toàn bộ.
4. `locked_user` không đăng nhập được.

### Kịch bản C — Search và RAG

1. Chọn câu hỏi `VERIFIED` phù hợp user hiện tại.
2. Xem kết quả hybrid và nguồn.
3. Hỏi RAG, nhận answer cùng citation mở được.
4. Hỏi câu ngoài corpus đã verified là no-answer; nhận `NO_CONTEXT`.
5. Gửi feedback và xem lịch sử.

## 7. Kiểm thử dữ liệu

- CSV parse UTF-8 và đủ cột; ID/code unique; sidecar JSON parse được và khớp `dataset_id`.
- SHA-256 khớp tệp, filename không traversal, MIME/magic bytes hợp lệ.
- Parent code và relation endpoints đều tồn tại.
- Không self-link, duplicate hoặc chu trình REPLACES.
- Mỗi phòng có PUBLIC/DEPARTMENT/RESTRICTED theo tiêu chí dataset.
- Chạy toàn bộ `permission_matrix.csv` thành test table-driven.
- RAG metrics chỉ tính hàng có expected answer/evidence đã verified.

## 8. Tiêu chí hoàn thành

- `--validate` và `--strict` đạt trên máy demo.
- 25 document READY, 15 relation hợp lệ, sáu tài khoản đúng trạng thái.
- Ba kịch bản chạy được từ repository sạch theo HANDOFF.
- Có báo cáo metric và danh sách câu hỏi chưa verified; không tuyên bố độ chính xác từ dữ liệu nháp.
- Không phát hành lại file nguồn nếu quyền phân phối chưa được xác minh.
