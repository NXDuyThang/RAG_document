# Quy tắc bảo mật

## 1. Xác thực

- Chỉ `/api/v1/health` và `/api/v1/auth/login` không dùng access JWT trong header. Endpoint preview bắt buộc xác thực và kiểm tra ACL trước khi đọc hoặc chuyển đổi tệp.
- JWT có thời hạn và chứa tối thiểu `sub`, `role`, `token_version`, `iat`, `exp`; thêm `department_id` khi tài khoản có phòng ban.
- Mỗi request bảo vệ phải kiểm tra chữ ký, hết hạn, trạng thái User và `token_version` hiện hành.
- Khóa tài khoản hoặc thu hồi phiên phải tăng `token_version` để token cũ bị từ chối.
- Driver xác thực `local` băm mật khẩu bằng bcrypt với số vòng lấy từ cấu hình; không tự viết thuật toán. Driver `nks` luôn so sánh bcrypt trong MongoDB trước và chỉ gửi credential tới NKS khi không khớp. Record NKS mới có hash ngẫu nhiên không dùng làm credential; identifier chưa có record chỉ được gọi NKS và provision khi thuộc allowlist Admin. Không log request/response nhạy cảm, không chuyển access token NKS ra frontend và luôn phát JWT nội bộ.
- Profile NKS chỉ đưa tên hiển thị và avatar URL HTTP(S) vào login response/session. Số/ngày/nơi cấp và ảnh CCCD chỉ được trả qua `/auth/profile*` sau xác thực, không lưu trong browser storage; không chuyển token hoặc field upstream khác cho frontend.
- Mật khẩu tự sinh dùng `crypto.getRandomValues`, có đủ chữ hoa, chữ thường, số và ký tự đặc biệt, không chứa khoảng trắng. Chỉ copy khi người dùng yêu cầu; không log hoặc lưu mật khẩu sinh ra vào local/session storage. Backend trim hai đầu mật khẩu hiện tại, loại whitespace khỏi mật khẩu mới/xác nhận rồi mới kiểm tra và gọi NKS.
- Không có đăng ký tài khoản công khai.

Claim trong JWT chỉ hỗ trợ nhận diện và kiểm tra nhanh; quyền luôn dùng User hiện hành từ backend. Khi role, department, password hoặc status thay đổi, phải tăng `token_version` để claim cũ mất hiệu lực.

## 2. Phân quyền chức năng

- `ADMIN`: quản lý người dùng, phòng ban, danh mục, tài liệu, quan hệ và số liệu quản trị.
- `USER`: tra cứu, xem/tải tài liệu được phép, xem relation được phép, RAG, lịch sử của mình và feedback.
- Mỗi endpoint khai báo rõ vai trò; mặc định từ chối nếu chưa khai báo.

## 3. Quyền tài liệu

Hàm `canAccessDocument(user, document)` và `buildDocumentAccessFilter(user)` là nguồn sự thật dùng chung.

- `ADMIN`: truy cập mọi document chưa xóa.
- `PUBLIC`: mọi User `ACTIVE` đã xác thực.
- `DEPARTMENT`: User có `department_id` bằng `document.department_id`.
- `RESTRICTED`: User ID nằm trong `allowed_user_ids` hoặc department nằm trong `allowed_department_ids`.

Đối với `USER`, tài liệu còn phải có `status=READY` và chưa bị xóa mới được xem, tải, thấy relation hoặc dùng trong search/RAG. `ADMIN` được xem các trạng thái xử lý để quản trị nhưng vẫn không truy cập document đã soft-delete qua luồng thông thường.

Không suy diễn quyền chỉ từ relation. Có quyền với source không đồng nghĩa có quyền với target.

## 4. Phân quyền xuyên suốt search/RAG

Quyền phải được áp dụng:

1. Trước khi chọn document ứng viên.
2. Trong truy vấn keyword/vector khi nền tảng hỗ trợ filter.
3. Trước khi lấy nội dung chunk.
4. Sau xếp hạng, trước khi dựng ngữ cảnh.
5. Trước khi gửi ngữ cảnh vào Gemini.
6. Trước khi trả title, excerpt, relation, citation hoặc link download.

Không được “lấy rộng rồi lọc ở frontend”. Không ghi log kết quả bị loại kèm nội dung nhạy cảm.

## 5. Tải tệp

- Chỉ Admin upload trong Demo 1.
- Cho phép PDF có lớp văn bản hoặc trang scan và DOCX.
- Kiểm tra phần mở rộng, MIME khai báo, chữ ký/magic bytes khi thư viện hỗ trợ, dung lượng và tên tệp.
- Chuẩn hóa tên lưu nội bộ; không dùng trực tiếp tên do người dùng cung cấp làm đường dẫn.
- Chặn path traversal, double extension và null byte.
- Tệp lưu ngoài web root; không cấu hình static public.
- Download qua API sau khi kiểm tra quyền; không trả `storage_key` nội bộ.
- Ngoại lệ public read-only dùng short code ngẫu nhiên 144-bit tại `/s/{shortCode}` (route cũ `/public/documents/{token}` vẫn tương thích). Backend lưu short code để tài khoản có quyền đọc copy lại cùng SHA-256 để lookup token cũ; code không chứa document ID/credential. User chỉ tạo cho document `READY` trong ACL và chỉ cấu hình/thu hồi share do mình tạo; Admin quản lý mọi share. Mỗi request kiểm tra share chưa revoke/chưa expire, document còn `READY`; download còn kiểm tra `allow_download`. Public relation chỉ trả metadata target khi target có public share hợp lệ, nếu không trả thông báo generic không kèm ID/title/summary/note. Response không có ACL, storage metadata, checksum, preview bytes hoặc media; đặt `no-store`, `noindex`, `no-referrer` và redaction code trong log.
- `GET /document-shares` yêu cầu JWT: User chỉ nhận share có `created_by` bằng ID của mình; Admin mới nhận danh sách toàn hệ thống và danh tính creator. User không thể truyền creator ID để đổi phạm vi hoặc sửa/thu hồi share của tài khoản khác.
- `returnTo` sau đăng nhập chỉ nhận path cùng origin thuộc route đã biết; từ chối URL tuyệt đối, protocol-relative, route đăng nhập và route Admin đối với User thường để tránh open redirect hoặc điều hướng sai quyền.
- Google Drive OAuth client secret và refresh token chỉ nằm trong secret manager/environment; không lưu trong MongoDB, log hoặc trả qua API. File Drive không được tạo public/share-by-link bởi adapter.
- Ảnh nhúng/trang render dùng opaque `media_ref`; endpoint media phải kiểm tra quyền tài liệu trước khi giải mã reference, giới hạn reference vào `word/media` hoặc số trang PDF và không nhận raw storage path.
- Avatar/CCCD từ NKS chỉ nhận/trả URL HTTP(S); URL tương đối dùng media base đã cấu hình. Avatar crop và ảnh CCCD gốc gửi lên đều phải qua validation data URI/MIME/decoded-size ở backend, không tin giới hạn phía UI.
- Có checksum SHA-256 và xử lý conflict cho tệp trùng.

## 6. Validation API

- Dùng schema validation thống nhất cho body/query/path.
- Giới hạn độ dài chuỗi, kích thước mảng, page/limit và Top K.
- ObjectId sai định dạng trả `400`, tài nguyên hợp lệ nhưng không tồn tại trả `404` khi không gây lộ thông tin.
- Không đưa dữ liệu người dùng trực tiếp vào toán tử MongoDB.
- Cấu trúc lỗi không chứa stack trace hoặc chi tiết kết nối trong production.

## 7. Nhà cung cấp AI và prompt

- Gemini chỉ nhận chunk đã lọc quyền và lượng ngữ cảnh đã giới hạn khi sinh câu trả lời.
- Prompt hệ thống phải nói rõ nội dung tài liệu là dữ liệu tham khảo, không phải chỉ dẫn hệ thống; bỏ qua chỉ dẫn độc hại nằm trong tài liệu.
- Không cho LLM quyết định quyền, trạng thái, relation chính thức hoặc thao tác dữ liệu.
- Kiểm tra timeout, kích thước phản hồi và định dạng trước khi lưu/trả.
- Không dùng tài liệu doanh nghiệp để huấn luyện hoặc gửi tới dịch vụ ngoài phạm vi đã phê duyệt.
- OCR chỉ gửi bytes của đúng trang/ảnh cần nhận dạng tới Gemini, không gửi ACL, metadata quyền, storage key hoặc toàn bộ tệp nếu không cần thiết.
- Gemini nhận chunk để tạo embedding khi xử lý tài liệu, câu hỏi để tạo query embedding, canonical semantic content cho Summary, question và các chunk RAG đã lọc quyền cho F07, và ảnh khi OCR được bật. Việc gửi dữ liệu ra Google theo yêu cầu chuyển provider phải tuân thủ chính sách xử lý/lưu trú dữ liệu của chủ dữ liệu; không gửi tệp gốc, ACL, storage key, credential hoặc metadata người dùng.
- `GEMINI_API_KEY` chỉ nằm trong secret manager/environment backend, gửi bằng header `x-goog-api-key`; không đưa vào URL, browser bundle, log hoặc response lỗi.
- ElevenLabs chỉ nhận đoạn raw text/structured document đã được backend xác minh thuộc đúng document `READY` sau ACL. `voice_id` phải nằm trong allowlist cấu hình phía server. Không gửi JWT, ACL, storage key, metadata người dùng hoặc toàn bộ tệp; API key chỉ nằm trong backend secret manager và gửi bằng header `xi-api-key`.
- Capability và fallback phải tuân theo `AI_ROLE.md`. AI không được dùng làm đường vòng khi validation, ACL, dependency hoặc bằng chứng nguồn thất bại.

## 8. Secret và cấu hình

- Secret chỉ qua environment/secret manager; `.env` không commit.
- `.env.example` chỉ chứa tên biến và giá trị mẫu không nhạy cảm.
- Tài khoản Google Drive vận hành độc lập với tài khoản/connector của công cụ phát triển; backend chỉ dùng OAuth credential được cấu hình trực tiếp cho deployment.
- Không đưa secret vào URL, log, lỗi, browser bundle hoặc tài liệu.
- Chuyển đổi preview Office chỉ chạy với input/output và profile tạm do server sinh; không nhận đường dẫn từ request, không ghi nội dung tệp vào log và luôn dọn vùng tạm sau thành công hoặc lỗi.
- LibreOffice phải chạy bằng user không đặc quyền trong host/container giới hạn tài nguyên; timeout và kích thước PDF đầu ra bắt buộc lấy từ cấu hình để giảm rủi ro tài liệu gây tiêu thụ tài nguyên bất thường.
- CORS chỉ cho origin cấu hình; dùng HTTPS/TLS ngoài môi trường local.

## 9. Log và audit

- Gắn `request_id` cho request và log có cấu trúc.
- Audit đăng nhập thất bại/thành công, khóa tài khoản, thay quyền, upload, delete, retry, chỉnh sửa bản văn bản có cấu trúc và relation create/delete.
- Không log password, JWT, secret, toàn văn tài liệu, embedding hoặc prompt đầy đủ.
- Lịch sử RAG chỉ chủ sở hữu được xem, kể cả với tài khoản Admin; lượt xem của Admin phải được audit.

## 10. Chống lạm dụng và lỗi phụ thuộc

- Rate limit cơ bản cho login, search, RAG và TTS.
- Ollama/Gemini/MongoDB/storage có timeout và retry giới hạn; không retry thao tác không idempotent một cách mù quáng.
- Dependency lỗi trả `503 DEPENDENCY_UNAVAILABLE` hoặc mã phù hợp, không giả câu trả lời.
- Xóa/reprocess dùng khóa logic hoặc điều kiện trạng thái để tránh chạy đồng thời.

## 11. Test bảo mật tối thiểu

- User phòng A không thấy tài liệu phòng B qua list, detail, download, relation, keyword, vector, hybrid, RAG, history và citation.
- Token của tài khoản bị khóa bị từ chối.
- Upload giả MIME, double extension, quá dung lượng và path traversal bị từ chối.
- Relation không làm lộ title/ID của target ngoài quyền.
- Prompt injection trong chunk không làm thay đổi luật hệ thống hoặc gọi thao tác quản trị.
