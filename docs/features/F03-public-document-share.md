# F03.2 — Chia sẻ tài liệu

## Chỉnh sửa liên kết đang hoạt động trong màn quản lý Admin

Mỗi hàng **Đang hoạt động** tại `/admin/shares` có nút **Chỉnh sửa**. Hộp thoại tải cấu hình hiện tại, cho Admin đổi quyền tải bản gốc, quyền nghe và tải bản âm thanh khi khả dụng, và thời hạn. Lưu yêu cầu xác nhận công khai và giữ URL của liên kết. Nếu không chọn thời hạn khác, giữ nguyên mốc hết hạn đang có.

Yêu cầu cập nhật từ danh sách gửi `expected_share_id` cùng `expected_updated_at`. Backend chỉ cập nhật liên kết đã mở khi nó còn hiệu lực. Liên kết đã hết hạn, bị thu hồi, bị thay thế hoặc cần duyệt lại trả 409 để Admin kiểm tra lại danh sách.

## Chính sách hiện hành — ADR-060, 2026-12-06

**Thay các mô tả cho User tạo/quản lý/copy public URL ở phần lịch sử bên dưới.** USER chỉ link nội bộ cần đăng nhập/quyền; API public-share và document-shares chỉ ADMIN. Admin chọn Người có liên kết, xem cảnh báo tài liệu hạn chế/phòng ban và tick xác nhận công khai trước mỗi lần publish/update. POST strict approve_publication=true; không nhận publication stamp từ client.

Stamp policy_version1 gắn approver ACTIVE/ADMIN/token_version và fingerprint nguồn ACL/versions/hash/updated_at/title. Các anonymous endpoints kiểm cả trước/sau I/O. Legacy thiếu stamp hoặc nguồn/người duyệt thay đổi bị410 SHARE_APPROVAL_REQUIRED; nguồn khôngREADY/xóa404, hết hạn/thu hồi410 như cũ. Không trả nguồn/chunks/images/audio/tệp khi chặn. Public relations chỉ expose target đã được duyệt hợp lệ, còn lại placeholder yêu cầu đăng nhập. Source original vẫn403 nếu share hợp lệ, không bật lại viewer.

GET status trả document_updated_at/document_access_level của nguồn hiện hành. POST cần expected_updated_at khớp snapshot Admin đã xem; nguồn đổi409 thì UI tải lại trạng thái và bỏ tick xác nhận, không tự publish lại. Lỗi lưu cũng bỏ tick để Admin xác nhận lại có chủ đích.

Admin status có approval_required và short_code=null khi cần duyệt lại. List tối đa200record mới nhất thêm APPROVAL_REQUIRED, không copyURL statekhácACTIVE; Admin có thể thu hồi link cần duyệt hoặc expired. Duyệt lại/expired/legacy CAS revoke cũ rồi tạo URL mới; không auto migrate/approve. Link hợp lệ cập nhật settings giữcode; query/body/params strict và grant tách biệt. User /shares chuyển hướng dẫn chia sẻ nội bộ, không gọi API public management; source dialog User tắt Người có liên kết.

Trang Chia sẻ nội bộ dùng danh sách tài liệu `READY` trong quyền với `search_by=title_or_code`. Có thể tìm theo một phần mã hoặc tên. Tên khớp cả khi thiếu dấu tiếng Việt và cả hai trường đều không phân biệt hoa thường. Kết quả và tổng số tài liệu cùng áp dụng quyền đọc trước khi phân trang.

### Tắt xem bản gốc — ADR-049, 2026-12-03

Public viewer không có tab Bản gốc và không gọi original endpoint; nút Tải bản gốc hiển thị độc lập khi allow_download=true. allow_original_view trong request cũ bị bỏ qua, lưu và trả false. GET original trả 403 ORIGINAL_NOT_ALLOWED cho share hợp lệ kể cả grant cũ true; token sai/không tìm thấy/hết hạn/thu hồi giữ response hiện có. Không đọc tệp hoặc gọi converter. Không thay quyền text/summary/audio/relations.

## Đồng bộ AI Knowledge Hub — 2026-12-03

- Header public dùng KnowledgeHubBrand/KnowledgeMark chung với logo trang chủ, thay tên “Hệ thống Tài liệu” bằng AI Knowledge Hub. Footer, browser title, kiểu chữ và các thành phần read-only/tabs/error/loading cùng nhận diện, theme sáng/tối theo token hiện có. Thẻ tài liệu có title trái, nhãn định dạng/chế độ xem và mã/version dễ đọc; không đổi nội dung gốc hoặc structured renderer.
- Có skip link tới nội dung chính; brand là link trang chủ, SVG trang trí ẩn khỏi screen reader. Hai URL public có metadata chung về tên, noindex/nofollow/nocache/no-referrer; không đưa token/tên tài liệu riêng vào metadata. Mobile giữ brand/theme và không ép tràn ngang.
- Không đổi API/DB/ACL/grants hoặc cấp thêm thao tác. Logo hiện ở loading và expired/revoked/notfound như khi tài liệu sẵn sàng. Không dùng WorkspaceLayout/AccountIdentity hoặc gọi API xác thực ở viewer public. Trang chủ chỉ thay local SVG bằng shared KnowledgeMark với cùng artwork, không thay thiết kế trang chủ.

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
- Popup `Người có liên kết` có nút `Chọn tất cả` trong nhóm quyền khi được phép chỉnh sửa. Bật xem/tải bản gốc; chỉ bật nghe/tải âm thanh khi có quyền quản lý Audio và phiên bản Audio hiện tại READY. Không thay đổi hạn dùng, không tự lưu hoặc tạo link; nút bị vô hiệu khi đang lưu hoặc mọi quyền khả dụng đã được chọn. Không thay đổi quyền Audio do Admin cấp khi người thao tác không có quyền quản lý Audio.
- Public DTO không trả document ID, ACL, storage key, checksum hoặc media nội bộ. Relation chỉ trả metadata target khi target có public share còn hiệu lực; target private chỉ trả trạng thái yêu cầu đăng nhập.
- Public route đặt `no-store`, `noindex`, `no-referrer`; không dùng Admin layout và không có CRUD/RAG/debug.
- Theo yêu cầu mới nhất ngày 2026-10-07, public viewer có ba tab `Thông tin`, `Nội dung`, `Bản gốc`. Danh sách liên kết nằm dưới mô tả trong `Thông tin`. Tab `Nội dung` có nút `Âm thanh` (chỉ khi share bật grant và có DocumentAudio hiện tại READY) và `Tóm tắt` (trừ khi DISABLED) để mở panel phía trên văn bản; mặc định đóng, mở một panel tại một thời điểm, bấm lại hoặc `Đóng` để ẩn. Rời tab Nội dung đóng panel và dừng player. Player phát playlist đã lưu, không gọi Web Speech/TTS khi Play. `Bản gốc` dùng allow_original_view với PDF hoặc Office rendition.
- Lỗi public được phân biệt: `NOT_FOUND`, `EXPIRED`, `REVOKED`, `DOCUMENT_ARCHIVED`.
- Theo yêu cầu ngày 2026-10-22, tiêu đề nằm trong hàng đầu card cùng nhãn Chế độ chỉ đọc; nhãn ở trái, tiêu đề ở giữa, định dạng tệp ở phải. Định dạng không có nền, dùng cùng màu chữ theo theme, cỡ chữ và line-height với nhãn Chế độ chỉ đọc (chữ sáng trong chế độ tối). Dưới 600px, nhãn và định dạng giữ chung hàng, tiêu đề xuống hàng riêng để đọc đủ nội dung. Nút Tải bản gốc nằm trong tab Bản gốc, phía trên vùng xem trước và chỉ xuất hiện khi allow_download=true. Tab mở được khi có quyền xem hoặc tải; nếu chỉ được tải, không mount viewer hay gọi endpoint xem trước. Quyền xem của link cũ vẫn kế thừa allow_download khi thiếu allow_original_view. Hàng tab có thể cuộn ngang.
- Header không hiển thị dòng mô tả hoặc câu mặc định “Tài liệu được chia sẻ ở chế độ chỉ đọc”; mô tả vẫn nằm trong tab Thông tin. Thương hiệu Hệ thống Tài liệu dùng cùng lớp landing-brand, font và icon document động 22px như trang chủ (hover/focus, tôn trọng reduced motion); chữ dùng màu tối phù hợp nền sáng của trang chia sẻ.

- Trang tài liệu chia sẻ có nút chuyển Sáng/Tối ở góc phải header, dùng chung ThemeControl và lưu lựa chọn giao diện trên trình duyệt; vẫn dùng được khi đang tải hoặc liên kết lỗi, không yêu cầu đăng nhập. Nút cùng hàng thương hiệu trên cả desktop và điện thoại; tiêu đề tài liệu nằm trong card. Giao diện xung quanh đổi màu; bản gốc/PDF và trang giấy structured giữ hình thức nguồn.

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
## Kiểm chứng chia sẻ tài liệu cá nhân/phòng ban — 2026-12-06

Đã xác nhận bằng integration matrix PUBLIC/DEPARTMENT/RESTRICTED: tài khoản ACTIVE có quyền đọc nguồn READY đều có thể tạo public link, không có điều kiện access_level=PUBLIC. Link công khai còn hiệu lực cho người không đăng nhập xem nội dung; download vẫn cần grant riêng. User không đọc được nguồn không tạo link được; thu hồi/hết hạn/nguồn khôngREADY áp dụng như cũ. Liên kết “chỉ người trong hệ thống” vẫn yêu cầu JWT/ACL. Đây là ghi nhận chính sách hiện hành theo yêu cầu kiểm tra, không thay chính sách hoặc tự thu hồi link thật.
