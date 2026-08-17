# Bộ dữ liệu Demo 1

## 1. Mục tiêu

Bộ dữ liệu dùng để kiểm thử quản lý tài liệu, quyền truy cập, liên kết toàn tài liệu, tìm kiếm và RAG. Nguồn thử nghiệm là các quy trình và biểu mẫu công khai trên Hệ thống quản lý văn bản của Trường Đại học Hàng hải Việt Nam (VIMARU).

Dữ liệu chỉ phục vụ demo kỹ thuật. Hệ thống không được mô tả toàn bộ tài liệu này là “văn bản pháp luật”, không suy diễn hiệu lực pháp lý và không coi nội dung là quy định nội bộ của doanh nghiệp triển khai.

## 2. Thành phần bắt buộc

- 25 tài liệu thuộc bốn nhóm TCHC, PDT, CTSV và KHCN.
- Ít nhất 15 quan hệ từ quy trình tới biểu mẫu đi kèm.
- Sáu tài khoản kiểm thử: một Admin, bốn User theo phòng ban và một User bị khóa.
- Ma trận quyền với cả trường hợp được phép và bị từ chối.
- Tập câu hỏi RAG chỉ được chuyển sang trạng thái `VERIFIED` sau khi người kiểm thử đọc bản nguồn và ghi nhận bằng chứng.

Manifest chuẩn nằm trong `data/demo/`. Các giá trị chưa xác minh phải giữ `PENDING_DOWNLOAD` hoặc `UNVERIFIED`; tuyệt đối không tự điền câu trả lời dự kiến như thể đã kiểm chứng.

## 3. Quy trình thu thập

1. Truy cập URL trang nguồn trong `documents.csv`.
2. Tải tệp đính kèm bằng thao tác thủ công hợp lệ; không vượt cơ chế chặn truy cập của trang.
3. Ghi đúng tên tệp gốc, URL tải trực tiếp nếu được công khai, thời điểm tải và SHA-256.
4. Lưu bản gốc vào kho lưu trữ kiểm chứng, không đưa bản gốc `.doc` vào pipeline Demo 1.
5. Nếu tệp là `.doc`, tạo bản sao DOCX hoặc PDF bằng LibreOffice; ghi công cụ, phiên bản, thời điểm và checksum bản chuyển đổi.
6. Mở bản chuyển đổi để đối chiếu số trang, tiêu đề, bảng biểu và ký tự tiếng Việt với bản gốc.
7. Tạo sidecar `<dataset_id>.provenance.json` từ `data/demo/provenance.example.json`, ghi URL tải, checksum, công cụ/phiên bản chuyển đổi và người kiểm tra.
8. Cập nhật `verification_status=VERIFIED` rồi mới seed vào hệ thống.

## 4. Làm sạch nội dung

Vì tài liệu đã được ban hành, làm sạch phải tối thiểu và có thể truy vết:

- chuẩn hóa Unicode về NFC để các chuỗi tiếng Việt tương đương có cùng biểu diễn mã;
- loại khoảng trắng hoặc dòng trống do bộ trích xuất tạo ra;
- ghép dòng chỉ khi bộ trích xuất làm ngắt một câu giữa dòng và có quy tắc xác định;
- chỉ loại header/footer khi đã phát hiện lặp trên nhiều trang và vẫn giữ bản trích xuất thô;
- giữ nguyên số điều, số mục, tiêu đề, nội dung, bảng và thứ tự trang;
- lưu `page_from`, `page_to` hoặc vị trí tương đương cho mỗi đoạn.

Không sửa chính tả, không diễn giải, không tóm tắt và không “làm đẹp” câu chữ của tài liệu nguồn.

## 5. Cấu trúc thư mục dữ liệu thực tế

```text
data/demo/files/
├── original/   # bản tải về, chỉ dùng đối chiếu
└── ingest/     # DOCX/PDF đã xác minh để tải vào hệ thống
```

Không commit tệp có điều kiện phân phối không rõ ràng. Khi không thể kèm tệp, giữ manifest và hướng dẫn để người triển khai tự tải từ nguồn công khai.

## 6. Tiêu chí chấp nhận dữ liệu

- Đủ 25 hàng `VERIFIED` trong `documents.csv` trước buổi demo chính thức.
- Mọi tệp ingest mở được, đúng MIME, không có macro và có SHA-256.
- Mỗi tài liệu có sidecar provenance hợp lệ; checksum trong sidecar và CSV trùng nhau.
- Mọi mã tài liệu trong `document_relations.csv` tồn tại trong manifest.
- Không có quan hệ tự trỏ hoặc trùng cặp.
- Mỗi phòng ban có ít nhất một tài liệu `PUBLIC`, một `DEPARTMENT` và một `RESTRICTED`.
- Câu hỏi đánh giá có bằng chứng tài liệu/chunk và được người kiểm thử duyệt.
- Chạy seed hai lần không tạo bản ghi trùng.
