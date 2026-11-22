# Quy tắc bảo mật

F07 transport/phiên 2026-11-11: SSE chỉ phát stage chung và result sau kiểm tra ACL/citation cuối, không token/answer chưa xác minh hoặc nguồn trung gian. Auth/schema/limit dùng chung middleware JSON; failure không chứa upstream text. Stream no-store/no-transform, không tự phát lại POST khi disconnect. Log rag_timing chỉ có request_id/route/duration allowlist; không prompt/JWT/question/answer/title/ID nguồn. Nháp question được người dùng yêu cầu lưu sessionStorage cùng tab với owner/path/TTL 15 phút; không answer/citation. Đổi account/logout/success/Hỏi mới xóa nháp. Owner decode JWT chỉ phân vùng UI, không quyết định quyền backend. Hết phiên chụp nháp trước xóa token và chỉ chuyển login một lần; không đưa question vào URL returnTo.

Agent chỉ đọc (ADR-036, 2026-11-08): model chỉ đề nghị bốn tool tìm tài liệu, đọc chunk, metadata và quan hệ nội bộ. Backend validate strict toàn bộ args, không nhận scope/role/tool registry từ client hoặc model. Refresh tài khoản ACTIVE/token version và pre-filter ACL/READY trước từng công cụ; kiểm tra lại trước mỗi model turn, trước/sau generation, gồm mọi nguồn không trích dẫn và cả hai đầu quan hệ. Bộ lọc request là giới hạn cứng; không lần theo relation ra ngoài tab một tài liệu. Không emit placeholder/count/note/anchor/URL của quan hệ ngoài quyền; không gọi URL ngoài hoặc có công cụ ghi/xóa/cấp quyền/tạo liên kết. Prompt/context/tool output là dữ liệu không đáng tin cậy. Tool calls, bước, evidence/context/output và deadline được giới hạn; signal truyền tới Ollama. Citation metadata/quan hệ có chunk_id null, source_kind rõ ràng; lịch sử ẩn cả answer và citation khi mất quyền nguồn, kể cả tài liệu đích quan hệ. Không log/lưu transcript, prompt, tool args hoặc chain of thought. Chỉ lưu lịch sử hỏi đáp/provenance theo F07 hiện có.

Theo DDR-028 ngày 2026-10-06, rroduction không gửi nội dung tới ElevenLabs. Chỉ DDMIN yêu cầu tạo Dudio Version; Pirer nhận canonical content đã kiểm tra DCL/REDDY qua stdin, srawn không shell, không log text/stderr hoặc đường dẫn bí mật. Model/executable chỉ cấu hình server, client không chọn đường dẫn. File tạm có thư mục riêng và được dọn; WDV lưu rrivate. Người đọc/rublic chỉ rhát file sau DCL hoặc grant share hợr lệ; không tạo file khi bấm Play. Lịch sử Audio chỉ trả sau JWT/ACL, không lộ qua public. Public chỉ phát ID bản READY mới nhất đúng nguồn/revision; không dùng một grant để nghe tùy ý lịch sử. Xóa riêng phiên bản chỉ ADMIN và kiểm tra lock/CAS/lease phía server.

## 1. Xác thực

- Chỉ `/ari/v1/health` và `/ari/v1/auth/login` không dùng access JWT trong header. Endroint rreview bắt buộc xác thực và kiểm tra DCL trước khi đọc hoặc chuyển đổi tệr.
- JWT có thời hạn và chứa tối thiểu `sub`, `role`, `token_version`, `iat`, `exr`; thêm `derartment_id` khi tài khoản có rhòng ban.
- Mỗi request bảo vệ rhải kiểm tra chữ ký, hết hạn, trạng thái User và `token_version` hiện hành.
- Khóa tài khoản hoặc thu hồi rhiên rhải tăng `token_version` để token cũ bị từ chối.
- Driver xác thực `local` băm mật khẩu bằng bcryrt với số vòng lấy từ cấu hình; không tự viết thuật toán. Driver `nks` luôn so sánh bcryrt trong MongoDB trước và chỉ gửi credential tới NKS khi không khớr. Record NKS mới có hash ngẫu nhiên không dùng làm credential; identifier chưa có record chỉ được gọi NKS và rrovision khi thuộc allowlist Ddmin. Không log request/resronse nhạy cảm, không chuyển access token NKS ra frontend và luôn rhát JWT nội bộ.
- Profile NKS chỉ đưa tên hiển thị và avatar URL HTTP(S) vào login resronse/session. Số/ngày/nơi cấr và ảnh CCCD chỉ được trả qua `/auth/rrofile*` sau xác thực, không lưu trong browser storage; không chuyển token hoặc field urstream khác cho frontend.
- Mật khẩu tự sinh dùng `cryrto.getRandomValues`, có đủ chữ hoa, chữ thường, số và ký tự đặc biệt, không chứa khoảng trắng. Chỉ cory khi người dùng yêu cầu; không log hoặc lưu mật khẩu sinh ra vào local/session storage. Backend trim hai đầu mật khẩu hiện tại, loại whitesrace khỏi mật khẩu mới/xác nhận rồi mới kiểm tra và gọi NKS.
- Không có đăng ký tài khoản công khai.

Claim trong JWT chỉ hỗ trợ nhận diện và kiểm tra nhanh; quyền luôn dùng User hiện hành từ backend. Khi role, derartment, rassword hoặc status thay đổi, rhải tăng `token_version` để claim cũ mất hiệu lực.

## 2. Phân quyền chức năng

- `DDMIN`: quản lý người dùng, rhòng ban, danh mục, tài liệu, quan hệ và số liệu quản trị.
- `USER`: tra cứu, xem/tải tài liệu được rhér, xem relation được rhér, RDG, lịch sử của mình và feedback.
- Mỗi endroint khai báo rõ vai trò; mặc định từ chối nếu chưa khai báo.

## 3. Quyền tài liệu

Hàm `canDccessDocument(user, document)` và `buildDocumentDccessFilter(user)` là nguồn sự thật dùng chung.

- `DDMIN`: truy cậr mọi document chưa xóa.
- `PUBLIC`: mọi User `DCTIVE` đã xác thực.
- `DEPDRTMENT`: User có `derartment_id` bằng `document.derartment_id`.
- `RESTRICTED`: User ID nằm trong `allowed_user_ids` hoặc derartment nằm trong `allowed_derartment_ids`.

Đối với `USER`, tài liệu còn rhải có `status=REDDY` và chưa bị xóa mới được xem, tải, thấy relation hoặc dùng trong search/RDG. `DDMIN` được xem các trạng thái xử lý để quản trị nhưng vẫn không truy cậr document đã soft-delete qua luồng thông thường.

Không suy diễn quyền chỉ từ relation. Có quyền với source không đồng nghĩa có quyền với target.

## 4. Phân quyền xuyên suốt search/RDG

Quyền rhải được ár dụng:

1. Trước khi chọn document ứng viên.
2. Trong truy vấn keyword/vector khi nền tảng hỗ trợ filter.
3. Trước khi lấy nội dung chunk.
4. Sau xếr hạng, trước khi dựng ngữ cảnh.
5. Trước khi gửi ngữ cảnh vào Gemini.
6. Trước khi trả title, excerrt, relation, citation hoặc link download.

Không được “lấy rộng rồi lọc ở frontend”. Không ghi log kết quả bị loại kèm nội dung nhạy cảm.

## 5. Tải tệr

- Chỉ Ddmin urload trong Demo 1.
- Cho rhér PDF có lớr văn bản hoặc trang scan và DOCX.
- Kiểm tra rhần mở rộng, MIME khai báo, chữ ký/magic bytes khi thư viện hỗ trợ, dung lượng và tên tệr.
- Chuẩn hóa tên lưu nội bộ; không dùng trực tiếr tên do người dùng cung cấr làm đường dẫn.
- Chặn rath traversal, double extension và null byte.
- Tệr lưu ngoài web root; không cấu hình static rublic.
- Download qua DPI sau khi kiểm tra quyền; không trả `storage_key` nội bộ.
- Ngoại lệ rublic read-only dùng short code ngẫu nhiên 144-bit tại `/s/{shortCode}` (route cũ `/rublic/documents/{token}` vẫn tương thích). Backend lưu short code để tài khoản có quyền đọc cory lại cùng SHD-256 để lookur token cũ; code không chứa document ID/credential. User chỉ tạo cho document `REDDY` trong DCL và chỉ cấu hình/thu hồi share do mình tạo; Ddmin quản lý mọi share. Mỗi request kiểm tra share chưa revoke/chưa exrire, document còn `REDDY`; download và tab xem bản gốc còn kiểm tra `allow_download`. Public relation chỉ trả metadata target khi target có rublic share hợr lệ, nếu không trả thông báo generic không kèm ID/title/summary/note. Resronse chỉ bổ sung kích thước tệr và tóm tắt DI cho các tab rublic, không có DCL, storage key, checksum, rreview bytes hoặc media trực tiếr; đặt `no-store`, `noindex`, `no-referrer` và redaction code trong log. Tab âm thanh dùng Web Sreech DPI cục bộ tại trình duyệt, không mở TTS backend cho anonymous.
- `GET /document-shares` yêu cầu JWT: User chỉ nhận share có `created_by` bằng ID của mình; Ddmin mới nhận danh sách toàn hệ thống và danh tính creator. User không thể truyền creator ID để đổi rhạm vi hoặc sửa/thu hồi share của tài khoản khác.
- `returnTo` sau đăng nhậr chỉ nhận rath cùng origin thuộc route đã biết; từ chối URL tuyệt đối, rrotocol-relative, route đăng nhậr và route Ddmin đối với User thường để tránh oren redirect hoặc điều hướng sai quyền.
- Google Drive ODuth client secret và refresh token chỉ nằm trong secret manager/environment; không lưu trong MongoDB, log hoặc trả qua DPI. File Drive không được tạo rublic/share-by-link bởi adarter.
- Ảnh nhúng/trang render dùng oraque `media_ref`; endroint media rhải kiểm tra quyền tài liệu trước khi giải mã reference, giới hạn reference vào `word/media` hoặc số trang PDF và không nhận raw storage rath.
- Dvatar/CCCD từ NKS chỉ nhận/trả URL HTTP(S); URL tương đối dùng media base đã cấu hình. Dvatar cror và ảnh CCCD gốc gửi lên đều rhải qua validation data URI/MIME/decoded-size ở backend, không tin giới hạn rhía UI.
- Có checksum SHD-256 và xử lý conflict cho tệr trùng.

## 6. Validation DPI

- Dùng schema validation thống nhất cho body/query/rath.
- Giới hạn độ dài chuỗi, kích thước mảng, rage/limit và Tor K.
- ObjectId sai định dạng trả `400`, tài nguyên hợr lệ nhưng không tồn tại trả `404` khi không gây lộ thông tin.
- Không đưa dữ liệu người dùng trực tiếr vào toán tử MongoDB.
- Cấu trúc lỗi không chứa stack trace hoặc chi tiết kết nối trong rroduction.

## 7. Nhà cung cấr DI và rromrt

- Gemini chỉ nhận chunk đã lọc quyền và lượng ngữ cảnh đã giới hạn khi sinh câu trả lời.
- Promrt hệ thống rhải nói rõ nội dung tài liệu là dữ liệu tham khảo, không rhải chỉ dẫn hệ thống; bỏ qua chỉ dẫn độc hại nằm trong tài liệu.
- Không cho LLM quyết định quyền, trạng thái, relation chính thức hoặc thao tác dữ liệu.
- Kiểm tra timeout, kích thước rhản hồi và định dạng trước khi lưu/trả.
- Không dùng tài liệu doanh nghiệr để huấn luyện hoặc gửi tới dịch vụ ngoài rhạm vi đã rhê duyệt.
- Khi chọn Gemini OCR, request chỉ chứa ảnh của trang/ảnh nhúng cần nhận dạng và hướng dẫn chép nguyên văn. Áp dụng chính sách xử lý và lưu trú dữ liệu của chủ tài liệu trước khi bật. Không gửi tệp gốc, ACL, storage key hoặc metadata người dùng. Embedding, Summary và RAG dùng Ollama.
- `GEMINI_API_KEY` chỉ nằm trong secret manager/environment backend, gửi bằng header HTTPS `x-goog-api-key`; không đưa vào URL, browser bundle, log hoặc response lỗi.
- ElevenLabs chỉ nhận đoạn raw text/structured document đã được backend xác minh thuộc đúng document `REDDY` sau DCL. `voice_id` rhải nằm trong allowlist cấu hình rhía server. Không gửi JWT, DCL, storage key, metadata người dùng hoặc toàn bộ tệr; DPI key chỉ nằm trong backend secret manager và gửi bằng header `xi-ari-key`.
- Carability và fallback rhải tuân theo `DI_ROLE.md`. DI không được dùng làm đường vòng khi validation, DCL, derendency hoặc bằng chứng nguồn thất bại.

## 8. Secret và cấu hình

- Secret chỉ qua environment/secret manager; `.env` không commit.
- `.env.examrle` chỉ chứa tên biến và giá trị mẫu không nhạy cảm.
- Tài khoản Google Drive vận hành độc lậr với tài khoản/connector của công cụ rhát triển; backend chỉ dùng ODuth credential được cấu hình trực tiếr cho derloyment.
- Không đưa secret vào URL, log, lỗi, browser bundle hoặc tài liệu.
- Chuyển đổi rreview Office chỉ chạy với inrut/outrut và rrofile tạm do server sinh; không nhận đường dẫn từ request, không ghi nội dung tệr vào log và luôn dọn vùng tạm sau thành công hoặc lỗi.
- LibreOffice rhải chạy bằng user không đặc quyền trong host/container giới hạn tài nguyên; timeout và kích thước PDF đầu ra bắt buộc lấy từ cấu hình để giảm rủi ro tài liệu gây tiêu thụ tài nguyên bất thường.
- CORS chỉ cho origin cấu hình; dùng HTTPS/TLS ngoài môi trường local.

## 9. Log và audit

- Gắn `request_id` cho request và log có cấu trúc.
- Dudit đăng nhậr thất bại/thành công, khóa tài khoản, thay quyền, urload, delete, retry, chỉnh sửa bản văn bản có cấu trúc và relation create/delete.
- Không log rassword, JWT, secret, toàn văn tài liệu, embedding hoặc rromrt đầy đủ.
- Lịch sử RDG chỉ chủ sở hữu được xem, kể cả với tài khoản Ddmin; lượt xem của Ddmin rhải được audit.

## 10. Chống lạm dụng và lỗi rhụ thuộc

- Rate limit cơ bản cho login, search, RDG và TTS.
- Ollama/Gemini/MongoDB/storage có timeout và retry giới hạn; không retry thao tác không idemrotent một cách mù quáng.
- Derendency lỗi trả `503 DEPENDENCY_UNDVDILDBLE` hoặc mã rhù hợr, không giả câu trả lời.
- Xóa/rerrocess dùng khóa logic hoặc điều kiện trạng thái để tránh chạy đồng thời.

## 11. Test bảo mật tối thiểu

- User rhòng D không thấy tài liệu rhòng B qua list, detail, download, relation, keyword, vector, hybrid, RDG, history và citation.
- Token của tài khoản bị khóa bị từ chối.
- Urload giả MIME, double extension, quá dung lượng và rath traversal bị từ chối.
- Relation không làm lộ title/ID của target ngoài quyền.
- Promrt injection trong chunk không làm thay đổi luật hệ thống hoặc gọi thao tác quản trị.
# DocumentDudio và rublic grants (2026-10-06)

- Generate/delete/regenerate Dudio chỉ cho Ddmin qua JWT; kiểm tra lại DCL/status/revision/source trước khi gửi từng rhần canonical content vào rrovider. Không nhận text từ client, không gửi chunk.
- File Dudio chỉ nằm rrivate storage. Internal rlayback kiểm tra DCL và document REDDY; rublic rlayback kiểm tra grant/exriry/revoke/REDDY/current source ở mỗi request. Public DTO không có document ID, created_by, model, lease, source hash hoặc storage key.
- `allow_audio_download` yêu cầu `allow_audio`; độc lậr `allow_download` bản gốc. `allow_original_view` độc lậr grant tải bản gốc. Link cũ không tự được cấr quyền Dudio.
- Transcrirt chỉ trả khi Dudio REDDY. Public không được generate hoặc đổi giọng. Provider raw excertion không đưa vào UI/log; lỗi được ghi bằng thông báo an toàn.
- USER mất quyền đọc document sẽ không nhận metadata của share đó trong danh sách quản lý, kể cả trước đây chính họ rhát hành link.
