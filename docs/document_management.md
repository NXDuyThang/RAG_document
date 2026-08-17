# Module: Quản lý và liên kết tài liệu

Tài liệu tổng quan này ánh xạ tới `docs/features/F03-document-management.md` và `docs/features/F05-document-relations.md`.

## Mục tiêu

- Quản lý vòng đời PDF/DOCX đã được đơn vị có thẩm quyền ban hành.
- Giữ nguyên tệp gốc; lưu metadata, checksum, quyền, phiên bản và trạng thái.
- Liên kết thủ công ở cấp toàn tài liệu.

## Phân chia feature

- F03: upload, metadata, storage, trạng thái, list/detail/download/update/delete/retry.
- F05: relation `REFERENCES`, `ATTACHMENT`, `REPLACES`, `RELATED` và hiển thị có kiểm tra quyền.

## Nguyên tắc

- Không gọi mặc định là tài liệu pháp luật; dữ liệu Đại học Hàng hải chỉ là dữ liệu thử.
- Không nhận `.doc` hoặc `.xls` trực tiếp trong Demo 1.
- Không có anchor tới câu/đoạn/trang trong relation.
- Không tạo relation chính thức bằng AI.
- Mọi thao tác quản trị được audit.

Chi tiết nằm trong đặc tả F03/F05, OpenAPI, Data Model và Security Rules.
