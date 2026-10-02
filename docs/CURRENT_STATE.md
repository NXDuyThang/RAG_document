# Current State

- Cập nhật: 2026-10-02.
- Giai đoạn: Implementation.
- Branch: `main`.
- Commit: Xem lịch sử Git.
- Feature hiện tại: User Management/UX Phase 1 đã hoàn tất ở mức source/test; các Phase 2–6 còn lại được liệt kê trong bàn giao. Index MongoDB mới cần được xác nhận khi khởi động ở môi trường vận hành.

## User Management/UX — Phase 1 — 2026-09-29

- `GET /users` hỗ trợ search tên/email/username, filter phòng ban/role/status, sort tên hoặc hoạt động gần nhất và pagination; toàn bộ query được validate, endpoint vẫn chỉ dành cho Admin. UI hiển thị 10 người dùng mỗi trang.
- Allowlist NKS vận hành chọn `xuanthanghhd@gmail.com` làm Admin nguồn duy nhất; có thêm tài khoản local `admin_test` tạm thời để kiểm thử khi NKS gián đoạn. Chạy lại `sync:nks-admins` sẽ reconcile Admin ngoài allowlist, gồm tài khoản test, thành USER thuộc phòng `Tài chính` (mã `TC`) và thu hồi token cũ.
- `/admin/users` hiển thị avatar/identity/phòng ban/role/trạng thái/hoạt động, có loading/empty/error, filter responsive và điều hướng tới `/admin/users/{id}`.
- User Detail phân biệt nguồn LOCAL/NKS và phòng ban inactive. Mọi vị trí hiển thị trạng thái tài khoản chỉ dùng hai nhãn `Hoạt động` hoặc `Bị khóa`; thông tin đồng bộ không xuất hiện trong bảng hoặc chi tiết tài khoản. Admin có thể sửa họ tên, email, role, phòng ban, đặt mật khẩu mới và khóa/mở khóa tài khoản LOCAL; thao tác với trạng thái tài khoản NKS được ẩn vì nguồn NKS quản lý.
- User Detail hiển thị tối đa 8 tài liệu mở gần đây qua endpoint chỉ dành cho Admin; backend lọc lại theo ACL hiện tại của chính user đích trước khi trả metadata.
- Sync NKS cache tên/email/avatar an toàn, `last_synced_at` và `account_sync_status`; failure không xóa snapshot hay tự khóa/mở local. Chưa có upstream API Admin get-by-id/status/department để sync hàng loạt.
- `NKS_DEFAULT_USER_DEPARTMENT_NAME` chỉ áp dụng lúc provision User NKS mới. Tài khoản NKS đã tồn tại vẫn đăng nhập bình thường khi biến trống hoặc phòng ban cấu hình không còn tồn tại. Tài khoản mới trong allowlist nhận `ADMIN`; ngoài allowlist mặc định nhận `USER` và phòng ban active theo biến này (vận hành hiện tại: Tài chính). Nếu phòng ban không tồn tại/inactive thì không tạo record mới.
- Validation sau thay đổi đăng nhập NKS: lint, typecheck, 332 unit tests, 129 integration tests và production build PASS.
- Layout dùng chung của Admin và User co về một cột dưới 760px: sidebar thành thanh điều hướng ngang có thể cuộn, header/search xếp gọn, nội dung dùng toàn chiều rộng, bảng cuộn ngang và modal vừa khung nhìn điện thoại.
- Trang `/admin/users` hiện chỉ phục vụ tra cứu và quản lý tài khoản hiện có; thao tác tạo tài khoản LOCAL đã được ẩn khỏi giao diện. API backend chưa thay đổi.
- Hộp thoại chia sẻ tài liệu dùng portal và bộ style độc lập với Admin layout, nên hiển thị đúng dạng popup phủ màn hình trên cả trang User và Admin; hỗ trợ đóng bằng nút, click nền hoặc phím Escape.

## F03 — Phạm vi danh sách chia sẻ — 2026-09-29

- User có trang `/shares` và API chỉ trả public share do chính user tạo; Admin tại `/admin/shares` xem tối đa 200 share mới nhất toàn hệ thống cùng tên, username/email của người tạo.
- Backend phân nhánh theo user hiện hành đã xác thực; popup User có cùng luồng internal/public như Admin cho tài liệu `READY` trong ACL. User chỉ đổi cấu hình/thu hồi share do mình tạo; share của tài khoản khác chỉ được sao chép. Admin vẫn quản lý mọi share.
- Validation sau thay đổi: lint, typecheck, 311 unit tests, 122 integration tests và production build PASS.

## F03.2 — Mở và chia sẻ đúng tài liệu — 2026-09-24

- Trang chi tiết tài liệu User/Admin có tab `Âm thanh` riêng cho tài liệu `READY`, với player kiểu talk, các nút icon đồng kích thước, thanh tiến độ kéo để tua, nút bật/tắt tiếng, nút mở bản ghi và bộ chọn các giọng ElevenLabs trong allowlist backend. Transcript giữ cấu trúc heading/đoạn/danh sách/hàng bảng như tab `Nội dung`; hàng bảng kết hợp normalized cells với raw cells để không làm mất các cột chưa chuẩn hóa. Các marker danh sách đứng riêng (`1.`, `a)`, `II.`...) được ghép với dòng nội dung kế tiếp trước khi đọc. Nhấn một dòng sẽ đọc ngay từ dòng đó. Backend kiểm tra ACL, voice ID và xác minh dòng yêu cầu thuộc raw text hoặc structured document hiện tại trước khi gửi sang ElevenLabs bằng model cố định, language code `vi` và text normalization; API key không xuống browser. Player dùng audio thật và character alignment để highlight, tua ±5 giây chính xác, đổi tốc độ/âm lượng và lặp. Kết quả được cache RAM có giới hạn theo document revision, voice, model và nội dung; cache không được xem là persistent giữa các lần deploy.

- URL public mới dùng `/s/{shortCode}` ngẫu nhiên 144-bit và mở không cần đăng nhập; route cũ vẫn tương thích. Modal giữ URL ổn định, cấu hình expiry/download và revoke. Public view read-only không có sidebar quản trị; download và relation target đều được backend kiểm tra share grant.
- Public viewer dùng cùng structured content presentation với tab `Nội dung` của trang tài liệu: heading, đoạn, bảng, style và ảnh. Media public đi qua share validation trước khi đọc storage. Hover relation/link được chèn trong nội dung hiển thị tên tài liệu đích nếu target được phép lộ metadata.
- Không hiển thị danh sách relation ở cuối public document. Tooltip inline chỉ hiện tên tài liệu liên kết. Admin có trang `/admin/shares` để xem trạng thái, hạn dùng, download grant, copy và thu hồi các share.
- Link tài liệu nội bộ khi chưa đăng nhập hoặc hết phiên mang `returnTo`; sau đăng nhập quay lại đúng path/query/hash thay vì về Dashboard. Bộ kiểm tra chặn open redirect, route không thuộc hệ thống và route Admin đối với User thường.
- Relation giữ mô hình cấp tài liệu; field optional `target_element_id` chỉ là hint điều hướng do Admin cung cấp. Internal viewer dùng hint để cuộn/focus/highlight element đã có ID. Public relation chỉ trả hint khi target có public share hợp lệ; target private chỉ hiện thông báo generic.
- Validation toàn repository: lint, typecheck, 308 unit tests, 119 integration tests và production build PASS. Build sinh cả route `/s/[shareToken]` và route tương thích `/public/documents/[shareToken]`.

## F08 — Lịch sử hỏi đáp theo tài khoản — 2026-09-21

- `GET /chats` và `GET /chats/{chatId}` chỉ trả lịch sử của tài khoản đăng nhập, kể cả Admin. Tham số `user_id` trả 403; ID chat của người khác trả 404. Lịch sử nằm trong `/ask` hoặc `/admin/ask`; route `/history` và `/admin/history` redirect tương thích. Lượt đọc của Admin vẫn được audit.
- Unit và integration test kiểm tra phân tách lịch sử của User/Admin, truy cập sai quyền và audit. Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07 — Câu trả lời danh mục trong chatbox — 2026-09-21

- Câu trả lời mới và câu trả lời trong lịch sử có điều khiển TTS phía trình duyệt: đọc, tạm dừng, tiếp tục và dừng; ưu tiên voice `vi-VN`/`vi`, không gửi nội dung sang dịch vụ TTS bên ngoài.

- Câu trả lời đếm/liệt kê chỉ nói “tài liệu”, không hiện trạng thái kỹ thuật `READY`. Backend vẫn chỉ lấy tài liệu `READY` và còn quyền đọc.
- Integration test kiểm tra câu chữ cho cả câu hỏi đếm và liệt kê. Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07/F08 — Hỏi đáp và lịch sử cho Admin — 2026-09-21

- Admin có mục `Hỏi đáp` tại `/admin/ask`, tích hợp lịch sử của chính Admin qua API đã xác thực và audit; Admin không có thao tác feedback thay User.
- Liên kết danh mục/citation trong hội thoại và lịch sử Admin mở trang `/admin/documents/{id}`. Không thay API hoặc data model; backend vẫn kiểm tra quyền tài liệu và lọc lại citation khi đọc lịch sử.
- Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07 — Mở rộng hội thoại và đoạn tham chiếu — 2026-09-21

- Màn hình chào chatbox chỉ còn hai câu hỏi mẫu về số lượng và danh sách tài liệu; bỏ hai câu hỏi mẫu về tóm tắt quy trình và liên quan hồ sơ.
- Chatbox toàn màn hình dùng toàn bộ chiều ngang cho vùng hội thoại và ô nhập. Vùng nhập không có khung ngoài riêng; nút gửi là icon nằm bên trong ô nhập.
- Icon gửi hiển thị trực tiếp trên nền ô nhập, không có hình tròn bao quanh; vùng bấm và nhãn truy cập vẫn được giữ.
- Citation trả trọn nội dung từng chunk còn quyền đọc thay vì cắt ở 500 ký tự; giao diện giữ xuống dòng và cho mở rộng toàn bộ nguồn. Bỏ biến `RAG_CITATION_EXCERPT_CHARS` vì không còn giới hạn ký tự hiển thị.
- Thêm unit test cho đoạn nguồn dài hơn 500 ký tự. Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07 — Tinh chỉnh giao diện chatbox — 2026-09-21

- Chế độ toàn màn hình giữ vùng đọc trong cột 820px; scrollbar hội thoại dùng màu Dark Mode và khóa cuộn trang nền khi mở toàn màn hình.
- Header dùng icon mở rộng/thu nhỏ có nhãn và tooltip, cùng nút đóng `X` ở góc trên phải. Nút tròn góc dưới chỉ hiện khi chatbox đóng. Đoạn trích dẫn tăng line-height lên 1.65.
- Chỉ thay đổi giao diện, không đổi API hoặc data model. Validation toàn repository: lint, typecheck, 303 unit tests, 117 integration tests và production build PASS.

## F07 — Mở rộng chatbox trong phạm vi tài liệu — 2026-09-21

- Chatbox có chế độ toàn màn hình, bốn câu hỏi mẫu tĩnh và nguồn trích dẫn đóng mặc định, mở bằng thao tác người dùng. Prompt RAG yêu cầu câu trả lời đầy đủ hơn khi context có bằng chứng, vẫn từ chối khi không đủ nguồn.
- `POST /rag/query` trả thêm `CATALOG` cho câu hỏi đếm/liệt kê metadata tài liệu `READY` trong quyền, có `total_documents` và tối đa 30 mục liên kết toàn tài liệu. Không gọi LLM cho nhánh này; hỏi nội dung vẫn cần citation. Lịch sử danh mục chỉ giữ thông báo chung để không giữ lại tên/số lượng sau khi quyền đổi.
- Câu hỏi thời tiết và một số chủ đề ngoài phạm vi phổ biến được từ chối trước retrieval; các chủ đề khác vẫn phải qua quy tắc chỉ trả lời từ tài liệu trong prompt. Bộ nhận diện ý định và bộ lọc chủ đề hiện là quy tắc từ khóa, chưa hiểu mọi cách diễn đạt.
- Validation: lint, typecheck, 303 unit tests, 117 integration tests và production build PASS. Acceptance với dữ liệu/model thật vẫn chờ reindex corpus như ghi ở phần Gemini.

## Chuyển AI runtime sang Gemini — 2026-09-21

- Theo ADR-022, embedding cho chunk và truy vấn, AI Summary, RAG generation và OCR tùy chọn đều dùng Gemini; runtime không khởi tạo Ollama. Cần cấu hình `GEMINI_API_KEY` trong backend để dùng các tác vụ AI. Thiếu key không làm API/đăng nhập ngừng khởi động; tác vụ AI sẽ báo lỗi phụ thuộc cho tới khi có key hợp lệ.
- `gemini-embedding-001` trả vector 768 chiều với `RETRIEVAL_DOCUMENT` cho chunk và `RETRIEVAL_QUERY` cho truy vấn; đã kiểm tra hợp đồng bằng câu thử vô hại. API hiện tại dùng trường `taskType` và `outputDimensionality` trong từng request của `batchEmbedContents` vì thử nghiệm live cho thấy cấu hình batch-level bị bỏ qua.
- Dữ liệu cũ vẫn cần reindex có kiểm soát trước khi semantic/RAG hoạt động đầy đủ: kiểm tra read-only tại môi trường hiện tại thấy 6 tài liệu `READY`, 344 chunk có `embedding_model=nomic-embed-text-v2-moe:latest`. Chưa gửi nội dung thật sang Gemini hoặc thay đổi vector hiện có. Mỗi document cần xác nhận chủ dữ liệu chấp thuận chuyển nội dung chunk ra Google, rồi reindex/đối chiếu theo `docs/HANDOFF.md`.
- Validation toàn repository: lint, typecheck, 303 unit tests, 115 integration tests và production build PASS. Chưa chạy end-to-end Search/RAG với corpus đã reindex hoặc kiểm chứng OCR thật.

## F03 — Chế độ xem tài liệu cá nhân trong bộ lọc — 2026-09-21

- Trang danh sách User/Admin không còn hiển thị sẵn khu vực `Tài liệu của bạn`. Trong `Bộ lọc` > `Hiển thị`, chọn `Tài liệu gần đây` hoặc `Tài liệu đã đánh dấu` rồi `Áp dụng` để thay danh sách thường bằng view tương ứng; `Xóa bộ lọc` quay lại tất cả tài liệu.
- Các điều kiện metadata/tìm kiếm khác tạm khóa khi chọn view cá nhân vì hai endpoint hiện có chỉ hỗ trợ giới hạn số dòng, chưa hỗ trợ phối hợp filter/phân trang. Giữ giới hạn hiện hành: 8 tài liệu gần đây và 20 bookmark; quyền vẫn do backend kiểm tra.
- Không đổi API/data model; thêm unit test cho hai view trong trạng thái bộ lọc. Validation toàn repository: lint, typecheck, 298 unit tests, 115 integration tests và production build PASS.

## F08 — Điều chỉnh bố cục lịch sử hỏi đáp — 2026-09-21

- Danh sách lịch sử chiếm toàn bộ chiều rộng khi chưa chọn lượt hỏi. Sau khi chọn, danh sách vẫn rộng hơn trước và khung câu trả lời/nguồn mới xuất hiện; bỏ placeholder chi tiết hiển thị sẵn.
- Không đổi API/data model; kiểm tra lại toàn repository: lint, typecheck, 297 unit tests, 115 integration tests và production build PASS.

## F03.2 — Public document read-only — 2026-09-21

- Admin có thể tạo/cập nhật/thu hồi một URL public read-only ổn định cho document `READY`; record có `allow_download`, `expires_at`, `revoked_at`, short code và hash.
- Khách xem không cần đăng nhập. Response có metadata tối thiểu, raw text và relation đã sanitize; download chỉ được cấp khi record cho phép. Không trả ID nội bộ, ACL, storage key, checksum, preview bytes hoặc media.
- Thu hồi idempotent; share bị vô hiệu ngay khi thu hồi, document bị xóa hoặc rời `READY`. UI Admin hiển thị trạng thái, tự copy URL mới và cho phép thu hồi.
- Validation toàn repository: lint, typecheck, 297 unit tests, 115 integration tests và production build PASS. Build sinh thành công route động `/public/documents/[shareToken]`.
- Sửa hồi quy khởi động API: MongoDB Atlas từ chối partial index dùng `$exists: false`; chuyển share active sang `active: true`, xác nhận startup tạo index thành công, `/api/v1/health` trả 200 và login qua web proxy trả 401 đúng cho credential kiểm tra sai. Kiểm tra lại toàn repository: lint, typecheck, 297 unit tests, 115 integration tests và production build PASS.

## F08 — Lịch sử, phản hồi và số liệu — 2026-09-20

- Bổ sung `GET /chats` và `GET /chats/{chatId}`; hiện cả User và Admin chỉ đọc lịch sử của mình, lượt xem Admin được audit. Citation snapshot được lọc lại theo ACL/trạng thái tài liệu hiện tại; response/UI báo khi nguồn không còn khả dụng mà không làm mất câu hỏi/câu trả lời.
- Bổ sung `POST /feedback` upsert theo `chat_id + user_id`, validation reason/comment, cấm Admin phản hồi thay User và chống race bằng unique index; feedback không tự trở thành prompt hoặc dữ liệu fine-tune.
- Bổ sung `GET /admin/metrics` chỉ trả count tài liệu chưa xóa, user, query và feedback; trang `/history` và `/admin/metrics` cung cấp UI tương ứng.
- Chat và feedback có TTL theo `CHAT_RETENTION_DAYS` (mặc định 90 ngày); startup backfill hạn cho chat cũ. Demo 1 không thêm API xóa lịch sử.
- Validation toàn repository: lint, typecheck, 297 unit tests, 111 integration tests và production build PASS. Build sinh thành công route `/history` và `/admin/metrics`.

## F07 — RAG có trích dẫn, Gemini/Ollama — 2026-09-20

- `POST /api/v1/rag/query` xác thực JWT, validate question/session/filter và dùng hybrid retrieval sau ACL/`READY`; `document_ids` ngoài quyền được xử lý như không tồn tại. Backend kiểm tra quyền lại trước khi dựng context và sau model call, nên thay đổi quyền trong lúc sinh câu trả lời không làm lộ answer/citation.
- `RagService` giới hạn candidate/Top K/context/concurrency/output bằng environment, loại chunk trùng, không gọi chat model khi thiếu bằng chứng, chống prompt injection bằng system rule và chỉ nhận JSON có citation key thuộc context. Citation DTO do backend dựng từ chunk; `COMPLETED` luôn có nguồn, còn thiếu nguồn trả câu cố định `NO_CONTEXT`.
- `RAG_LLM_PROVIDER=gemini|ollama` chọn generation qua `LlmProvider`; môi trường hiện tại đã cấu hình Gemini và có thể quay lại Ollama bằng environment/redeploy. Embedding truy vấn và hybrid retrieval vẫn dùng Ollama + Atlas. Gemini key chỉ ở backend environment/header, không nằm trong URL/log/DTO.
- Mỗi lượt được lưu vào `chats` cùng retrieval config, provider/model, chunk IDs, latency và citation snapshot; startup tạo index user/session. Provider/retrieval lỗi lưu mã an toàn và trả `503`; rate limit cùng circuit breaker không trả câu trả lời giả.
- Trang `/ask` cho User đặt câu hỏi, phân biệt câu trả lời có nguồn/không đủ nguồn và mở toàn tài liệu từ citation; không tạo anchor cấp câu/đoạn. API/UI lịch sử và feedback được triển khai tiếp ở F08.
- Hỏi đáp có workspace riêng tại `/ask` và `/admin/ask`: lịch sử cá nhân/phân trang nằm bên trái, hội thoại nhiều lượt theo `session_id`, citation và feedback nằm bên phải. Menu User/Admin dùng nhãn `Hỏi đáp`; chatbox nổi đã được bỏ để không trùng trải nghiệm. `/history` và `/admin/history` redirect sang workspace tương ứng. Đây là thay đổi UI, không bổ sung streaming hoặc thay đổi hợp đồng RAG/history.
- Validation sau khi chuyển sang chatbox nổi: lint, typecheck, 297 unit tests, 111 integration tests và production build PASS.
- Test mới bao phủ hợp lệ, body sai, chưa xác thực, document ngoài quyền/không tồn tại, `NO_CONTEXT` không gọi LLM, prompt injection, JSON/citation lỗi và retry, ACL bị thu hồi trong lúc sinh, provider/embedding lỗi, circuit breaker và rate limit. Acceptance với dữ liệu/model thật chưa chạy vì blocker dataset/index hiện có.
- Validation toàn repository: lint, typecheck, 291 unit tests, 101 integration tests và production build PASS. Build trong sandbox bị chặn `spawn EPERM` khi Next.js tạo worker; chạy lại ngoài sandbox hoàn tất và sinh route `/ask` thành công.

## F03/F05 — Trang View Document có URL riêng — 2026-09-17

- Trang User `/documents/{documentId}` là trang View Document riêng, tải trực tiếp document theo ID sau khi backend kiểm tra JWT, trạng thái và ACL; URL có nút sao chép để chia sẻ cho người dùng có quyền mà không tạo URL public hoặc bỏ qua phân quyền.
- Trang View User tách tab `Thông tin`, `Nội dung`, `Bản gốc` (PDF) và `Tóm tắt`; trang chi tiết Admin cũng giữ chế độ `Thông tin` để xem metadata trước khi quản lý nội dung/liên kết. Nội dung có liên kết toàn tài liệu click được, danh sách liên kết có preview khi hover/focus, và nút `Tải bản gốc` tiếp tục gọi endpoint download đã kiểm tra quyền.
- Phạm vi lượt này không thay API/data model và không triển khai anchor cấp câu/đoạn. UI `Thêm liên kết` của Admin và P2 vẫn là phần việc riêng.

## Điều chỉnh hiển thị xóa bộ lọc — 2026-09-16

- Nút `Xóa bộ lọc` trên kho tài liệu User/Admin được ẩn khi cả draft và bộ lọc đang áp dụng ở trạng thái mặc định; nút xuất hiện ngay khi người dùng nhập/chọn điều kiện hoặc đổi sắp xếp, và biến mất lại sau khi reset.
- Unit test bao phủ trạng thái mặc định, draft có điều kiện và bộ lọc đã áp dụng có điều kiện.
- Validation toàn repository: lint, typecheck, 281 unit tests, 90 integration tests và production build PASS.

## Cập nhật UX danh sách tài liệu — 2026-09-14

- Trang chi tiết User/Admin có nút quay lại đúng kho tài liệu tương ứng. Nút bookmark được hiển thị trên từng card, từng hàng danh sách và trang chi tiết, đồng thời đồng bộ trạng thái với khu vực `Tài liệu của bạn`; API hiện có tiếp tục kiểm tra JWT và ACL trước khi thêm/xóa bookmark.
- Khu vực `Tài liệu của bạn` tự tải lại sau upload/retry/xóa tài liệu trong trang Admin, khi người dùng quay lại tab/cửa sổ và theo chu kỳ 30 giây lúc trang đang hiển thị. Vì API recent/bookmark luôn áp lại ACL và trạng thái tài liệu, tài liệu đã xóa hoặc mất quyền được loại khỏi khu vực này mà không cần tải lại toàn trang.
- Bảng ở chế độ Danh sách của cả User/Admin hiển thị tên danh mục và tên phòng ban, không kèm mã; dữ liệu được ánh xạ từ `category_id`, `department_id` và danh mục/phòng ban mà API đã cho phép client tải. Card ở chế độ Lưới giữ bố cục gọn và không hiển thị hai trường này.
- Khi dữ liệu tham chiếu không có danh mục hoặc phòng ban tương ứng, UI chỉ hiện `Không xác định`, không suy đoán hoặc tự phân loại tài liệu bằng AI.
- Khu vực tài liệu cá nhân được chuyển xuống dưới danh sách/phân trang theo bố cục dạng danh sách như Word, có hai tab `Gần đây` và `Đã đánh dấu`. Bookmark lưu theo tài khoản qua API, thao tác thêm/xóa idempotent và danh sách luôn được lọc lại theo ACL hiện tại.
- Trên trang chi tiết Admin, biểu mẫu tạo liên kết mặc định được ẩn và chỉ mở khi Admin nhấn `Thêm liên kết`; biểu mẫu có thể đóng mà không gửi và tự đóng sau khi tạo liên kết thành công.

## Cập nhật AI Summary — 2026-09-14

- Trang chi tiết User/Admin có chế độ `Xem văn bản tóm tắt do AI tạo` ngang hàng với `Xem văn bản có liên kết`; chế độ này hiển thị toàn bộ kết quả trong khung `Tóm tắt bởi AI` sau khi summary đạt `READY`, và trạng thái thiếu dữ liệu không còn bị mô tả như một job đang chạy.
- Trong lúc document hoặc summary còn `PENDING/PROCESSING`, trang chi tiết tự đọc lại trạng thái theo chu kỳ và dừng khi có kết quả cuối, nên văn bản tóm tắt xuất hiện mà không cần người dùng tải lại trang.
- Upload mới tiếp tục tự tạo summary trong pipeline. Khi API khởi động với AI Summary được bật, tài liệu cũ `READY` chưa có summary hoặc từng `DISABLED` được đưa vào re-index từ canonical `document_contents` và enqueue bằng state machine hiện có; summary `READY`/`FAILED` không bị tự động ghi đè hoặc retry lặp.
- Tài liệu cũ không có canonical content giữ trạng thái tài liệu `READY` nhưng summary chuyển `FAILED/SUMMARY_NO_CANONICAL_CONTENT`; cần Admin re-extract từ tệp gốc thay vì hiển thị chờ vô hạn.
- Validation toàn repository: lint, typecheck, 280 unit tests, 90 integration tests và production build PASS.

## Backlog P0–P2 đã bàn giao

| Ưu tiên | Hạng mục | Bằng chứng hiện hành |
|---|---|---|
| P0 | Tài khoản lấy trạng thái/hồ sơ từ NKS | NKS login + profile sync; account `auth_source=NKS` không cho khóa/mở local; không giả lập bulk sync khi upstream chưa có contract |

| P0 | Sort tài liệu | API sort `title` asc/desc trước phân trang; UI có A→Z/Z→A và contract tách field/order để mở rộng |
| P0 | Multi-filter AND và nhóm định dạng | Các chiều filter dùng AND; DOC/DOCX và XLS/XLSX dùng catalog nhóm chung, OR trong nhóm |
| P1 | UX Filter | Panel đóng/mở, đếm điều kiện, áp dụng và reset/clear responsive |
| P1 | Search tên + nội dung | Keyword Search hợp nhất metadata và chunk sau ACL/READY; semantic/hybrid vẫn có ở API |
| P1 | Grid/List | User/Admin chuyển view; lưới hiện đúng PDF/DOC/DOCX/XLS/XLSX; list có loại, kích thước và ngày cập nhật |
| P1 | Recently opened | Ghi idempotent theo user/document và lọc lại ACL hiện tại trước khi trả |
| P2 | AI Summary khi upload | Summary dẫn xuất từ canonical content, trạng thái/fallback riêng và hiển thị sau ACL |
| P2 | Vai trò AI toàn hệ thống | `AI_ROLE.md` chốt hành trình, ranh giới, trạng thái thật, UX, fallback và tiêu chí đo lường |

## Đã hoàn thành

### F01 — Ưu tiên đăng nhập MongoDB, fallback NKS — 2026-09-12

- Login khi bật driver NKS nay luôn so sánh bcrypt trong MongoDB trước, gồm cả alias Admin và record `auth_source=NKS`; chỉ khi credential nội bộ không khớp mới gọi NKS.
- Identifier Admin thuộc allowlist nhưng chưa có record được provision idempotent thành `ACTIVE/ADMIN/NKS` sau khi NKS xác thực thành công. Identifier ngoài allowlist không được gọi NKS hoặc tự tạo record.
- Test integration bao phủ local-first không gọi upstream, fallback NKS, provision allowlist và từ chối identifier ngoài allowlist.
- Validation toàn repository: lint, typecheck, 272 unit tests, 89 integration tests và production build PASS.

### F01 — Sửa regression đăng nhập NKS sau khi bổ sung hồ sơ — 2026-09-12

- Đối chiếu `NKS API.docx` và kiểm tra trực tiếp endpoint hồ sơ xác nhận các API tài khoản NKS nhận `POST multipart/form-data`. Với cùng token chẩn đoán, form-data được đọc và trả `Token is invalid`, còn JSON bị coi là thiếu body và trả `Token not found`.
- Commit bổ sung hồ sơ ngày 2026-09-11 đã gọi `POST /api/nks/user` bằng JSON ngay sau khi login NKS thành công; phản hồi từ chối hồ sơ sau đó bị ánh xạ thành sai username/password. Adapter nay gửi form-data cho login, lấy hồ sơ, cập nhật thông tin, mật khẩu, avatar và CCCD; không tự đặt `Content-Type` để runtime sinh đúng multipart boundary. Unit test kiểm tra method, encoding và toàn bộ body field của chuỗi proxy NKS. Validation toàn repository: lint, typecheck, 271 unit tests, 87 integration tests và production build PASS.
- Next development trong workspace không tự nạp `.env` ở root monorepo, nên route login trước đây coi local API là chưa cấu hình dù Express vẫn khỏe. Khi không có URL ở development, proxy nay dùng mặc định `http://localhost:4000/api/v1`; production không có fallback này và vẫn bắt buộc cấu hình HTTPS.
- Startup API ghi `auth_driver` và revision Git không nhạy cảm; adapter NKS ghi stage/reason/status khi xác thực bị từ chối hoặc thành công nhưng tuyệt đối không ghi identifier, password, access token hay body upstream. Log này phân biệt lỗi cấu hình/local record với lỗi login/profile NKS trên môi trường triển khai.

### F01 — Sửa đăng nhập khi triển khai Web trên Vercel — 2026-09-12

- Trang đăng nhập gọi route cùng origin `POST /api/auth/login` của Next.js thay vì đóng cứng URL API public trong browser bundle. Route validate body, lấy Express base URL từ `API_BASE_URL` (fallback tương thích `NEXT_PUBLIC_API_BASE_URL`), bắt buộc HTTPS ở production, giới hạn thời gian chờ và chuyển nguyên trạng mã/body phản hồi đăng nhập.
- Luồng credential trên Vercel không còn phụ thuộc CORS hoặc fallback `localhost`; lỗi thiếu/sai URL backend trả thông báo dịch vụ chưa cấu hình thay vì bị hiển thị nhầm thành sai mật khẩu. Các request tài liệu vẫn gọi Express trực tiếp để không đưa upload lớn qua giới hạn body của Vercel.
- Frontend chỉ hiển thị sai username/password khi Express thực sự trả `401`; lỗi route/API `404`, `5xx`, lỗi mạng và response hỏng đều hiển thị dịch vụ xác thực không khả dụng, còn validation/rate limit có thông báo riêng. Proxy cho phép HTTP tới loopback để `next start` local không bị nhận nhầm là cấu hình thiếu, nhưng vẫn bắt buộc HTTPS với backend bên ngoài. Timeout proxy cấu hình 1–60 giây, mặc định 45 giây và function tối đa 60 giây để không cắt sớm login sau Render cold start. Unit test bao phủ URL HTTPS, loopback production, timeout, cấu hình thiếu/không an toàn, body strict và ánh xạ lỗi. Validation toàn repository: lint, typecheck, 269 unit tests, 87 integration tests và production build PASS.

### F01 — Chỉnh ảnh hồ sơ và hiển thị CCCD — 2026-09-11

- Khối tóm tắt hồ sơ có nút `Đổi mật khẩu` và nút chỉnh trực tiếp trên avatar. Hai form tương ứng được ẩn khỏi luồng trang, chỉ mở trong hộp thao tác khi người dùng bấm nút và chỉ đóng sau khi cập nhật thành công; form mật khẩu có thanh kéo chọn độ dài 8–32 ký tự cho mật khẩu tự tạo. Nhãn `Thông tin nhạy cảm` ở khối CCCD đã được bỏ theo yêu cầu giao diện.
- Popup ảnh/mật khẩu có nút đóng rõ ràng và vùng chọn ảnh đại diện được căn giữa. File picker CCCD kiểm MIME, dung lượng cấu hình và khả năng giải mã ảnh trước khi đưa dữ liệu vào state; preview dùng Object URL có thu hồi để tránh treo hoặc vỡ trang với tệp lớn/hỏng.
- Form thông tin và CCCD được cố định toàn chiều rộng sau khi tách hai popup, nên preview không làm co trang khi xuất hiện. Lỗi cập nhật CCCD hiển thị ngay trong form, nút có trạng thái đang gửi; proxy NKS coi phản hồi cập nhật HTTP 204 hoặc 2xx không có JSON là thành công rồi tải lại hồ sơ thay vì báo nhầm dependency lỗi.
- Luồng CCCD chỉ giữ `File` và Object URL nhẹ khi chọn; base64 chỉ được tạo lúc người dùng bấm cập nhật, tránh re-render trang với hai chuỗi ảnh lớn. Canvas avatar dùng revision sau `image.onload` và trạng thái popup để vẽ đúng thời điểm, tránh lớp nền tối xuất hiện nhưng ảnh chưa được vẽ.
- Khối CCCD hiện tại có nút `Thay đổi thông tin CCCD`; form ảnh và metadata được chuyển hoàn toàn vào popup rộng, có nút đóng và tự đóng sau khi cập nhật thành công.
- Upload avatar/CCCD dùng timeout NKS riêng `NKS_ACCOUNT_UPLOAD_TIMEOUT_MS` (mặc định 60 giây). Provider đọc lỗi JSON trước khi phân loại HTTP, nên lỗi token mà NKS trả sai dưới HTTP 500 được ánh xạ thành phiên hết hạn/yêu cầu đăng nhập lại; HTTP 413 được trả thành lỗi giới hạn ảnh thay vì báo dịch vụ không khả dụng.
- Giao diện hồ sơ rút gọn nhãn/hướng dẫn thừa trong popup avatar; nút bỏ/chọn lại ảnh CCCD nằm cùng hàng; nút lưu thông tin nằm cùng hàng tiêu đề; giới tính dùng radio Nam/Nữ. Trang đăng nhập có icon con mắt hiện/ẩn mật khẩu được căn giữa trong ô nhập và không lưu giá trị mật khẩu.
- Mật khẩu do công cụ tự tạo phải được copy thành công trước khi nút đổi mật khẩu được bật; mật khẩu người dùng tự nhập hoặc chỉnh sửa không chịu điều kiện copy. Hàm submit kiểm tra lại cùng quy tắc để không thể bỏ qua bằng phím Enter.
- Trang hồ sơ NKS có editor Canvas không thêm dependency cho avatar: kéo vị trí, zoom, xoay trái/phải 90°, lật ngang, reset và crop vuông. Hai mặt CCCD dùng file picker thông thường và gửi ảnh gốc qua API hiện có.
- Provider ánh xạ số/ngày/nơi cấp và ảnh `cccd_front|front`, `cccd_back|back`; URL tương đối dùng `NKS_ACCOUNT_MEDIA_BASE_URL`, scheme ngoài HTTP(S) bị loại. Trang hồ sơ hiển thị metadata và hai mặt CCCD hiện tại.
- Dữ liệu CCCD chỉ có trong response `/auth/profile*` đã xác thực, bị loại khỏi login response và không lưu `sessionStorage`; backend vẫn kiểm MIME/decoded-size.
- Profile rộng tối đa 1240px, chuyển một cột ở tablet và đổi sidebar thành thanh điều hướng ngang trên mobile. Form mật khẩu có sinh an toàn, tạo lại, copy và chuẩn hóa khoảng trắng nhưng không lưu credential trong browser storage. Validation toàn repository: lint, typecheck, 245 unit tests, 87 integration tests và production build PASS. Browser runtime không có instance trong phiên nên responsive đã được audit bằng CSS/build nhưng chưa thể visual smoke test tự động.
- Profile dùng duy nhất vùng `.content` để cuộn trong viewport; `body` và shell không còn tạo scroll lồng nhau hoặc lộ nền sáng sau form CCCD. Mobile dùng `100dvh`, khóa overflow ở shell và chặn overscroll cuối danh sách.

### P2 — Vai trò AI toàn hệ thống — 2026-09-10

- `docs/AI_ROLE.md` xác định chuỗi giá trị AI từ OCR, embedding, semantic/hybrid retrieval, AI Summary đến RAG có nguồn và feedback; mỗi bước nêu lợi ích người dùng, output kiểm chứng, fallback và trạng thái triển khai thật.
- Ranh giới được chốt rõ: NKS/JWT, ACL, validation, trạng thái xử lý, sort/filter, RRF, relation chính thức và canonical content không do AI quyết định. History/feedback F08 đã được triển khai nhưng không tự biến phản hồi thành ground truth.
- ADR-017 và các tài liệu phạm vi/kiến trúc/bảo mật/bàn giao dẫn chiếu cùng chính sách. Sub-feature chỉ thay đổi tài liệu, không đổi API/data model/runtime. Validation toàn repository: source/status audit, lint, typecheck, 223 unit tests, 87 integration tests và production build PASS.

### F04 — AI Summary sau upload — 2026-09-10

- Worker tạo tóm tắt tiếng Việt từ canonical semantic blocks sau extraction/chunking, dùng `LlmProvider` và model/timeout/giới hạn input-output từ environment. Prompt coi nội dung tài liệu là dữ liệu không đáng tin cậy và không đưa metadata quyền, tệp gốc hoặc secret vào model.
- `AI_SUMMARY_PROVIDER` cho phép chọn Ollama (mặc định) hoặc Gemini REST. Gemini key chỉ đọc từ environment, gửi bằng header và không nằm trong URL/log; model mặc định cấu hình là `gemini-2.5-flash` nhưng có thể đổi bằng `GEMINI_SUMMARY_MODEL`.
- Summary lưu như dữ liệu dẫn xuất cùng model/content revision/status; không sửa raw extraction, canonical content hoặc chunk và không trở thành nguồn Search/RAG. Lỗi chat model được làm sạch, đặt summary `FAILED` nhưng không chặn document `READY`; reindex/reextract thử lại.
- Trang chi tiết User/Admin hiển thị trạng thái hoặc bản tóm tắt sau khi API đã kiểm tra ACL; API không trả nội dung summary cũ khi tài liệu đang xử lý lại. Validation toàn repository: lint, typecheck, 223 unit tests, 87 integration tests và production build PASS.

### F03 — Tài liệu mở gần đây — 2026-09-10

- Trang chi tiết User/Admin ghi nhận lần mở bằng endpoint idempotent; collection chỉ có một bản ghi cho mỗi cặp user/document và cập nhật `opened_at` khi mở lại.
- Kho tài liệu hiển thị tối đa 8 tài liệu gần đây theo tài khoản. MongoDB join lại document và áp ACL/trạng thái hiện tại trước khi trả nên tài liệu đã xóa hoặc bị thu hồi quyền không bị lộ; link Admin/User giữ đúng không gian điều hướng.
- Trang chi tiết nay tải trực tiếp `GET /documents/{id}` thay vì tìm trong trang đầu của danh sách, tránh lỗi không mở được tài liệu ở trang phân trang sau. Validation toàn repository: lint, typecheck, 210 unit tests, 86 integration tests và production build PASS.

### F01 — NKS là nguồn đăng nhập và hồ sơ — 2026-09-10

- Đối chiếu code tham chiếu `bansaoprofile`: sau login, backend dùng access token NKS gọi `POST /api/nks/user`, ưu tiên payload `User Info` và trả snapshot đã lọc gồm tên/avatar/email/điện thoại/giới thiệu/giới tính/ngày sinh/nơi sinh. Token NKS không đi xuống frontend, không lưu MongoDB và không ghi log.
- Login NKS thành công đánh dấu record `auth_source=NKS`, đồng bộ tên và phục hồi `ACTIVE` nếu trạng thái local cũ mâu thuẫn. Từ đó tài khoản không fallback mật khẩu local; Admin API/UI không cho khóa/mở riêng mà hiển thị `NKS quản lý` (`409` nếu gọi trực tiếp).
- Alias local `NKS_LOCAL_ADMIN_USERNAME` được đổi ngược thành `NKS_ADMIN_IDENTIFIER` trước khi gọi endpoint NKS; Admin có thể đăng nhập bằng email NKS hoặc alias local mà không gửi nhầm username MongoDB sang upstream.
- Header mở trang `/profile` responsive. Người dùng NKS có thể làm mới/cập nhật thông tin, avatar, CCCD và đổi mật khẩu qua proxy backend theo bốn endpoint của code tham chiếu; tài khoản LOCAL nhận `409`. Ảnh được giới hạn MIME và decoded bytes, còn đổi mật khẩu thu hồi JWT và buộc đăng nhập lại.
- Access token NKS không đi xuống frontend, không lưu MongoDB hoặc log; nó chỉ nằm trong RAM backend với TTL bằng JWT. Sau API restart hoặc khi request sang instance không giữ phiên, người dùng phải đăng nhập lại. Dự án tham chiếu vẫn không cung cấp contract quản trị tài khoản hàng loạt nên không giả lập đồng bộ danh sách.
- Bổ sung toàn bộ config URL profile/update và giới hạn ảnh, field dữ liệu/API `auth_source`, unit test mapping/proxy/token/failure và integration test đủ luồng profile cùng thu hồi phiên. Validation toàn repository: lint, typecheck, 210 unit tests, 85 integration tests và production build PASS.

### F03 — Grid/List cho kho tài liệu — 2026-09-10

- Kho tài liệu User và Admin có nút chuyển Grid/List, lưu lựa chọn trong localStorage. List hiển thị tên/mã, loại tệp, kích thước, ngày cập nhật và đúng thao tác theo vai trò; không thay đổi ACL, filter, sort hoặc phân trang.
- Bổ sung helper/test độc lập cho parse lựa chọn, format kích thước và ngày. Validation toàn repository: lint, typecheck, 210 unit tests, 85 integration tests và production build PASS.

### F06 — Tìm theo tên và nội dung tài liệu — 2026-09-10

- Ô tìm kiếm tại Kho tài liệu chuyển sang Search keyword khi có truy vấn: tìm `document_code`/`title`/`description` và chunk nội dung, hiển thị excerpt cùng mục/trang/loại match; khi xóa truy vấn, trang trở lại danh sách tài liệu và sort tên/ngày hiện có.
- Search tiếp tục lấy tập document `READY` trong quyền trước candidate retrieval. Bộ lọc phòng ban/danh mục/loại tệp chỉ thu hẹp tập này; nhóm `DOC/DOCX` và `XLS/XLSX` dùng `file_types` với OR trong nhóm, AND với các chiều còn lại. `file_type` cũ vẫn tương thích và xung đột hai kiểu tham số trả `400`.
- Unit test bao phủ query UI keyword và nhóm spreadsheet; integration test bao phủ nhóm định dạng, ACL/READY, input sai, unauthenticated, dependency failure và rate limit. Validation toàn repository: lint, typecheck, 206 unit tests, 83 integration tests và production build PASS.

### F03 — Làm lại UX bộ lọc — 2026-09-10

- Filter User/Admin giữ tìm kiếm và sort ở hàng chính; filter metadata đóng/mở không làm mất draft, badge hiển thị số chiều đang áp dụng và thông báo trạng thái dùng `aria-live`.
- Các thao tác `Bộ lọc` và `Áp dụng` luôn truy cập được; `Xóa bộ lọc` được ẩn khi cả draft lẫn bộ lọc đang áp dụng ở mặc định, xuất hiện khi người dùng bắt đầu nhập/chọn điều kiện hoặc đổi sắp xếp. Reset xóa cả filter/sort và thu gọn panel. Toolbar có breakpoint desktop/tablet/mobile riêng, wrap theo grid có kiểm soát nên không còn dựa vào số cột ít hơn số control.
- Unit test bao phủ đếm điều kiện, bỏ qua query chỉ có khoảng trắng, gộp khoảng ngày thành một chiều và nhận biết sort khác mặc định.
- Validation toàn repository: lint, typecheck, 201 unit tests, 79 integration tests và production build PASS. Browser tích hợp không có instance trong phiên nên chưa chụp visual regression tự động; cần smoke test desktop/mobile khi có browser runtime.

### F03 — AND filter và nhóm định dạng tương đương — 2026-09-10

- List tài liệu AND các chiều query/phòng ban/danh mục/trạng thái/nhóm loại tệp/quyền/khoảng ngày với ACL trước count và phân trang; các định dạng trong cùng `file_types` dùng OR bằng truy vấn MongoDB `$in`.
- UI User/Admin dùng catalog chung từ `@document-rag/contracts`: `PDF`, `DOC/DOCX`, `XLS/XLSX`; không còn lặp danh sách extension riêng trong component. Client cũ dùng `file_type` đơn vẫn tương thích, còn gửi đồng thời `file_type` và `file_types` bị từ chối `400` để tránh semantics mơ hồ.
- OpenAPI và đặc tả F03 đã cập nhật; integration test bao phủ XLS/XLSX, AND giữa nhiều chiều, ACL, client cũ, input sai và unauthenticated.
- Validation toàn repository: lint, typecheck, 200 unit tests, 79 integration tests và production build PASS.

### F03 — Sắp xếp danh sách tài liệu — 2026-09-10

- API danh sách tài liệu nhận `sort_by=created_at|title` và `sort_order=asc|desc`, validate strict và giữ mặc định tài liệu mới tạo trước để tương thích client cũ.
- Trang tài liệu User/Admin có lựa chọn `Tên A → Z` và `Tên Z → A`; việc sắp xếp chạy tại MongoDB trước phân trang, sau ACL/filter, dùng collation tiếng Việt, numeric ordering và tie-break `_id` ổn định.
- OpenAPI và đặc tả F03 đã được cập nhật theo hợp đồng mới; cấu trúc field/order cho phép bổ sung `updated_at` sau này mà không đổi cách biểu diễn chiều sắp xếp.
- Validation toàn repository: lint, typecheck, 199 unit tests, 78 integration tests và production build PASS.

### F03 — Thu gọn kết quả tìm trong XLS/XLSX — 2026-09-08

- Kết quả tìm trong tài liệu XLS/XLSX ở trang chi tiết User/Admin luôn dùng đoạn trích thu gọn và không còn hiển thị nút `Mở rộng`/`Thu gọn`; PDF/DOC/DOCX giữ nguyên khả năng mở rộng toàn đoạn.
- Validation toàn repository: lint, typecheck, 199 unit tests, 77 integration tests và production build PASS.

### F03 — Sửa lỗi hiển thị XLSX — 2026-09-08

- Trang chi tiết User/Admin không còn truy cập bảng trước khi bảng đầu tiên của workbook được thêm vào danh sách trình bày; XLSX bắt đầu bằng phần tử bảng không còn gây client-side exception.
- Thêm regression test cho trạng thái chưa có bảng trước và các trạng thái ghép/không ghép hợp lệ.
- Validation toàn repository: lint, typecheck, 192 unit tests, 77 integration tests và production build PASS.

### F01 — Căn phải định danh tài khoản — 2026-09-08

- Avatar và tên hiển thị của tài khoản được căn về mép phải header trên cả giao diện User và Admin, kể cả khi header không có nội dung tìm kiếm.
- Validation toàn repository: lint, typecheck, 191 unit tests, 77 integration tests và production build PASS.

### F01 — Sửa biểu mẫu tạo tài khoản — 2026-09-08

- Form Admin dùng `select` cho vai trò và phòng ban thay vì cho nhập tự do; khi tạo `USER`, phòng ban hoạt động là bắt buộc đúng với validation backend. Giới hạn username, password và tên hiển thị được đồng bộ với API.
- UI đọc mã/trạng thái/thông tin lỗi từ API để phân biệt dữ liệu sai, tài khoản trùng, hết phiên, thiếu quyền và lỗi hệ thống; nút gửi có trạng thái chờ và chặn gửi lặp.

### F03 — Tìm kiếm và lọc danh sách tài liệu — 2026-09-07

- Trang `/documents` và `/admin/documents` mặc định chỉ hiện ô tìm tương đối theo tên tài liệu; nút `Thêm` mới mở phòng ban, danh mục, loại tệp và trạng thái dành cho Admin. UI không hiển thị bộ lọc quyền truy cập hoặc khoảng ngày.
- `GET /documents` validate toàn bộ query, ghép bộ lọc với ACL trước count/phân trang; User vẫn chỉ nhận tài liệu `READY` có quyền. `query` chỉ khớp một phần `title`, không tìm mã hoặc mô tả.
- UI hiển thị tổng kết quả, trạng thái rỗng, áp dụng/xóa lọc và phân trang; polling trạng thái ở Admin giữ nguyên bộ lọc đang dùng.
- Thanh tìm nội dung đã được bỏ khỏi header; `/search` và `/admin/search` cũ chuyển hướng về kho tương ứng. Trang chi tiết tài liệu READY của User/Admin mở mặc định ở `Xem văn bản có liên kết` và chỉ tại chế độ này mới hiện form tìm keyword tương đối/tuyệt đối ở phía trên. Trước khi tìm chỉ hiện nội dung toàn chiều rộng; sau khi submit mới chia danh sách kết quả 45% và nội dung 55%. Kết quả có tổng vị trí, tên mục, trang, excerpt và nút mở rộng toàn đoạn, không hiện tổng tài liệu. Chỉ PDF có thêm nút `Xem văn bản gốc`; các định dạng khác không hiện nút này.
- Phân trang ở danh sách tài liệu User/Admin được neo cuối vùng nội dung để nằm ngang đáy với nút đăng xuất khi danh sách ngắn. Nút phân trang, nút bộ lọc, ô nhập và ô chọn dùng chung chiều cao 44px cùng bảng màu xanh dương/xám đậm.
- Trang chi tiết Admin ẩn biểu mẫu `Thêm liên kết` khi chuyển sang `Xem văn bản gốc`; danh sách liên kết hiện có vẫn được giữ để tham khảo. Biểu mẫu tạo liên kết chỉ xuất hiện trong `Xem văn bản có liên kết`.
- Integration test bao phủ tổ hợp filter hợp lệ, query/ID/khoảng ngày sai, chưa xác thực, tài liệu ngoài quyền, tập rỗng và request lặp lại ổn định. Validation: lint, typecheck, 191 unit tests, 77 integration tests và production build PASS.

### F03 — Viewer PDF.js và PDF rendition — 2026-09-07

- Trang chi tiết User/Admin dựng PDF bằng PDF.js với text layer, phân trang và zoom; không còn phụ thuộc PDF iframe của trình duyệt.
- Next.js 14 dùng exact alias `pdfjs-dist$` tới bundle minify để tránh biến nội bộ `__webpack_require__` của PDF.js xung đột với development wrapper; deep import worker không bị alias nên vẫn được bundle riêng và không còn lỗi `Object.defineProperty called on non-object`.
- PDF dùng byte gốc; DOC/DOCX/XLS/XLSX được LibreOffice headless chuyển thành PDF rendition tạm và cùng hiển thị qua PDF.js. ONLYOFFICE và grant tải riêng đã được loại bỏ.
- Endpoint `/documents/{documentId}/preview` bắt buộc JWT, READY và ACL; converter dùng tên/profile tạm do server sinh, timeout/giới hạn đầu ra cấu hình qua môi trường và không sửa tệp gốc.
- `StructuredDocument` tiếp tục phục vụ nội dung ngữ nghĩa, Search/RAG và chỉnh sửa canonical; không còn là nguồn duy nhất cho bản trình bày trung thực. Quan hệ chính thức vẫn ở cấp toàn tài liệu và hiển thị cạnh trang chi tiết.
- Chế độ `Nội dung trích xuất (AI/Search)` được chuẩn hóa riêng: hierarchy dựa trên type/`heading_level`, typography 16px nhất quán, bỏ source geometry dễ vỡ, bảng không còn regex hành chính hoặc tỷ lệ 38/62 theo một mẫu và chỉ gộp continuation khi hai header liền kề trùng hoàn toàn. Bản trình bày PDF có liên kết không thay đổi bởi chỉnh sửa này.
- Validation toàn repository: lint, typecheck, 186 unit tests, 76 integration tests, production build và OpenAPI YAML parse đều PASS.

### F01 — Driver xác thực Admin NKS — 2026-09-03

- `ADMIN_AUTH_DRIVER=local` giữ đăng nhập MongoDB/bcrypt cũ; `nks` ánh xạ Admin allowlist và xác thực ngoài qua endpoint cấu hình bằng multipart form-data. Tài khoản `ACTIVE` khác dùng bcrypt trước và thử NKS bằng username/email nếu mật khẩu local không khớp; response NKS phải có `access_token` mới được chấp nhận. Kiểm tra trực tiếp ngày 2026-09-03 xác nhận `/api/nks/user/login` trả đăng nhập hợp lệ, còn `/api/user/login` trong DOCX trả 404.
- Backend không trả hoặc log credential/upstream response; thành công vẫn phát JWT nội bộ để giữ nguyên middleware phân quyền và thu hồi token.
- Form và API login nhận cả username/email cùng mật khẩu NKS ngắn hơn 8 ký tự; việc tạo/cập nhật mật khẩu nội bộ vẫn giữ tối thiểu 8 ký tự.
- Tên hiển thị và avatar trên header lấy từ profile response NKS, lưu theo phiên trình duyệt; thiếu field hoặc ảnh lỗi thì fallback về tên/chữ cái từ tài khoản nội bộ.
- Hỗ trợ allowlist nhiều Admin qua `NKS_ADMIN_IDENTIFIERS` và lệnh idempotent `npm run sync:nks-admins`; ngày 2026-09-03 đã đồng bộ 13 identifier từ tài liệu NKS thành `ACTIVE/ADMIN` trên Atlas (lần đầu tạo 13, lần hai giữ nguyên 13).
- Validation: `npm run lint`, `npm run typecheck`, `npm run test` (170 test), `npm run test:integration` (72 test) và `npm run build` đều PASS. Kiểm tra trực tiếp endpoint NKS mẫu trả 200/có token; API cục bộ đăng nhập `user_tchc` trả 200 và tài khoản NKS mẫu trả 200/role `ADMIN`.

### F06 — Thanh tìm kiếm trên header — 2026-09-03

- Thanh tìm kiếm của User/Admin nằm trên header, cùng hàng với định danh tài khoản; mục Tìm kiếm không còn nằm ngang cấp với các chức năng trong menu dọc.
- Tìm từ trang bất kỳ điều hướng đến trang Search đúng vai trò và tự chạy truy vấn; tại trang Search, nút mở bộ lọc và nút tìm kiếm vẫn nằm cùng thanh header.
- Validation: `npm run lint`, `npm run typecheck`, `npm run test` (158 test), `npm run test:integration` (69 test) và `npm run build` đều PASS.

### F03/F04 — Viewer PDF/DOC/DOCX bám trái — 2026-09-03

- Viewer văn bản có liên kết của User/Admin ép text, table cell, caption và ảnh/trang scan của PDF, DOC, DOCX sang trái; không sửa canonical/source alignment trong MongoDB.
- XLS/XLSX tiếp tục giữ cách trình bày và alignment nguồn hiện có.
- Validation toàn repository: lint, typecheck, 158 unit tests, 69 integration tests và production build đều PASS.

### F03 — Local/Google Drive storage abstraction — 2026-09-03

- Upload, download, media extraction, cleanup và processing dùng chung `StorageService`; domain không phụ thuộc filesystem hoặc Google SDK.
- `STORAGE_DRIVER=local` giữ hành vi cũ. `STORAGE_DRIVER=google_drive` xác thực OAuth refresh token của tài khoản vận hành độc lập và lưu Drive file ID trong `documents.storage_key`, không lưu local path/public URL.
- Google Drive adapter tạo tên lưu ngẫu nhiên, đặt file trong đúng folder cấu hình, hỗ trợ Shared Drive flags, kiểm tra opaque file ID và coi delete 404 là idempotent.
- Validation toàn repository: lint, typecheck, 151 unit tests, 69 integration tests và production build đều PASS.

### F04 — OCR cơ bản và ảnh trong tài liệu — 2026-09-02

- Khi bật `OCR_ENABLED`, PDF page dưới ngưỡng text được render JPEG và chép lại nguyên văn qua model ảnh Ollama; có giới hạn số trang, timeout và retry hữu hạn. Ảnh nhúng DOCX được giữ thành element `image` gần block nguồn và OCR text đi qua semantic/chunk như nội dung có provenance.
- Viewer User/Admin tải ảnh bằng Bearer token qua endpoint media. Backend kiểm tra ACL tài liệu trước, chỉ giải mã opaque DOCX reference trong `word/media` hoặc số trang PDF hợp lệ; ảnh vẫn nằm trong tệp gốc, không nhúng base64 vào MongoDB.
- OCR nâng cao, handwriting, deskew và nhận dạng bảng từ ảnh vẫn ngoài phạm vi.
- Parser mới là PDF `4.2.0-ocr-media` và DOCX `2.3.0-ocr-media`; validation toàn repository: lint/typecheck/build PASS, 143 unit tests và 69 integration tests PASS.

### F04/F06 — Structure-first PDF pipeline và Search workspace — 2026-09-02

- PDF layout reconstruction tách các segment cùng baseline theo khoảng trống, nhận diện column/region và spanning boundary trước khi gán reading order; các baseline có từ ba vùng lặp lại được giữ thành table row thay vì bị đọc theo cột. Parser `4.2.0-ocr-media` giữ logic layout `4.1.1`, dùng đúng legacy `getViewport(scale)` của pdf.js để page width/height luôn hữu hạn và nhận diện alignment theo cả page center lẫn column lane. Canonical giữ union `bbox` cùng `source_bboxes`, `source_line_ids`, `region_id`, `column_index` và alignment để không mất hình học nguồn.
- DOCX parser `2.1.0-structured-lines` bảo toàn paragraph/explicit break trong table cell. Document `6a97984da2a8246ce9ccb17b` đã re-extract từ tệp gốc, trở lại `READY` ở attempt 2 và header hai cột giữ đúng các dòng thay vì flatten ngang.
- Viewer văn bản có liên kết User/Admin dùng chung presentation component: giữ nguyên mỗi canonical block và line break thay vì tự nối paragraph bằng heuristic; bỏ qua source font-size PDF bất thường dưới 7pt/trên 36pt; phân loại bảng theo hình dạng thành layout header/footer, key-value hoặc data. Khi bảng có `headers/normalized_rows`, viewer dựng từ canonical cells thay vì `rows` raw/debug, hỗ trợ group row/rowspan/colspan, sticky header và page provenance; nhờ vậy repair cột và repeated-header removal được phản ánh đúng trên UI. Bảng key-value không viền, label in đậm; data table có header và zebra rows; header hành chính 38/62 vẫn responsive. Style bold/italic/underline/alignment có trong canonical được bảo toàn và block căn giữa/phải không còn thừa first-line indent.
- Với XLS/XLSX nhiều sheet, viewer văn bản có liên kết của User/Admin hiển thị tab theo `sheet_name`, chỉ render và merge bảng trong sheet đang chọn; khi mở kết quả tìm kiếm, viewer tự chọn sheet chứa `element_id` nguồn nên không dồn hoặc ghép nhầm dữ liệu giữa các sheet.
- XLS/XLSX parser `2.0.1-used-range` bỏ các hàng/cột chỉ kéo dài `!ref` do định dạng nhưng không có giá trị hoặc formula, vẫn mở rộng tới biên merged cell có nội dung và không nhân bản master text sang các ô bị merge phủ. Viewer đồng thời cắt trailing empty columns và dựng lại colspan từ rich cells để dữ liệu canonical cũ như document `6a97ad25ad2c949847c51806` không còn 17 cột J–Z rỗng.
- Canonical source formatting hỗ trợ `runs` cho inline bold/italic/underline và block style gồm line spacing, space before/after, left/right/first-line indent. DOCX parser `2.3.0-ocr-media` giữ OOXML paragraph/run properties của `2.2.0` và bổ sung ảnh/OCR; PDF giữ emphasis/alignment cùng khoảng cách và indent suy ra từ layout; XLS/XLSX truyền cell style khi SheetJS cung cấp. Viewer User/Admin áp dụng cùng guard giới hạn, còn DOC cũ giữ fallback an toàn.
- Document PDF `6a8c5a7d4375e9d783360280` (`dkmh.pdf`) đã được đối chiếu bằng render bản gốc và re-extract từ private storage; hiện `READY` ở attempt 5 với parser `4.1.1-layout-physical+structure-2`, page geometry `594.95996 × 841.91998`, title/subtitle căn giữa, bảng thông tin `3 × 4` và bảng môn học `11 × 7` tách biệt.
- Document PDF `6a97a991300808d6827396fb` (`D22KTPM01.pdf`) đã được render/đối chiếu đủ hai trang và re-index; hiện `READY` ở attempt 3. Viewer projection có đúng 1 header, 1 group row, 55 data rows, không repeated header; row 11/55 lần lượt là `Trần Thanh Phương` và `Nguyễn Văn Cường`, row 55 giữ provenance page 2. Normalizer loại whitespace trước Unicode combining mark và nhánh re-index force-normalize từ raw rows để các rule migration mới áp dụng được cho canonical cũ.
- PDF extractor phát physical line riêng cùng bbox/font thay vì coi parser block là logical paragraph. `StructureNormalizer` chạy ngay sau extraction, chỉ nối continuation khi source order/type, trạng thái kết câu, chữ mở đầu và layout tương thích; không nối qua heading/list marker/table/page hoặc list item đã kết thúc. Khi nối dòng, gạch nối dính vào từ được coi là word-break, còn dấu gạch có khoảng trắng dùng nối hai vế được giữ khoảng trắng phía sau kể cả vế sau viết hoa. Marker cấp con `+`, `->`, `=>`, `➔`, `→` và ký tự mũi tên PDF U+F0E2 được nhận là list; tiêu đề dạng `a- ...:` được nhận đúng. Parser logical được nâng lên `structure-4`.
- Tài liệu Atlas `6a99a09e959461ce22d788b6` đã được audit ở trạng thái `READY` (4 trang/20 chunks): phát hiện câu bị tách tại dấu `–`, `a- ...:` sai loại, marker `+`/arrow sai loại và tên multipart mojibake. Tên metadata đã được sửa có điều kiện thành `NGƯỜI LÁI ĐÒ SÔNG ĐÀ.pdf`; canonical cần re-extract sau khi deploy parser mới.
- Validation sau thay đổi phân biệt dấu gạch/marker và filename UTF-8: lint, typecheck và production build PASS; 181 unit tests và 73 integration tests PASS.
- Physical IDs được giữ trong canonical `source_element_ids`; SemanticConverter và chunk tiếp tục mang các ID này để Search viewer định vị nguồn mà không dựa vào `chunk_index`.
- `document_extractions` lưu thêm `raw_structured_document` để audit physical output; `document_contents` giữ logical canonical output; `document_chunks` và embedding vẫn là dữ liệu dẫn xuất.
- Chunker hiện tại đã đúng structure-first: heading/table tạo boundary, paragraph ngắn chỉ gom trong semantic group, whole-block overlap được ưu tiên, fixed word windows chỉ dùng cho block quá giới hạn và mỗi normalized table row là atomic chunk. `CHUNK_SIZE_WORDS=700` là max word budget, không phải target/minimum/model tokens.
- Có CLI developer `npm run inspect:pipeline -- <file> [maxWords] [overlapWords]` xuất raw/physical/logical/semantic/chunk mà không ghi DB hoặc gọi embedding.
- Search UI giữ kết quả trái/viewer phải, collapse/expand theo document, excerpt mở rộng theo canonical source và mở viewer theo `document_id + element_ids`; query/nội dung highlight chỉ ở session storage.
- Validation gần nhất trước bổ sung hanging-indent: 106 unit tests và 67 integration tests PASS; kết quả gate cuối được ghi ở bàn giao.
- Bổ sung hanging-indent normalization theo tỷ lệ font cho wrapped list, continuation viết hoa có full-column evidence, numeric-hyphen subheading và grouping parent/child heading để tránh orphan chunk.
- Reprocess kiểm chứng document `6a965ad3cd58c02389d90cda`: `READY`, processing attempt 2, chunk count giảm 41 xuống 20; chunk đầu 175 từ giữ trọn title/author/section `I. TÁC GIẢ` và ba list item cùng provenance.
- Validation của mốc structure/search trước OCR: lint, typecheck, 134 unit tests, 68 integration tests và production build toàn workspace PASS.

### F04 — Chuẩn hóa bảng hậu extraction

- Thêm `TableNormalizer` giữa extractor và `document_contents`: NFC, normalize header, phân loại `group_header`/`data`, biểu diễn cell column/text/rowspan/colspan và giữ raw cells để đối chiếu.
- Repair rule 13-digit ID chỉ kích hoạt khi header có cột mã sinh viên/họ tên; text tên bị chia cell được nối trước NFC. Row mơ hồ không bị đoán và được đánh dấu `needs_review`.
- Sparse row có nhãn group hoặc span thật được biểu diễn bằng một merged cell; empty value thật vẫn là cell `1x1`.
- Bảng ở trang kế tiếp có cùng normalized header/schema được merge thành logical table; repeated header bị loại khỏi data rows, mỗi row có stable ID/page/source element/source row index.
- `SemanticConverter` chỉ đọc `normalized_rows` khi có và phát một `table_row` semantic block cho mỗi data row. `Chunker` giữ mỗi row thành một atomic chunk, không overlap row trước/sau, đồng thời lưu `table_id` và `source_row_ids`.
- Re-index từ nội dung cũ ghi lại normalized canonical `document_contents` bằng lease guard trước khi tạo embedding; Admin edit cũng tái-normalize trước compare-and-set.
- Geometry repair PDF chưa bật: PDF.js có word coordinates nhưng pipeline hiện loại word trong bbox bảng, còn bridge Camelot chỉ trả `table.data` và bbox toàn bảng, không trả cell boundary/word bbox/span.

### F06 — Tìm kiếm

- Search mã chữ-số có nhánh literal an toàn bên cạnh Mongo `$text`, nên truy vấn prefix như `D22` tìm được chunk chứa `D22KTPM01`; response đếm `occurrence_count` theo chunk và `meta.total_occurrences` thay vì giả mỗi lần xuất hiện là một kết quả độc lập.
- Chunk dẫn xuất lưu `element_ids`, `content_type`, `heading_path`, số/tên mục, `token_count`, document version và content revision; Search API/UI đưa provenance này ra sau khi lọc quyền.
- `document_contents` là source of truth cho nội dung có cấu trúc. Chỉnh sửa hoặc `POST /documents/{id}/process/reindex` chuyển document sang `PENDING`, rồi worker tái tạo chunk/embedding từ content revision hiện hành trước khi trả lại `READY`.
- Thêm `GET /api/v1/search` với validation strict, phân trang, filter phòng ban/danh mục/loại tệp và rate limit theo user.
- `MongoSearchRepository` lấy tập document `READY` có quyền bằng `DocumentAccessService` trước, sau đó mới chạy text query hoặc `$vectorSearch` với pre-filter `document_id`.
- Hỗ trợ `KEYWORD`, `SEMANTIC`, `HYBRID`; hybrid dùng RRF theo `SEARCH_RRF_K`, tie-break ổn định và loại trùng theo candidate key.
- Keyword tìm cả metadata document và nội dung chunk; một tài liệu có thể trả nhiều excerpt theo các vị trí khớp và `meta.total` đếm số match.
- Semantic/hybrid validate số lượng, dimensions và finite embedding; tập quyền rỗng không gọi Ollama; lỗi dependency trả 503 và keyword không bị phụ thuộc Ollama.
- Response không trả embedding/chunk đầy đủ/ACL/storage key; excerpt được làm sạch, giới hạn độ dài, ưu tiên trọn câu/mệnh đề, không cắt đôi từ và React render escaped.
- Chuẩn hóa readable text sửa các ranh giới parser làm dính trong excerpt hiện có và semantic text mới, đồng thời bảo toàn version/số thập phân/ngày/URL.
- Dấu ngoặc kép phân biệt ý định ở mọi mode: `"Sông Đà"` tìm tuyệt đối theo nguyên cụm và không trộn vector candidate, còn `Sông Đà` giữ cách tìm tương đối của mode đã chọn; HYBRID hợp nhất keyword/semantic theo RRF cho truy vấn không bao ngoặc.
- UI tìm kiếm nhiều tài liệu cũ tại `/search` và `/admin/search` đã được thay bằng redirect theo yêu cầu ngày 2026-09-07. Contract backend ba mode vẫn còn để không phá consumer API; giao diện hiện chỉ tìm nội dung keyword trong tài liệu đang mở.
- Khi mở từ Search, tài liệu xuất hiện trong panel phải nên form và kết quả Search không mất; bố cục desktop chia danh sách/viewer theo tỷ lệ 45/55 và màn hình hẹp xếp dọc. Panel embedded chỉ render bản văn bản có liên kết, không mang theo layout/metadata/thao tác/relation UI của trang chi tiết; viewer tìm element nguồn theo `element_ids` (fallback theo trang), rồi cuộn tới cụm khớp được tô nổi bật. Context mở kết quả và cụm highlight chỉ lưu tạm trong `sessionStorage`, không tạo relation/anchor chính thức và không đưa truy vấn lên URL.
- Search response trả định danh/chỉ số chunk an toàn sau lọc quyền và `total_matches`/`total_documents`; không giả metadata match thành chunk và vẫn không trả chunk đầy đủ hoặc embedding.
- Unit/integration test bao phủ ranking/RRF, nhiều chunk cùng document, provenance, invalid query, unauthenticated, ACL giữa phòng ban, trạng thái/deleted, filter, Ollama lỗi/embedding sai và rate limit.
- Validation toàn repository sau khi hoàn thiện P0 Search: lint/typecheck/build PASS; 99 unit test và 67 integration test PASS.

### Sửa thao tác trạng thái phòng ban — 2026-08-25

- Trang Admin cập nhật trực tiếp bản ghi sau khi `PATCH /departments/{departmentId}` thành công và chặn gửi lặp trong lúc yêu cầu đang chạy.
- Lỗi validation/conflict từ API được hiển thị trên trang, gồm trường hợp phòng ban còn User active hoặc tài liệu chưa xóa; không còn tình trạng thao tác thất bại nhưng không có phản hồi.
- Bổ sung integration test cho khóa/mở khóa thành công, trạng thái sai, User không đủ quyền và giữ nguyên conflict khi phòng ban đang được sử dụng.
- Validation toàn repository: lint, typecheck và build PASS; 96 unit test và 67 integration test PASS.

### Cải thiện chunking F04 — 2026-08-23

- Chunker gom các paragraph ngắn trong cùng section, giữ dấu ngắt đoạn trong `content` và tổng hợp provenance trang/element thay vì tạo một chunk cho từng element.
- Heading mở section mới và được lặp lại khi một section dài phải chia nhiều chunk; list và bảng giữ ranh giới cấu trúc riêng.
- Overlap ưu tiên paragraph hoàn chỉnh; block đơn lẻ quá dài vẫn dùng cửa sổ cố định để bảo đảm giới hạn.
- Bảng quá dài được chia theo hàng và lặp nhãn `Bảng dữ liệu:`; không ghép bảng với paragraph xung quanh.
- `SemanticConverter` giữ nguyên chữ của heading, truyền `heading_path` vào chunk và loại header/footer ngắn lặp y hệt ở vùng biên trên đủ nhiều trang; raw extraction không bị thay đổi.
- Bổ sung unit test cho paragraph merging, heading boundary/repetition, overlap nguyên đoạn, table boundary/row split và repeated-margin cleanup.
- Validation: lint, typecheck, 65 unit test, 42 integration test và production build đều PASS.

### F05 — Quản lý liên kết tài liệu
- Đã thêm model/DTO cho relations.
- Đã thêm `RelationService` (có logic chống vòng lặp cho loại quan hệ REPLACES) và `MongoRelationRepository`.
- Đã thêm endpoints `/api/v1/documents/:documentId/relations` (tạo/liệt kê quan hệ), DELETE `/api/v1/document-relations/:id`.
- Đã cập nhật workflow trích xuất nội dung PDF để xuất cấu trúc (`StructuredDocument`) với các phần tử `heading`, `paragraph`, `table` qua toạ độ X/Y bằng thư viện `pdf.js` (`pdf-parse`).
- Chuyển cấu trúc tài liệu sang các đoạn nội dung ngữ nghĩa (`SemanticConverter`) giúp cải thiện chất lượng embedding.
- Relation chính thức chỉ do Admin tạo; pipeline xử lý không tự phát hiện hoặc tự tạo liên kết.
- API/model/UI relation hỗ trợ đích là một tài liệu nội bộ hoặc URL tài liệu công khai HTTP(S); hệ thống không tải hay lập chỉ mục URL ngoài.
- Audit tạo/xóa relation lưu source ID, target ID và loại relation trong metadata.
- Tích hợp access control (chỉ xem được nếu user có quyền đọc).
- UI: đã tạo trang quản trị `/admin/documents/[documentId]` và trang cho user `/documents/[documentId]` để hiển thị chi tiết và quản lý các quan hệ tài liệu (REFERENCES, REPLACES, RELATED, ATTACHMENT).
- Typecheck, unit test và integration test PASS cho F05.

### Kiểm tra và sửa lỗi 2026-08-21

- Sửa viewer Admin/User để từ khóa của relation URL ngoài và mục relation trong danh sách mở đúng URL HTTP(S) ở tab mới với `noopener noreferrer`.
- Bổ sung trình chỉnh sửa bản văn bản có liên kết cho Admin: sửa nhiều trang, đoạn/tiêu đề/danh sách/bảng, định dạng block, sắp xếp và lưu/hủy.
- Điểm vào chỉnh sửa hiện được ẩn trên UI theo yêu cầu trực tiếp ngày 2026-08-21; implementation và API được giữ lại để có thể bật lại nhanh khi được yêu cầu.
- API `PATCH /documents/{documentId}/structured-document` validate body nghiêm, chặn User, kiểm tra document ID và dùng revision để trả `409` khi lưu từ phiên cũ.
- Bản chỉnh sửa cập nhật `document_contents.structured_document` và content revision; tệp gốc/raw extraction không đổi, còn chunk/embedding được tái tạo bất đồng bộ từ nội dung mới trước khi tài liệu trở lại `READY`.
- Kết quả sau sub-feature chỉnh sửa văn bản: lint/typecheck/build PASS; 58 unit test và 42 integration test PASS.
- Đồng bộ `ProcessingRepository` test double với contract structured-document mới.
- Sửa các lỗi lint trong extractor và dependency của React Hook tải danh sách tài liệu.
- Loại bỏ luồng tự tạo relation; bổ sung relation URL ngoài theo yêu cầu đã xác nhận và cập nhật `SCOPE_DEMO_1.md`, F05, Data Model, OpenAPI.
- Kết quả: lint/typecheck/build PASS; 58 unit test và 36 integration test PASS.

- Worker claim `PENDING` bằng lease/attempt, xác minh checksum, trích xuất PDF/DOCX/DOC/XLSX, lưu bản raw có checksum, chuẩn hóa tối thiểu và tạo chunk overlap kèm provenance/hash.
- Ghi đè phương thức chunking hỗ trợ cấu trúc theo element (`table` không bị cắt tùy ý nếu không cần thiết).
- Adapter Ollama gửi batch với timeout/backoff/retry hữu hạn; pipeline kiểm tra count, dimensions và số hữu hạn trước khi ghi.
- Chunk mang `processing_attempt`; repository kiểm tra lease trước/sau write, dọn attempt cũ, chống trùng bằng unique index và chỉ commit `READY` khi đầy đủ.
- Startup phục hồi lease hết hạn thành `FAILED/PROCESSING_STALE` và enqueue tài liệu `PENDING`; queue trong process khử trùng job cùng document.
- Metrics/log tối thiểu không chứa nội dung; parser, normalization, chunk, queue, embedding và recovery có unit test.

### F03

- Đã thêm model/DTO tài liệu, private local storage, MongoDB repository/index và đầy đủ endpoint list/detail/upload/download/update/delete/retry.
- Upload multipart stream vào tệp tạm có giới hạn bằng Multer; kiểm tra role Admin, extension/MIME/magic bytes, PDF mã hóa, cấu trúc/macro DOCX, kích thước, checksum SHA-256 và metadata trước khi tạo `PENDING`.
- Tên tệp UTF-8 trong multipart được sửa decode latin1 một cách lossless trước validation/lưu metadata; tên tiếng Việt không còn bị mojibake trên Node/Render.
- User list/detail/download dùng `DocumentAccessService`; Admin có thể quản lý mọi trạng thái chưa xóa.
- Audit đủ năm sự kiện F03; retry `FAILED` dùng compare-and-set nguyên tử, enqueue lỗi đưa tài liệu về `FAILED` an toàn.
- Soft-delete ẩn tài liệu ngay; cleanup storage/chunk/relation cập nhật `cleanup_pending`, giữ lỗi an toàn và hỗ trợ maintenance retry.
- UI `/admin/documents` hỗ trợ upload, trạng thái và retry; UI `/documents` chỉ list/download tài liệu trong quyền.
- Storage contract test và integration test bao phủ upload, validation/role, READY access, download, đổi quyền tức thì, retry đồng thời và cleanup lỗi.
- Worker trích xuất/chunk/embedding đã được nối ở phần mã nguồn F04.

### F02

- API phòng ban/danh mục hỗ trợ liệt kê, tạo, xem chi tiết và cập nhật; mã được trim/uppercase và giữ unique kể cả khi bản ghi inactive.
- User đã xác thực chỉ đọc được master data `ACTIVE`; Admin đọc cả inactive và backend độc lập chặn mọi thao tác ghi của User.
- Cây phòng ban kiểm tra parent tồn tại/active, tự tham chiếu và chu trình; không cho deactivate khi còn User active hoặc tài liệu chưa xóa.
- `DocumentAccessService` là nguồn logic chung cho `CONSUME`/`MANAGE`, bao phủ `PUBLIC`, `DEPARTMENT`, `RESTRICTED`, trạng thái User, `READY` và soft-delete.
- MongoDB filter adapter chuyển ID sang `ObjectId` và tạo filter quyền trước retrieval/count; relation target dùng lại đúng query builder này.
- Luồng list tài liệu production đã nối trực tiếp MongoDB ACL adapter, bảo đảm `department_id` và allowlist dùng BSON `ObjectId` thay vì chuỗi.
- Upload/update tài liệu kiểm tra category và owner department đang active; allowlist được khử trùng, kiểm tra department active/user tồn tại và giữ đúng invariant theo access level.
- MongoDB adapter bảo đảm index unique code và index danh sách phòng ban khi API khởi động.
- UI quản trị tối thiểu tại `/admin/departments` và `/admin/categories`; thao tác Admin chỉ hiện sau khi `/auth/me` xác nhận role, còn API vẫn kiểm quyền độc lập.
- OpenAPI bổ sung operation xem chi tiết theo yêu cầu F02; contracts dùng chung có DTO master data và enum quyền/trạng thái tài liệu.
- Test hiện có 39 unit và 24 integration, không cần kết nối Atlas để chạy lặp lại.

### F01

- API `POST /auth/login`, `GET /auth/me`, `GET|POST /users`, `GET|PATCH /users/{userId}` và `PATCH /users/{userId}/status` đúng contract.
- Username được trim/lowercase; body/query/path được validate strict và field thừa bị từ chối.
- Mật khẩu hash bằng bcrypt; JWT có `sub`, `role`, `token_version`, `iat`, `exp`, `jti` và `department_id` khi có.
- Mỗi request bảo vệ tải lại User, kiểm tra `ACTIVE` và `token_version`; thay password/role/department hoặc status thu hồi token cũ.
- Backend chặn User thường khỏi `/users*` và bảo vệ Admin hoạt động cuối cùng khỏi bị khóa/hạ role.
- MongoDB adapter cho `users`, `departments`, `audit_logs`; tạo unique/index theo Data Model khi API khởi động.
- Có tùy chọn `MONGODB_DNS_SERVERS` để xử lý môi trường Node không phân giải được DNS SRV của Atlas; giá trị được validate là danh sách địa chỉ IP.
- Rate limit login lấy từ environment; audit không chứa password hoặc JWT.
- UI có màn hình đăng nhập và trang Admin tối thiểu để liệt kê, tạo, khóa/mở khóa tài khoản.
- Test dùng repository in-memory, không phụ thuộc Atlas hoặc thứ tự chạy: 10 unit và 13 integration tests (gồm 4 integration tests nền F00).
- Có lệnh `npm run seed:demo-users` để nạp idempotent `admin` và `user_tchc`/phòng `TCHC`; mật khẩu bắt buộc lấy từ environment. Hai credential đã được xác minh đăng nhập thành công qua `AuthService` với Atlas.

### F00

- Khởi tạo npm workspaces cho `apps/web`, `apps/api` và `packages/contracts`.
- Cấu hình TypeScript strict, ESLint không warning, Prettier, Jest và build theo dependency order.
- API production/dev chạy được; Web và API được khởi động đồng thời qua `npm run dev`.
- Validate environment tập trung ngay khi API khởi động, không hard-code secret/model/timeout/Top K trong source.
- Có request ID, structured logging không ghi query/body/header nhạy cảm, CORS allowlist, JSON parser, 404 và error handler chuẩn.
- Có `GET /api/v1/health` public đúng OpenAPI.
- Có interface `StorageProvider`, `EmbeddingProvider`, `LlmProvider` và `ProcessingQueue`.
- Unit test bao phủ config hợp lệ, biến bắt buộc bị thiếu và giá trị số sai miền.
- Integration/security test bao phủ health, 404, malformed JSON, CORS, không lộ stack và request ID nhất quán.

## Bước tiếp theo

1. Rotate MongoDB credential từng xuất hiện trong `.env.example` nếu credential đó đã từng có hiệu lực.
2. Cung cấp ít nhất một tệp (PDF, DOCX, DOC, hoặc XLSX) có provenance/verification trong manifest, rồi chạy pipeline thật tới `READY` trên Atlas.
3. Tạo Atlas Vector Search index theo `docs/HANDOFF.md` và xác nhận dimensions khớp model Ollama.

## Blocker

- PDF rendition Office cần acceptance bằng LibreOffice thật trên host/container vận hành; test tự động hiện dùng converter giả để kiểm tra API, ACL và trạng thái mà không phụ thuộc binary hệ thống.
- Không có blocker mã nguồn cho F01; snapshot GitHub dùng lịch sử sạch, không chứa commit cũ có credential.
- Không có blocker mã nguồn cho F02. Test integration MongoDB xác minh filter BSON/ObjectId dùng trong production adapter; chưa chạy thao tác ghi thử lên Atlas để tránh làm thay đổi dữ liệu ngoài workspace.
- Việc vận hành còn lại ngoài source: rotate credential có dạng thật từng xuất hiện trong `.env.example`; việc này cần quyền MongoDB Atlas và không được AI tự thực hiện.
- Integration test dùng adapter in-memory có cùng contract repository; kết nối và lệnh `ping` bằng production artifact tới Atlas đã PASS trong lượt này.
- F04 chưa thể chuyển `DONE`: `data/demo/documents.csv` có 25 dòng `PENDING_DOWNLOAD`, không có tệp nguồn trong repository. Tự tải/đổi manifest thuộc luồng thu thập, xác minh dữ liệu F09 và không được giả định trong F04. Phải đợi bước 2 của mục Bước tiếp theo.
- F06 đã hoàn thành ở mức source và fixture xác định; chưa chạy acceptance semantic/hybrid trực tiếp trên Atlas vì chưa có document nguồn đã xác minh đạt `READY` và cần xác nhận Atlas Vector Search index ở môi trường vận hành.
- F07 đã hoàn thành ở mức source/test nhưng chưa chuyển `DONE`: chưa có tài liệu nguồn `READY` và `rag_questions.csv` ở trạng thái `VERIFIED` để đo citation validity, no-answer accuracy và groundedness; chưa chạy end-to-end Atlas + Ollama embedding + Gemini thật. Việc gọi Gemini thật còn cần xác nhận chủ dữ liệu đã chấp thuận gửi question/chunk đã lọc quyền ra Google.
- F08 không còn blocker mã nguồn. Cần xác nhận startup tạo/backfill TTL index trên MongoDB môi trường vận hành; TTL của MongoDB chạy bất đồng bộ nên việc xóa vật lý không xảy ra chính xác ngay tại thời điểm hết hạn.

## File liên quan

- `package.json`, `tsconfig.base.json`, `.env.example`, `.gitignore`.
- `scripts/dev.mjs`.
- `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/config/env.ts`.
- `apps/api/src/common/`, `apps/api/src/infrastructure/`, `apps/api/tests/`.
- `apps/web/src/app/`.
- `packages/contracts/src/index.ts`.
- `apps/api/src/domain/auth/`, `apps/api/src/interfaces/http/`.
- `apps/api/src/domain/access/`, `apps/api/src/domain/masterData/`.
- `apps/api/src/infrastructure/mongodb/`.
- `apps/api/src/scripts/`, `apps/api/tests/unit/demoUsersConfig.test.ts`.
- `apps/api/tests/unit/authService.test.ts`, `apps/api/tests/integration/auth.test.ts`.
- `apps/api/tests/unit/documentAccessService.test.ts`, `apps/api/tests/unit/masterDataService.test.ts`.
- `apps/api/tests/integration/documentAccessFilters.test.ts`, `apps/api/tests/integration/masterData.test.ts`.

## Kết quả kiểm tra F00

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (4 tests)
npm run test:integration  PASS (4 tests)
npm run build             PASS
API production health     PASS
```

## Kết quả kiểm tra F01

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (10 tests)
npm run test:integration  PASS (13 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
Atlas connection + ping   PASS
seed:demo-users lần 1/2   PASS (không tạo trùng)
Demo credential login     PASS (ADMIN và USER/TCHC)
```

## Kết quả kiểm tra F02

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (34 tests)
npm run test:integration  PASS (20 tests)
npm run build             PASS
```

## Kết quả kiểm tra F03

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (39 tests)
npm run test:integration  PASS (24 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
```

## Kết quả kiểm tra F04

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (53 tests)
npm run test:integration  PASS (24 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
Ollama embedding local    PASS (1 vector, 768 dimensions, finite)
PDF/DOCX/DOC/XLSX parser  PASS
Manifest READY            BLOCKED (chưa có tệp nguồn thực sự)
```

## Kết quả kiểm tra F06

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (96 tests)
npm run test:integration  PASS (66 tests)
npm run build             PASS (`/search` và `/admin/search` là redirect tĩnh)
Atlas semantic acceptance BLOCKED (phụ thuộc document READY/index vận hành)
```
# Cập nhật pipeline structure-first (2026-08-24)

- Parser version 2 phân đoạn PDF theo dòng/layout/font trước khi ghép paragraph; DOCX/DOC giữ heading/list/table; XLS/XLSX giữ sheet/range/row/cell/formula/merge mà không flatten qua CSV.
- Chunk giữ `element_ids`, loại nội dung, hierarchy, provenance spreadsheet, `word_count`, version/revision; `document_contents` tiếp tục là source of truth và chunk là dữ liệu dẫn xuất.
- Admin có endpoint re-extract từ tệp gốc cho dữ liệu cũ đã flatten: `POST /documents/{documentId}/process/reextract`.
