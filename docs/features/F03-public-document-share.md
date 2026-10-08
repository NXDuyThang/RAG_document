# F03.2 — Chia sẻ tài liệu

## Mục tiêu

Người dùng có thể sao chép URL nội bộ vẫn áp dụng JWT/ACL và phát hành URL public read-only cho tài liệu `READY` mà họ đang có quyền đọc. Admin có thể quản lý mọi liên kết.

## Quy tắc

- Internal URL `/documents/{documentId}` yêu cầu đăng nhập. Login chỉ nhận `returnTo` là path cùng origin thuộc allowlist và quay lại đúng pathname/query/hash.
- Public URL `/s/{shortCode}` dùng short code ngẫu nhiên 144-bit, URL-safe, không chứa document ID/JWT/storage ID. `short_code` cần được lưu để Admin xem/copy lại; `token_hash` SHA-256 vẫn được giữ để tương thích link cũ.
- Mỗi document có tối đa một share active. Gửi lại cấu hình cập nhật chính record/link đó, không tự sinh link mới.
- User chỉ cấu hình/thu hồi share do chính mình tạo. Nếu tài liệu đã có share do tài khoản khác tạo, User được sao chép URL hiện hành nhưng không được đổi cấu hình hoặc thu hồi; Admin vẫn quản lý được mọi share.
- Share có `allow_download`, `allow_original_view`, `allow_audio`, `allow_audio_download`, `expires_at`, `revoked_at`. Backend kiểm tra lại share và document `READY`, chưa xóa ở mọi request. Grant audio mới mặc định false; quyền xem bản gốc của link cũ kế thừa allow_download.
- Danh sách quản lý chỉ hiển thị thao tác sao chép và `Ngừng chia sẻ` cho share `ACTIVE`; share `EXPIRED`, `REVOKED` hoặc có document không khả dụng không còn thao tác.
- Download public chỉ hoạt động khi `allow_download=true`; ẩn nút phía frontend không thay thế kiểm tra backend.
- Public DTO không trả document ID, ACL, storage key, checksum hoặc media nội bộ. Relation chỉ trả metadata target khi target có public share còn hiệu lực; target private chỉ trả trạng thái yêu cầu đăng nhập.
- Public route đặt `no-store`, `noindex`, `no-referrer`; không dùng Admin layout và không có CRUD/RAG/debug.
- Theo yêu cầu mới nhất ngày 2026-10-07, public viewer có ba tab `Thông tin`, `Nội dung`, `Bản gốc`. Danh sách liên kết nằm dưới mô tả trong `Thông tin`. Tab `Nội dung` có nút `Âm thanh` (chỉ khi share bật grant và có DocumentAudio hiện tại READY) và `Tóm tắt` (trừ khi DISABLED) để mở panel phía trên văn bản; mặc định đóng, mở một panel tại một thời điểm, bấm lại hoặc `Đóng` để ẩn. Rời tab Nội dung đóng panel và dừng player. Player phát playlist đã lưu, không gọi Web Speech/TTS khi Play. `Bản gốc` dùng allow_original_view với PDF hoặc Office rendition.
- Lỗi public được phân biệt: `NOT_FOUND`, `EXPIRED`, `REVOKED`, `DOCUMENT_ARCHIVED`.
- Theo yêu cầu mới nhất ngày 2026-10-08, tiêu đề tài liệu căn giữa header ngang với Hệ thống Tài liệu, loại tệp đứng ngay trước tiêu đề. Nhãn Chế độ chỉ đọc nằm tại vị trí tiêu đề cũ trong card, nút Tải bản gốc nằm bên phải cùng hàng với nhãn và chỉ xuất hiện khi allow_download=true. Trên màn hình hẹp, nhóm loại tệp/tiêu đề xuống hàng riêng và vẫn căn giữa; hàng tab có thể cuộn ngang.
- Header không hiển thị dòng mô tả hoặc câu mặc định “Tài liệu được chia sẻ ở chế độ chỉ đọc”; mô tả vẫn nằm trong tab Thông tin. Thương hiệu Hệ thống Tài liệu dùng cùng lớp landing-brand, font và icon document động 22px như trang chủ (hover/focus, tôn trọng reduced motion); chữ dùng màu tối phù hợp nền sáng của trang chia sẻ.

## API

- `GET /documents/{documentId}/public-share`: trạng thái, quyền quản lý và cấu hình/link hiện hành cho tài khoản có quyền đọc tài liệu.
- `GET /document-shares`: User chỉ đọc các liên kết do mình tạo; Admin đọc tối đa 200 liên kết mới nhất toàn hệ thống kèm tên tài khoản tạo liên kết.
- `POST /documents/{documentId}/public-share`: tạo hoặc cập nhật idempotent `{ allow_download?, allow_original_view?, allow_audio?, allow_audio_download?, expires_at? }`.
- `DELETE /documents/{documentId}/public-share`: thu hồi idempotent.
- `GET /public/documents/{shareToken}`: metadata an toàn (gồm kích thước tệp và tóm tắt AI), raw text và relation đã lọc, không yêu cầu JWT.
- `GET /public/documents/{shareToken}/media/{mediaRef}`: ảnh dùng trong structured content, luôn kiểm tra share trước khi đọc private storage.
- `GET /public/documents/{shareToken}/download`: tải bản gốc sau khi kiểm tra share grant.
- `GET /public/documents/{shareToken}/original`: PDF gốc/Office rendition theo grant xem bản gốc riêng.
- `GET /public/documents/{shareToken}/audio/{audioId}/sections/{sectionIndex}`: nghe Audio đã lưu; `?download=1` yêu cầu grant tải Audio riêng.

## Kiểm thử bắt buộc

- Login return URL đúng và chống open redirect.
- User tạo share cho tài liệu `READY` trong ACL, cập nhật/thu hồi share của chính mình; Admin quản lý mọi share. User không đọc được tài liệu nhận 404, anonymous nhận 401 và User không được sửa share của tài khoản khác.
- Link ổn định khi cập nhật; revoke/expire có hiệu lực ở request kế tiếp.
- `allow_download=false` bị chặn trực tiếp ở API; `true` tải được.
- Public relation không lộ title/code/summary/note của target private; target có share hợp lệ mới được trả metadata và short code.
- Public viewer không dựng danh sách relation ở cuối nội dung; giữ inline preview, đặt danh sách ở tab Thông tin. Target private không lộ metadata; chỉ có thông báo chung và nút đăng nhập.
- Public viewer không mở bản gốc khi allow_original_view=false, không tải khi allow_download=false; nút Âm thanh trong Nội dung chỉ có khi allow_audio=true và phiên bản Audio READY hiện tại. Kiểm tra đóng/mở/chuyển panel Âm thanh và Tóm tắt, rời tab dừng audio. Người quản lý tạo bản Audio trước khi cấp grant nghe/tải; public chỉ phát file đã lưu, không gọi engine TTS.
- Theo xác nhận Audio Version (ADR-028), chỉ ADMIN được thay đổi allow_audio/allow_audio_download. USER quản lý share của mình có thể giữ nguyên grant Audio do Admin đã cấp khi sửa quyền bản gốc/expiry, nhưng không tự cấp hoặc thay đổi quyền Audio.
