# F03.2 — Chia sẻ tài liệu

## Mục tiêu

Người dùng có thể sao chép URL nội bộ vẫn áp dụng JWT/ACL và phát hành URL public read-only cho tài liệu `READY` mà họ đang có quyền đọc. Admin có thể quản lý mọi liên kết.

## Quy tắc

- Internal URL `/documents/{documentId}` yêu cầu đăng nhập. Login chỉ nhận `returnTo` là path cùng origin thuộc allowlist và quay lại đúng pathname/query/hash.
- Public URL `/s/{shortCode}` dùng short code ngẫu nhiên 144-bit, URL-safe, không chứa document ID/JWT/storage ID. `short_code` cần được lưu để Admin xem/copy lại; `token_hash` SHA-256 vẫn được giữ để tương thích link cũ.
- Mỗi document có tối đa một share active. Gửi lại cấu hình cập nhật chính record/link đó, không tự sinh link mới.
- User chỉ cấu hình/thu hồi share do chính mình tạo. Nếu tài liệu đã có share do tài khoản khác tạo, User được sao chép URL hiện hành nhưng không được đổi cấu hình hoặc thu hồi; Admin vẫn quản lý được mọi share.
- Share có `allow_download`, `expires_at`, `revoked_at`. Backend kiểm tra lại share và document `READY`, chưa xóa ở mọi request.
- Download public chỉ hoạt động khi `allow_download=true`; ẩn nút phía frontend không thay thế kiểm tra backend.
- Public DTO không trả document ID, ACL, storage key, checksum hoặc media nội bộ. Relation chỉ trả metadata target khi target có public share còn hiệu lực; target private chỉ trả trạng thái yêu cầu đăng nhập.
- Public route đặt `no-store`, `noindex`, `no-referrer`; không dùng Admin layout và không có CRUD/RAG/debug.
- Lỗi public được phân biệt: `NOT_FOUND`, `EXPIRED`, `REVOKED`, `DOCUMENT_ARCHIVED`.

## API

- `GET /documents/{documentId}/public-share`: trạng thái, quyền quản lý và cấu hình/link hiện hành cho tài khoản có quyền đọc tài liệu.
- `GET /document-shares`: User chỉ đọc các liên kết do mình tạo; Admin đọc tối đa 200 liên kết mới nhất toàn hệ thống kèm tên tài khoản tạo liên kết.
- `POST /documents/{documentId}/public-share`: tạo hoặc cập nhật idempotent `{ allow_download, expires_at? }`.
- `DELETE /documents/{documentId}/public-share`: thu hồi idempotent.
- `GET /public/documents/{shareToken}`: metadata, raw text và relation đã lọc, không yêu cầu JWT.
- `GET /public/documents/{shareToken}/media/{mediaRef}`: ảnh dùng trong structured content, luôn kiểm tra share trước khi đọc private storage.
- `GET /public/documents/{shareToken}/download`: tải bản gốc sau khi kiểm tra share grant.

## Kiểm thử bắt buộc

- Login return URL đúng và chống open redirect.
- User tạo share cho tài liệu `READY` trong ACL, cập nhật/thu hồi share của chính mình; Admin quản lý mọi share. User không đọc được tài liệu nhận 404, anonymous nhận 401 và User không được sửa share của tài khoản khác.
- Link ổn định khi cập nhật; revoke/expire có hiệu lực ở request kế tiếp.
- `allow_download=false` bị chặn trực tiếp ở API; `true` tải được.
- Public relation không lộ title/code/summary/note của target private; target có share hợp lệ mới được trả metadata và short code.
- Public viewer không dựng danh sách relation ở cuối nội dung; relation chỉ xuất hiện inline khi cụm chữ khớp và tooltip chỉ hiện tên tài liệu đích.
