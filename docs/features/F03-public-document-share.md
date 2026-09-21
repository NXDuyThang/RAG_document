# F03.2 — Public document read-only

## Mục tiêu

Admin phát hành và thu hồi URL công khai riêng cho tài liệu `READY`; khách không cần đăng nhập chỉ xem nội dung read-only đã trích xuất.

## Quy tắc

- Không đổi nghĩa `access_level=PUBLIC` nội bộ.
- Token ngẫu nhiên 256-bit, URL-safe; MongoDB chỉ lưu SHA-256.
- Mỗi document có tối đa một share active; tạo trùng/concurrent trả `409`.
- Thu hồi idempotent và có hiệu lực ở request kế tiếp.
- Document bị xóa hoặc rời `READY` không còn đọc public được.
- Public DTO không chứa document ID, ACL, relation, storage key, checksum, tệp gốc, preview bytes hoặc media.
- Public route đặt `no-store`, `noindex`, `no-referrer` và không có chức năng download/RAG/search.

## API

- `GET /documents/{documentId}/public-share`: trạng thái cho Admin, không trả token.
- `POST /documents/{documentId}/public-share`: tạo token, chỉ trả token một lần.
- `DELETE /documents/{documentId}/public-share`: thu hồi.
- `GET /public/documents/{shareToken}`: metadata tối thiểu và raw text read-only, không yêu cầu JWT.

## Kiểm thử bắt buộc

- Admin tạo share cho document `READY` và khách đọc không cần đăng nhập.
- Token sai định dạng, chưa xác thực, User không đủ quyền và document không tồn tại.
- Document chưa `READY` và hai yêu cầu tạo đồng thời.
- Thu hồi, thu hồi lặp và URL mất hiệu lực ngay.
- Public response không lộ field nội bộ và không có endpoint tải tệp.
