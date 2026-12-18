# Decision Log

## ADR-061 — Dùng câu trả lời gần nhất để hiểu hội thoại (2026-12-14)

Theo yêu cầu ngày2026-12-14, bước diễn giải dùng cả câu hỏi và câu trả lời COMPLETED/CONVERSATION hợp lệ từ cùng owner/session (hoặc anchor), mặc định tối đa5lượt với RAG_HISTORY_MAX_CHARS=6000. Câu trả lời mỗi lượt được chia budget theo số lượt, cắt prefix có answer_truncated=true thay vì bỏ cả lượt dài; giữ thứ tự và Unicode, tính trên JSON serialized cùng nguồn/trạng thái trong semantic planner. Các tham chiếu ý thứ hai/bước cuối phải giải từ phần answer còn lại; nếu phần cần hỏi đã bị lược thì clarify, không đoán. Không gửi answer CATALOG/NO_CONTEXT/FAILED, nguồn bị thu hồi/hết hạn/ngoài scope hoặc khác phiên bản. Kiểm lại actor/nguồn trước gửi prompt. Lịch sử chỉ giải tham chiếu, generation vẫn lấy CONTEXT mới và citation hiện hành; không xem câu trả lời cũ là bằng chứng. Bật lịch sử answer theo cờ RAG_PLANNER_INCLUDE_HISTORY_ANSWERS=true mặc định cho planner cảlocal/remote, độc lập provider generation. Người dùng đã yêu cầu cho AI đọc lịch sử; remote planner sẽ nhận answer đã lọc quyền. Tắt bằngfalse nếu chỉ cho phép câu hỏi/trạng thái ra ngoài, chấp nhận hỏi làm rõ nhiều hơn khi tham chiếu ý trong câu trả lời. Giữ store:false của OpenAI, không khẳng định zero retention. Không thêm modelcall để nén lịch sử, không fine-tune, không thêm DB/vector provider hoặc schema.

## ADR-060 — Tách quyền đọc khỏi công khai tài liệu (2026-12-06)

Theo yêu cầu “siết quyền”, USER chỉ sao chép link nội bộ cần JWT/ACL; chỉ ADMIN ACTIVE/current token_version được list/status/create/update/revoke public share. Không giữ ngoại lệ creator cũ. POST bắt buộc approve_publication=true, UI Admin có checkbox xác nhận và cảnh báo nguồn DEPARTMENT/RESTRICTED. Không thêm vai trò hoặc đổi access_level nội bộ.

Public share có publication={policy_version:1, approved_by:string, approved_at:Date, approver_token_version:number, document_fingerprint:SHA256}. Backend sinh toàn bộ stamp từ actor hiện hành, fingerprint bao gồm ID/ACL/phòng ban/allowlists sắp xếp/file_revision/content_revision/checksum/updated_at/title. Mọi public route fail-closed nếu thiếu stamp, nguồn khôngREADY/đã xóa/thay đổi hoặc người duyệt không còn ADMIN/ACTIVE/token_version. Kiểm tra lại grant/source sau I/O trước trả text, file, media, audio; relation target cũng cần publication hợp lệ. RAG production shared statistics dùng cùng bộ lọc approved grants.

Không auto approve hoặc migration link cũ (kể cả Admin tạo trước đó). Tất cả legacy fail410 ngay khi API mới chạy, Admin thấy APPROVAL_REQUIRED và không thấy URL dùng được. Duyệt lại/nguồn thay đổi/expiry tạo code mới sau CAS revoke record cũ; URL cũ không hoạt động lại. Link đang được duyệt hợp lệ đổi grants giữ code và stamp mới; update/revoke dùng expectedShareId để không ghi nhầm active record khác. Bản ghi cũ giữ đối chiếu, không xóa nội dung hoặc chạy thao tác hàng loạt lên DB thật.

## ADR-055 — Tái sử dụng model VieNeu để tăng tốc (2026-12-05)

Theo yêu cầu trực tiếp, thay chi phí khởi động Python/nạp model mỗi section bằng một CPU worker tái sử dụng có idle timeout. VIENEU_KEEP_ALIVE_MS mặc định30000, chấp nhận0–300000;0 dùng one-shot tương thích. Catalogue/status/playback không khởi động model. SDK3.8.3, Nano/preset/threads/steps/seed giữ nguyên; model identity không đổi vì đây là tối ưu runtime, không thay nội dung/chất lượng hay tự làm stale audio đã lưu.

runner.py --session đọc từng JSON line có giới hạn từ stdin; Node sở hữu đường dẫn WAV, Python chỉ trả ready/done trên stdout. SDK stdout chuyển sang stderr bị bỏ qua để không lộ text hoặc lẫn protocol. Mỗi part vẫn được kiểm tra WAV/size/duration, đọc xong xóa output; không lưu cache text/audio. Python vẫn tự chia Nano theo thiết lập cũ.

Giữ FIFO một part tại một thời điểm, worker key bao gồm cấu hình engine/runtime. Khác cấu hình, crash, cancel hoặc idle-close phải chờ process cũ thoát và cleanup trước khi mở process mới. Timeout/retry hữu hạn giữ nguyên, hủy request chờ không được hủy part của người khác. Quyền/source/lease kiểm tra ở DocumentAudioService như trước; shutdown drain xong gọi provider.close để không để model chờ idle sau khi API tắt. Không resume qua restart hoặc thêm service/cổng mới. Đánh đổi: RAM model được giữ trong thời gian tạo và tối đa idle timeout; không tăng số CPU process.

## ADR-054 — Tạo âm thanh dài với VieNeu có giới hạn tài nguyên (2026-12-05)

Theo yêu cầu người dùng, giữ vieneu==3.8.3/Nano CPU và voice preset local. Toàn playlist nâng mặc định từ100MiB/500phần lên512MiB/1000phần; giới hạn input giảm1800→900ký tự, ưu tiên ranh giới câu để mỗi phần dễ hoàn tất. Timeout120→300giây/phần, output mỗi phần16MiB, không tăng thread/steps hoặc tải model mới. Seed42 và pipeline revision2 vào model identity, không thay file/bản đã lưu. Seed giảm ngẫu nhiên khi text/voice/settings giống nhau, không bảo đảm byte-identical giữa mọi host/runtime.

Thay fail-fast CPU busy bằng FIFO toàn Node process, tối đa4yêu cầu chờ, timeout chờ15phút. Chỉ một child chạy tại một thời điểm; giữ slot đến khi child thoát và dọn xong tệp tạm, kể cả retry/abort/timeout. Tối đa2attempt chỉ lỗi tiến trình/timeout; input/runtime/WAV sai không retry, không gửi lại HTTP generation hoặc fallback. Tác vụ queued vẫn PROCESSING với tiến độ thực sau mỗi section.

DocumentAudioRepository.renewLease cập nhật riêng lease bằng $max với guard document/generation/status/expiry, không replace checkpoint từ timer. Heartbeat kiểm tra manager hiện hành, abort signal xuống provider khi mất quyền/lease; kiểm tra lại nguồn trước và sau từng synthesis trước lưu file. Shutdown API abort/drain các job rồi mới đóng DB. Không có job durable resume sau restart; bản cũ giữ được và partial chỉ công bố sau xác minh source/ACL/lease.

Preflight tính BSON metadata dự kiến gồm lịch sử, transcript và storage-key reserve; quá15MiB trả409 trước CPU để tránh lỗi giới hạn16MiB của MongoDB vào cuối tác vụ dài. Không đổi schema/endpoint Audio; SpeechProvider nội bộ thêm AbortSignal tùy chọn, không thêm dependency. Cấu hình và hướng dẫn vận hành được cập nhật tương ứng.

## ADR-052 — Thông báo trạng thái và mục bản gửi (2026-12-05)

Theo yêu cầu trực tiếp, hộp thông báo USER/ADMIN là projection trạng thái mới nhất từ documents, mỗi tài liệu một thông báo hiện hành; không thêm ghi rời ngoài transaction upload/approval/worker nên không có thông báo mồ côi hoặc bỏ lỡ kết quả xử lý. Admin thấy tất cả bản PENDING_REVIEW và tài liệu do mình tạo; User chỉ bản gửi của mình, bản đã duyệt áp ACL cuối ngay từ query trước projection/count/paging. ID ổn định theo document/kind/file_revision/processing_attempts (attempt chỉ READY/FAILED), không đổi khi chỉnh metadata; trạng thái mới tạo ID mới. Dấu đã đọc lưu notification_reads unique(user_id,notification_id), không chứa snapshot nội dung. Thông báo không còn hiện khi tài liệu bị xóa, mất quyền, hoặc không còn thuộc nhóm cần theo dõi. Không cam kết lưu toàn bộ lịch sử chuyển trạng thái.

GET /notifications và POST /notifications/read dùng JWT hiện hành, strict validation, no-store; read batch kiểm tra toàn bộ ID còn hiển thị trước upsert, không nhận user_id từ client. Sidebar tách Tài liệu đã gửi/Duyệt tài liệu; refresh 30 giây và sau thao tác. Riêng metadata bản gửi đã duyệt cho owner thỏa ACL cuối được theo dõi trước READY; không cấp quyền đọc/tải nội dung trước READY.

## ADR-053 — Chia lại TXT/MD vượt context embedding (2026-12-05)

Tái hiện TXT 278651 byte, FAILED ở EMBEDDING: đoạn 5867 ký tự nhưng chỉ120 từ vượt context model embedding, Ollama /api/embed trả400. Không dùng số từ làm bảo đảm token budget. Adapter phân biệt context overflow bằng lỗi cố định không chứa phản hồi gốc. Với TXT/MD, isolate input lỗi trong batch rồi chia đôi gần ranh giới từ hoặc theo Unicode code point; thử lại đến khi model nhận. Mỗi đoạn có vector/hash/metadata riêng, checkpoint/chunk_index liên tục; canonical/file gốc giữ nguyên. Không truncate:true, pooling vector, thay model hoặc cắt bỏ nguồn. Input tối thiểu vẫn lỗi thì dừng có giới hạn; lỗi kết nối/timeout/vector sai không kích hoạt chia đoạn. Không thay chiến lược chunk atomic của Excel/PDF/Word.

## ADR-051 — Tạo tài khoản hàng loạt và ẩn cập nhật CCCD (2026-12-04)

Theo yêu cầu trực tiếp, Admin tạo tối đa50 tài khoản LOCAL mỗi batch qua POST /users/bulk. Dùng cùng UserRepository/Mongo users, bcrypt và unique username/email hiện có; không đăng ký công khai, không gửi mật khẩu sang NKS. JSON được validate toàn bộ trước viết; mỗi tài khoản có role/phòng ban hợp lệ, ACTIVE/token_version0. Xử lý tuần tự và trả kết quả từng dòng, không transaction toàn batch; trùng không ghi đè, replay/concurrent được unique index bảo vệ. Kiểm tra lại Admin/status/token_version trước mỗi dòng, sau hash và trước trả DTO. Nếu session bị thu hồi/kết nối lỗi giữa chừng có thể đã lưu một phần, không tự retry.

UI dán3–4cột từ Excel dạngTSV, vai trò/phòng ban chung, preview không có mật khẩu; chỉ giữ dòng lỗi để sửa, xóa dữ liệu nhập khi đóng, không lưu credential vào browser storage. Rate limit10batch/15phút/account. Audit lỗi sau write không biến bản đã lưu thành FAILED; log event/requestId/row an toàn để vận hành kiểm tra. Không thêm dependency/schema collection hoặc migration.

Ẩn nút, form và handler cập nhật CCCD ở hồ sơ NKS; thông tin CCCD hiện tại vẫn chỉ đọc. Endpoint/self-profile permission backend giữ nguyên, đây không phải thay đổi phân quyền. Không sửa dữ liệu CCCD thật.

## ADR-050 — Chỉ tạo phiên bản âm thanh bằng VieNeu (2026-12-04)

Theo yêu cầu trực tiếp, VieNeu Nano CPU là engine tạo Audio Version duy nhất. createDocumentAudioProvider chỉ dựng route vieneu__<voice_id>; không khởi tạo ElevenLabs/Piper và không fallback ra dịch vụ ngoài. VIENEU_TTS_ENABLED=false thì ngừng generation nhưng vẫn nghe/tải các bản WAV/MP3 đã lưu theo ACL/grant. Gỡ cấu hình generation ElevenLabs/Piper và route speech legacy không còn được mount; cờ cũ không thể bật lại engine đã bỏ. Adapter/validator legacy còn trong source phục vụ kiểm thử tương thích, không được production factory nối vào ứng dụng.

Không xóa/đổi giọng/lưu lại bản âm thanh cũ hoặc migration database. Giữ API Audio Version, quyền Admin, progress/lease/CAS/history và playback; UI chỉ cho chọn VieNeu kể cả khi server cũ còn trả catalogue khác. Cần deploy/restart backend/frontend cùng bản. Runtime/model VieNeu dùng thiết lập ADR-034; không tự tải/cài lại model trong lượt này.

## ADR-049 — Nội dung theo trang gốc, liên kết và TXT/MD (2026-12-03)

Theo yêu cầu mới nhất, thay phần hiển thị liên tục trong ADR-046: Nội dung PDF dùng PDF.js từ byte nguồn; DOC/DOCX dùng rendition PDF qua LibreOffice hiện có. Bỏ tab Bản gốc nội bộ và công khai; giữ nút Tải bản gốc theo quyền download. XLS/XLSX giữ giao diện sheet. Canonical đã sửa tay (revision > 0) hoặc lỗi rendition dùng bản trích xuất để không hiển thị bản nguồn cũ thay cho nội dung đã sửa.

Chỉ dựng overlay từ quan hệ Admin đã tạo/xác nhận và backend đã lọc quyền. Khớp note hoặc mã/tên tài liệu trên text layer, đo DOM Range sau render, tính lại khi zoom/đổi trang; liên kết luôn tới toàn tài liệu. Danh sách liên kết ngay trong Nội dung bảo đảm thấy quan hệ khi PDF scan không có chữ hoặc không khớp từ. Không bật annotation URL tùy ý trong PDF, không tự tạo quan hệ, không chỉnh byte nguồn/chunk.

allow_original_view giữ field tương thích nhưng luôn false, kể cả grant cũ. Endpoint public original kiểm tra token/hết hạn/thu hồi rồi trả 403, không đọc nguồn/convert. Download vẫn kiểm tra allow_download độc lập. Không cần migration.

Thêm TXT/MD UTF-8: kiểm tra extension/MIME, UTF-8 fatal, từ chối tệp rỗng/control binary/PDF giả đuôi; chuẩn hóa newline, trích xuất/chunk/index qua pipeline hiện có. Markdown chỉ hỗ trợ heading văn bản, không chạy HTML hoặc tự kích hoạt URL. Không thêm dependency, OCR nâng cao hay model.

## ADR-048 — Chuẩn hóa bản đầu v1 và đánh giá của Admin (2026-12-03)

Yêu cầu người dùng mở rộng feedback cho Admin như User; bỏ chặn role ADMIN trong HistoryService.upsertFeedback và UI, giữ chat.user_id===actor.id, JWT/ACTIVE/TTL hiện có, validation reason/comment và upsert unique(chat_id,user_id). Không mở lịch sử User hoặc phản hồi thay người khác. Nút đánh giá áp dụng transcript lịch sử và lượt live cho cả hai vai trò; feedback panel ở sau câu trả lời, có trạng thái đang lưu. Không đổi schema feedback, không dùng phản hồi làm prompt/training.

`INITIAL_DOCUMENT_VERSION=v1` là hằng nghiệp vụ shared contracts. saveUpload luôn lưu v1 khi tạo document mới, cả direct Admin và submission; trường initial version client cũ vẫn được validate nhưng không quyết định label. Bản revision0 cũ chưa đặt label dùng fallback DTO/current/archive v1, không sửa DB/tệp hoặc nhãn lịch sử đã tồn tại. Tải bản thay thế vẫn do Admin nhập nhãn mới; không tự đổi nhãn các version trước. Kiểm tra trùng coi fallback initial v1 là nhãn đã dùng, tránh tạo hai bản tên v1 cho dữ liệu cũ.

Giao diện submission chuyển upload/edit/review vào dialog native, khóa đóng khi có request, giữ focus/restore/ESC và body scroll; nhãn phiên bản, tệp và phân loại trong bảng, hành động chính/phụ tách rõ. Reason required trong UI khi từ chối và backend vẫn validate. Không thay pipeline duyệt/ACL hoặc thêm dependency.

## ADR-047 — Bản gửi tài liệu của mọi tài khoản và hàng đợi duyệt (2026-12-03)

Theo xác nhận người dùng, cho ACTIVE USER/ADMIN POST `/document-submissions`; giữ POST `/documents` và upload phiên bản trực tiếp chỉ Admin. Tái sử dụng validation MIME/extension/magic/macro/encryption/size, private storage và unique checksum/code trong documents. Thêm PENDING_REVIEW/REJECTED/WITHDRAWN vào DocumentStatus, marker submitted_at và review fields. Tài liệu cũ không có marker không cần migration và không vào hàng đợi duyệt.

Chỉ Admin/người tạo được quản lý bản gửi chưa duyệt, qua endpoint riêng không mở rộng CONSUME ACL. Chưa duyệt không enqueue, không OCR/AI/embedding. Đây là lựa chọn tiết kiệm CPU/dịch vụ cho VPS và giữ dữ liệu chưa duyệt ngoài RAG. Admin duyệt kèm ACL hợp lệ: CAS marker/creator/status PENDING_REVIEW/updated_at/deleted guard, chuyển PENDING cùng actor/time/decision/reason; lỗi queue không hoàn tác commit, sweep PENDING phục hồi. Từ chối cần lý do, hủy/edit/duyệt gửi lại hoặc race trả409; chỉ một thắng. CAS tránh duyệt snapshot metadata cũ. Không tự cấp thêm quyền hoặc phát hành liên kết chính thức.

Sau duyệt, quyền sở hữu bản gửi không vượt ACL hiện tại: owner list lọc approved theo CONSUME trước count/pagination, download kiểm tra lại ACL/checksum sau đọc. Admin vẫn thấy lịch sử xử lý; người gửi thấy approved khi READY và có quyền. Bản từ chối/hủy giữ tệp riêng để Admin/người gửi kiểm tra, Admin có thể xóa qua quản lý tài liệu hiện có; không tự xóa vật lý khi hủy nên không có race với duyệt. Không có restore/resubmit rejected hoặc upload phiên bản của USER trong bước này. Unique checksum/code áp dụng cả bản đang chờ/từ chối/hủy: lỗi409 chung không tiết lộ tài liệu trùng; Admin xóa bản không dùng trước khi gửi lại đúng tệp/mã.

Thêm SUBMISSION_RATE_LIMIT_PER_15_MINUTES mặc định10, limiter theo ID tài khoản trước multipart, giới hạn dung lượng hiện có. Thêm hai index phân trang bản gửi. Catalog Mongo dùng $and giữ access filter riêng, tránh status/category/access_level query ghi đè ACL. Nhật ký chỉ action/actor/resource/time, không nội dung tệp/prompt/bí mật. Không dependency hoặc dịch vụ mới.

## ADR-046 — Nội dung cuộn liên tục và highlight trên cùng bản đọc (2026-12-02)

Theo yêu cầu mới nhất, tab Nội dung User/Admin dùng canonical text/structured từ API đã xác thực cho PDF/DOC/DOCX, hiển thị toàn bộ trang nguồn theo thứ tự trong một luồng HTML. Bỏ cơ chế ưu tiên PDF preview/source-paged và fallback đổi kiểu xem khi tìm kiếm; bỏ giấy A4, footer số trang tự thêm, giới hạn8trang/nút Xem tiếp và scroller85vh cho tài liệu không phải bảng tính. Giữ bản gốc trong tab Bản gốc qua OriginalDocumentViewer, không đổi source file/API preview.

Reuse highlightSearchPhrase/injectLinks, nguồn trang/element aliases, tìm tương đối/tuyệt đối, Trước/Sau vị trí và deep-link search navigation. Keyword trong đoạn/bảng được tô ngay trên bản đọc; xóa tìm kiếm không chuyển mode hoặc ẩn trang cuối. Không tự tạo liên kết chính thức, không thay canonical content/chunks/DB/API/ACL. XLS/XLSX vẫn theo sheet và giữ scroller hiện có; public reflow=false không đổi. Không dependency mới.

## ADR-044 — Tải phiên bản tệp mới trên cùng tài liệu (2026-12-02)

Theo yêu cầu ưu tiên của người dùng, Admin tải tệp thay thế qua POST `/documents/{id}/versions` với nhãn `version` mới và `expected_updated_at`. Giữ ID/mã/metadata/ACL/quan hệ và liên kết hiện tại; liên kết chia sẻ hiện có tiếp tục theo tài liệu hiện tại khi READY. Chỉ cho cập nhật READY/FAILED. MIME/extension/magic/size/macro/encryption dùng validation tải tệp hiện có. Tệp cùng checksum hiện tại, nhãn đã dùng, snapshot cũ hoặc tải đồng thời trả409. Không tự đặt nhãn phiên bản.

Lưu tệp mới vào key riêng; một CAS Mongo trên documents kiểm tra updated_at/checksum/file_revision/status, $push metadata tệp cũ vào `file_versions` và chuyển hiện tại sang PENDING/ORIGINAL. Không transaction liên collection, dependency hoặc collection mới. `file_revision` tăng độc lập với content_revision (reset0 cho lần trích xuất tệp gốc mới); processing_attempts không reset, tránh worker cũ ghi vào bản mới. Xóa checkpoint/resume/summary/lease/fingerprint cũ. PENDING là backlog bền vững nếu enqueue lỗi. CAS thất bại xóa tệp mới; sau commit tuyệt đối không xóa file mới chỉ vì audit/queue lỗi. Lịch sử chỉ giữ tệp gốc/metadata, không snapshot canonical edit, chunk hay audio. GET versions/download lịch sử chỉ Admin; checksum/actor kiểm tra lại trước trả, không lộ storage_key trong DTO.

Khi xóa tài liệu, xóa mọi tệp hiện tại/lịch sử trước khi xóa metadata tombstone, để còn key phục hồi nếu storage lỗi. RAG chỉ nhận READY, so sánh file_revision trước/sau model, bỏ lịch sử trước file_updated_at; `source_read_at` lưu thời điểm bắt đầu request để lượt thất bại sau cập nhật không hồi sinh ngữ cảnh cũ. Source timestamp này nội bộ, không nhận từ client. Agent cũng kiểm tra epoch nguồn. Preview/cache tiếp tục gắn checksum; ảnh xác thực fetch no-store. Không tự phục hồi bản cũ; Admin tải bản cũ rồi tải lại dưới nhãn mới nếu cần.

## ADR-045 — Chọn mẫu tóm tắt trải theo tài liệu (2026-12-02)

Sau chức năng phiên bản, cải thiện tóm tắt dài theo yêu cầu tiếp tục tối ưu: dùng chunk_count từ catalog đã lọc quyền, lấy các cửa sổ đầu/giữa/cuối (hai vị trí đầu/cuối khi chỉ có hai slot). Tổng candidate budget/topK/context budget giữ cấu hình hiện có, không thêm lượt LLM. Chọn đoạn có nội dung thay vì trang bìa ngắn, loại trùng/ngoài nguồn và giữ chunk/page provenance. Thiếu chunk_count thì dùng luồng cũ để tương thích; mỗi lần thay tệp vẫn kiểm tra epoch sau truy hồi. Đây là lấy mẫu tốt hơn, không phải bảo đảm đọc đầy đủ từng đoạn hoặc tóm tắt phân cấp toàn văn.

## ADR-043 — Toàn bộ LLM hỏi đáp và tóm tắt tùy chọn OpenAI (2026-11-30)

Người dùng yêu cầu chuyển cả sinh câu trả lời sang API sau khi đo Ollama khoảng 54 giây. Mở rộng ADR-042: `RAG_LLM_PROVIDER=openai` cho RAG, trả lời thông thường và agent chỉ đọc; `AI_SUMMARY_PROVIDER=openai` cho tóm tắt sau xử lý; planner có provider riêng. Embedding/query vector giữ Ollama cùng model/index hiện có, không cần reindex. OCR/TTS giữ cấu hình hiện có vì không thuộc bước LLM sinh câu trả lời này.

Key backend dùng chung. `OPENAI_CHAT_MODEL`, timeout và output token budget có cấu hình riêng. Text/JSON qua Responses API; agent function tools qua Chat Completions với transcript tool ID dựng lại trong từng request, `OPENAI_TOOL_REASONING_EFFORT=none` tương thích gpt-6-luna. Không tạo remote conversation, không upload file, mọi request `store:false`, không tự fallback sang Ollama khi API lỗi. Provider không retry; vòng sửa JSON/citation tối đa hai lượt có sẵn của RagService vẫn áp dụng.

Ở chế độ OpenAI trả lời, chunk/ngữ cảnh đã lọc quyền, lịch sử trả lời hợp lệ cho planner và text tóm tắt có giới hạn được gửi OpenAI. Đây là thay đổi luồng dữ liệu được người dùng xác nhận. Giữ backend JWT/session/TTL/ACL/READY trước và sau sinh; key/prompt/nội dung lỗi upstream không ghi log. `store:false` không là cam kết zero retention. Lịch sử mới ghi đúng `llm_provider=openai` và model thực dùng; dữ liệu cũ giữ nguyên. Không thêm dependency, dịch vụ nền hay thay Atlas.

## ADR-041 — READY trước tóm tắt và runtime Ollama có cấu hình CPU/GPU (2026-11-26)

Người dùng xác nhận tối ưu thời gian xử lý file và dùng CPU/GPU cho hỏi đáp. Lập chỉ mục thành công commit READY với summary PENDING, sau đó summary worker riêng nhận từ backlog Mongo bền vững; lỗi summary không đưa tài liệu khỏi READY. Không thêm hệ thống queue/dependency. Summary cần lease/heartbeat, giới hạn phục hồi, owner/processing attempt/revision và điều kiện READY/chưa xóa trước gửi ngữ cảnh và lưu. Backfill chỉ tạo summary, không tái embedding. Đổi metadata vận hành nội bộ, giữ DTO và ACL.

Thêm thời gian từng công đoạn và helper bảng PDF; helper bảng chạy chồng với mở/đọc trang đầu, không tự bỏ bảng hoặc thay nội dung nguồn. Thêm CPU threads/GPU layers/keepalive cho Ollama complete và tool calls; mặc định auto offload để CPU-only VPS vẫn dùng được. Chỉ ép chia layer sau đo đối chứng, vì hybrid không mặc định nhanh hơn full GPU. Runtime local đã có CPU+GPU được kiểm chứng bằng VRAM/loaded size trên câu synthetic; không suy rộng thành cam kết latency cho RAG thật.

## ADR-040 — Tùy chọn Tesseract cho OCR cơ bản tại máy (2026-11-25)

- Theo yêu cầu người dùng thử Tesseract: thêm `OCR_PROVIDER=tesseract` dưới `OcrProvider`, giữ Gemini/Ollama và mặc định cũ cho các môi trường khác. Local chọn Tesseract, không tự chuyển cloud khi lỗi. Không đổi Node/Express, Atlas, JWT, embedding, Summary hoặc RAG; không thêm Python API, training hoặc OCR nâng cao.
- Node gọi native CLI bằng `execFile` không shell, dùng tên tệp tạm do server tạo, nhận plain text và normalize như các provider cũ. Giới hạn ảnh/timeout/concurrency dùng cấu hình OCR chung; Tesseract có executable, data path, language, PSM, số thread và output byte budget riêng. Dọn thư mục tạm sau thành công/lỗi, không log stderr/nội dung/đường dẫn nguồn.
- Dependency ngoài npm: Tesseract runtime và traineddata `vie`/`eng`. Windows local dùng bản UB Mannheim 5.4.0.20240606 (SHA-256 đối chiếu winget), giải nén riêng trong user bằng 7-Zip đã có, không đổi PATH/app mặc định. `tessdata_fast` được lấy từ repo chính thức tại commit `87416418657359cb625c412a48b6e1d6d41c29bd`. Ubuntu dùng gói phân phối và cấu hình riêng. Không thêm npm dependency. Rủi ro: lỗi nhận dạng dấu/bảng/ảnh mờ và tranh CPU với Ollama; phương án có sẵn là chọn lại Gemini/Ollama.
- Thử nghiệm synthetic phân biệt với nghiệm thu: ba trang PNG và một PDF scan ba trang không có dữ liệu người dùng. Chỉ báo thời gian OCR/extraction và lỗi chữ mẫu, không suy ra tốc độ toàn bộ pipeline hoặc mức nhanh hơn Gemini khi chưa đo đối chứng.

## ADR-039 — Diễn giải hội thoại bằng model, backend thực thi kế hoạch chỉ đọc (2026-11-24)

- Accepted theo yêu cầu trực tiếp mới nhất: thay bước phân loại chỉ dựa trên mẫu từ khóa bằng một lượt diễn giải qua `LlmProvider`, dùng câu hỏi, lịch sử đã lọc quyền và state hiện tại để tạo kế hoạch JSON Schema. Quyết định này thay giới hạn “không gọi model để chọn luồng” của F07 ngày 2026-11-11 khi bật `RAG_SEMANTIC_PLANNER_ENABLED`.
- Model chỉ chọn một thao tác thuộc allowlist và cung cấp tham số theo schema; không trả lời thay công cụ, không cấp quyền hoặc viết pipeline database. Backend đối chiếu nhãn nguồn/danh mục, giao tập filter gốc, kiểm tra actor/ACL/READY và thực thi các hàm đếm, liệt kê, metadata, RAG, tóm tắt hiện có. Quan hệ dùng Agent chỉ đọc theo ADR-036 và không giả lập kết quả khi Agent tắt.
- Dùng Ollama hiện có, thêm JSON Schema vào format của native `/api/chat`, không thêm provider/model/framework/dependency. Không gửi toàn bộ kho vào planner; lịch sử/state có giới hạn, bỏ nguồn mất quyền, không gửi số liệu quản trị lưu dưới CATALOG. Chỉ ghi duration `interpretation_ms` vào log, không ghi prompt/plan/nội dung nhạy cảm.
- Bật mặc định; cờ false giữ luồng xác định cũ để quay lui. Kế hoạch sai/không rõ yêu cầu làm rõ, không âm thầm fallback sang trả lời phổ thông; timeout/lỗi provider trả 503. Một lượt diễn giải tăng chi phí suy luận/độ trễ; phải đo với model thực. Kiểm thử bằng model giả và đánh giá Ollama thật trên dữ liệu giả được báo riêng; không cam kết tương đương ChatGPT/Gemini.

## ADR-038 — Tiến độ SSE Hỏi đáp và đo thời gian an toàn (2026-11-11)

Theo yêu cầu cải thiện thời gian chờ/bận/hết phiên, giữ POST /rag/query và JSON mặc định; thêm SSE theo Accept cho stage và một terminal result/failure. Không stream token chưa kiểm tra vì quyền mọi nguồn và citation phải được xác minh sau generation; không thể thu hồi chữ đã phát. Không thêm job/queue/idempotency store hoặc auto replay POST khi stream đứt. RAG trace chỉ đo duration theo request_id, native Ollama chỉ đọc allowlist timing. UI có retry chủ động theo Retry-After, session draft cùng tab/account/path TTL 15 phút và một expiry redirect/notice. Không đổi database/provider/model hoặc ACL. Cần kiểm tra buffering/timeouts tại reverse proxy khi deploy.

Mỗi thay đổi kiến trúc phải thêm một mục mới; không sửa lịch sử quyết định cũ để che giấu thay đổi.

## ADR-001 — TypeScript toàn bộ ứng dụng

- Trạng thái: Accepted.
- Quyết định: Next.js/TypeScript cho web; Node.js/Express.js/TypeScript cho API.
- Lý do: thống nhất kiểu dữ liệu, hợp đồng và công cụ kiểm tra giữa frontend/backend.

## ADR-002 — MongoDB Atlas cho nghiệp vụ và vector

- Trạng thái: Accepted.
- Quyết định: dùng MongoDB Atlas và Atlas Vector Search; không dùng relational DB hoặc vector DB riêng trong Demo 1.
- Lý do: giảm số thành phần và phù hợp SRS.

## ADR-003 — Ollama qua adapter

- Trạng thái: Accepted.
- Quyết định: embedding và chat dùng Ollama qua `EmbeddingProvider`/`LlmProvider`; model được cấu hình bằng môi trường.
- Lý do: chạy cục bộ và tránh khóa nghiệp vụ vào một model cụ thể.

## ADR-004 — Lưu tệp riêng, không public

- Trạng thái: Accepted.
- Quyết định: Demo dùng local private storage qua `StorageProvider`; download luôn đi qua API có kiểm tra quyền.

## ADR-005 — Tài khoản do Admin quản lý

- Trạng thái: Accepted.
- Quyết định: không có đăng ký công khai. Admin tạo/khóa/mở khóa tài khoản.

## ADR-006 — Phân quyền tài liệu ba mức

- Trạng thái: Accepted.
- `PUBLIC`: mọi người dùng đã xác thực và còn hoạt động.
- `DEPARTMENT`: Admin hoặc User cùng `department_id` với tài liệu.
- `RESTRICTED`: Admin hoặc User/Department nằm trong danh sách cho phép.

## ADR-007 — Liên kết toàn tài liệu

- Trạng thái: Accepted.
- Quyết định: `REFERENCES`, `ATTACHMENT`, `REPLACES`, `RELATED`; không có page/paragraph anchor trong Demo 1.

## ADR-008 — Worker trong tiến trình cho Demo

- Trạng thái: Accepted for Demo.
- Quyết định: xử lý bất đồng bộ qua abstraction nhưng chạy trong tiến trình backend. Chưa thêm Redis/BullMQ.
- Hạn chế: job đang chạy có thể mất khi tiến trình dừng; khi khởi động lại phải enqueue document `PENDING`, xử lý document `PROCESSING` quá hạn và requeue document `cleanup_pending=true` có kiểm soát.

## ADR-009 — Dữ liệu Đại học Hàng hải chỉ dùng thử

- Trạng thái: Accepted.
- Quyết định: giữ bản gốc, nguồn và checksum; chuyển bản sao `.doc` sang DOCX/PDF; không xem dữ liệu này là quy định hiện hành của doanh nghiệp.

## ADR-010 — Hybrid search dùng Reciprocal Rank Fusion

- Trạng thái: Accepted for Demo.
- Quyết định: keyword và vector tạo hai tập ứng viên đã lọc quyền; backend hợp nhất thứ hạng bằng RRF. Không dùng chat LLM làm reranker mặc định.
- Lý do: tránh so trực tiếp hai thang điểm khác nhau, dễ kiểm thử và chạy hoàn toàn với stack đã chốt.

## ADR-011 — Nội dung document bất biến trong Demo 1

- Trạng thái: Accepted for Demo.
- Quyết định: không có API thay tệp của document đã tạo. Retry chỉ áp dụng cho trạng thái `FAILED`; thay nội dung được tải thành document mới và có thể nối bằng `REPLACES`.
- Lý do: giữ provenance rõ ràng và tránh thiết kế version/re-index phức tạp ngoài phạm vi demo.

## ADR-012 — Hỗ trợ trực tiếp định dạng .doc và .xlsx

- Trạng thái: Accepted.
- Quyết định: Cập nhật hệ thống Upload (F03) và Parser (F04) để nhận diện và xử lý văn bản trực tiếp từ tệp `.doc` (Word 97-2003) và `.xlsx` (Excel), thay vì yêu cầu chuyển đổi ngoài hệ thống.
- Lý do: Người dùng yêu cầu mở rộng F04 để giảm thiểu công sức làm sạch dữ liệu nguồn.

## ADR-013 — Xác thực Admin NKS qua adapter, giữ JWT nội bộ

- Trạng thái: Accepted.
- Quyết định: `ADMIN_AUTH_DRIVER=local` giữ bcrypt hiện tại. `ADMIN_AUTH_DRIVER=nks` ánh xạ identifier Admin allowlist tới tài khoản MongoDB `ACTIVE`/`ADMIN` và bắt buộc xác thực ngoài; tài khoản `ACTIVE` khác dùng bcrypt trước rồi thử NKS bằng username/email nếu không khớp. Adapter gọi endpoint cấu hình bằng multipart form-data, yêu cầu response có `access_token`, không chuyển token ngoài ra frontend và phát JWT nội bộ. Identifier Admin đã ánh xạ không fallback sang mật khẩu local. Kiểm tra ngày 2026-09-03 xác nhận `/api/nks/user/login` hoạt động còn `/api/user/login` ghi trong DOCX trả 404.
- Lý do: không truyền dependency/token ngoài vào middleware phân quyền, vẫn thu hồi phiên bằng `token_version`, cho phép local hoạt động độc lập và không gửi credential của User thường sang hệ thống NKS.

## ADR-014 — Allowlist nhiều Admin NKS

- Trạng thái: Accepted.
- Quyết định: `NKS_ADMIN_IDENTIFIER` và `NKS_ADMIN_IDENTIFIERS` là allowlist Admin chính xác; `npm run sync:nks-admins` tạo/nâng quyền record tương ứng và hạ Admin ngoài allowlist thành USER thuộc `NKS_DEFAULT_USER_DEPARTMENT_NAME` theo cách idempotent. Thay đổi role tăng `token_version` và được audit. Các identifier NKS không có mật khẩu local có thể sử dụng.

- Ngày 2026-09-10 — Dùng profile/status đăng nhập NKS làm nguồn cho tài khoản NKS. Sau `nks/user/login`, backend gọi `nks/user` bằng access token và chỉ trả snapshot profile đã lọc trong response nội bộ; access token NKS bị hủy sau request. Bản ghi được đánh dấu `auth_source=NKS`, NKS có thể phục hồi trạng thái local cũ khi đăng nhập thành công, và API khóa/mở local trả `409`. Chưa có API quản trị account hàng loạt được chứng minh nên không giả lập đồng bộ danh sách hoặc trạng thái nền.
- Lý do: người dùng xác nhận toàn bộ tài khoản trong tài liệu NKS là Admin; vẫn cần record nội bộ để JWT, audit và thu hồi phiên tuân theo cùng mô hình bảo mật.

## ADR-018 — Ưu tiên credential MongoDB trước khi fallback NKS

- Trạng thái: Accepted.
- Ngày: 2026-09-12.
- Quyết định: Khi `ADMIN_AUTH_DRIVER=nks`, mọi request đăng nhập đều so sánh bcrypt với record MongoDB trước, kể cả identifier Admin ánh xạ và record `auth_source=NKS`. Chỉ khi credential nội bộ không khớp mới gọi NKS. Identifier Admin thuộc allowlist chưa có record được provision idempotent thành `ACTIVE/ADMIN/NKS` sau khi NKS xác thực thành công; identifier ngoài allowlist không được tự provision.
- Lý do: yêu cầu vận hành mới nhất cần tài khoản nội bộ tiếp tục đăng nhập được khi bật NKS, đồng thời NKS chỉ là fallback và không trở thành đường tự cấp quyền cho identifier không được cấu hình.

## ADR-015 — PDF rendition là nguồn trình bày web

- Trạng thái: Accepted.
- Quyết định: không dùng ONLYOFFICE. PDF hiển thị từ tệp gốc; DOC/DOCX/XLS/XLSX được LibreOffice headless chuyển thành PDF rendition tạm và tất cả được dựng bằng PDF.js. `StructuredDocument` giữ vai trò canonical ngữ nghĩa cho Search/RAG/chỉnh sửa, không chịu trách nhiệm tái tạo pixel-perfect mọi định dạng.
- Lý do: renderer heuristic của `StructuredDocument` không thể giữ ổn định bố cục của nhiều mẫu tài liệu khác nhau. Tách presentation khỏi semantic representation giúp giữ format nguồn mà vẫn duy trì relation toàn tài liệu theo ADR-007.

## ADR-016 — AI Summary là dữ liệu dẫn xuất không chặn ingestion

- Trạng thái: Accepted for Demo.
- Quyết định: sau extraction/chunking, worker dùng `LlmProvider` và `OLLAMA_CHAT_MODEL` để tóm tắt canonical semantic content trong giới hạn cấu hình. Summary lưu cùng document với model, content revision và trạng thái riêng; không ghi ngược raw extraction, canonical content hoặc chunk. Lỗi summary đặt `ai_summary_status=FAILED` nhưng tài liệu vẫn có thể `READY`; reindex/reextract sẽ thử tạo lại.
- Lý do: người dùng cần đọc nhanh sau upload, nhưng khả dụng của chat model không được làm mất tài liệu đã trích xuất/nhúng thành công hoặc biến nội dung sinh ra thành nguồn sự thật.

## ADR-017 — AI là lớp hỗ trợ có bằng chứng, không phải lớp quyết định nghiệp vụ

- Trạng thái: Accepted for Demo.
- Quyết định: AI chỉ hỗ trợ OCR, biểu diễn/truy hồi ngữ nghĩa, tóm tắt và RAG có nguồn theo ma trận `AI_ROLE.md`. Xác thực, ACL, validation, trạng thái xử lý, sort/filter, relation chính thức và canonical content do code xác định hoặc con người kiểm soát. Mỗi capability AI phải có provenance/citation phù hợp, trạng thái lỗi riêng và fallback không bịa kết quả.
- Lý do: mở rộng giá trị AI xuyên suốt hành trình nhưng vẫn giữ tài liệu nguồn, quyền backend và quyết định của người dùng/Admin làm nguồn sự thật; tránh mô tả chatbot như toàn bộ vai trò AI hoặc dùng model cho nghiệp vụ cần tính xác định.

## ADR-019 — Gemini tùy chọn cho AI Summary

- Trạng thái: Accepted theo yêu cầu trực tiếp ngày 2026-09-14; thay thế phần chọn provider của ADR-003/ADR-016, không thay đổi embedding, OCR hoặc RAG.
- Quyết định: AI Summary chọn `ollama` hoặc `gemini` bằng `AI_SUMMARY_PROVIDER`, vẫn đi qua `LlmProvider`; Ollama là mặc định. Gemini dùng REST `generateContent`, API key chỉ đọc từ `GEMINI_API_KEY` ở môi trường runtime và không xuất hiện trong URL, source, log hoặc DTO.
- Lý do: cho phép dùng Gemini để tạo bản tóm tắt theo yêu cầu mới mà không khóa domain processing vào SDK/provider, không thay đổi nguồn canonical và không làm lỗi model chặn tài liệu đạt `READY`.

## ADR-020 — Gemini hoặc Ollama cho RAG generation

- Trạng thái: Accepted theo yêu cầu trực tiếp ngày 2026-09-20; mở rộng ADR-003/ADR-019 cho F07 nhưng không thay embedding hoặc OCR.
- Quyết định: F07 chọn `gemini` hoặc `ollama` bằng `RAG_LLM_PROVIDER` qua cùng `LlmProvider`; triển khai hiện tại cấu hình Gemini và có thể chuyển lại Ollama chỉ bằng environment/redeploy. `GEMINI_RAG_MODEL` tách khỏi model Summary. Embedding truy vấn, embedding chunk và hybrid retrieval tiếp tục dùng Ollama/Atlas.
- Bảo mật: chỉ question và context đã pre-filter ACL, giới hạn Top K/context mới được gửi provider. Backend kiểm tra ACL lại trước và sau model call, tự dựng citation từ chunk, không gửi JWT, ACL, storage key, secret hoặc tệp gốc. Chỉ bật Gemini sau khi chủ dữ liệu chấp thuận xử lý dữ liệu ngoài hệ thống.
- Lý do: cho phép vận hành F07 trong giai đoạn hiện tại mà không khóa domain RAG vào một nhà cung cấp và giữ đường quay lại Ollama không cần sửa nghiệp vụ.

## ADR-021 — Public read-only dùng share token riêng

- Trạng thái: Accepted theo yêu cầu trực tiếp ngày 2026-09-21; là ngoại lệ có kiểm soát cho ADR-004/ADR-006.
- `access_level=PUBLIC` tiếp tục nghĩa là công khai nội bộ cho User đã xác thực. Public Internet dùng `document_public_shares`, token ngẫu nhiên 256-bit và chỉ lưu SHA-256.
- Chỉ Admin tạo/thu hồi và document phải `READY`. Public route chỉ trả metadata tối thiểu cùng raw text canonical, không cung cấp tệp gốc, relation, media hoặc dữ liệu ACL/nội bộ. Thu hồi, xóa hoặc rời `READY` làm link mất hiệu lực ngay.

## ADR-036 — Agent tra cứu tài liệu chỉ đọc trong F07 (2026-11-08)

- Accepted theo xác nhận trực tiếp: Agent được tự phối hợp tìm kiếm, đọc nội dung/metadata, xem quan hệ nội bộ chính thức và tổng hợp/so sánh trong phạm vi quyền. Không có tool ghi, xóa, cấp quyền, tạo relation, shell hoặc Internet. Không thêm framework/SDK/dependency; dùng native Ollama `/api/chat` qua `LlmProvider.callTools`.
- `ReadOnlyDocumentAgent` điều phối có budget và deadline; model chỉ đề nghị tool call, backend validate và quyết định mọi quyền/filter. Backend giữ toàn bộ filter gốc, READY và kiểm tra lại account/token/nguồn trước mỗi vòng/công cụ, trước/sau generation. Quan hệ ngoài quyền hoặc URL ngoài bị bỏ hoàn toàn, không phát placeholder.
- Giữ API hỏi đáp và nhánh metadata/danh mục xác định. Nguồn metadata/quan hệ được trích dẫn cấp tài liệu với `source_kind`, chunk_id null và ID quan hệ/đích tùy nguồn; cập nhật OpenAPI, contracts và Mongo chat adapter. Không giả mạo chunk; dữ liệu cũ tiếp tục đọc không migration. Lưu đủ source document IDs để ẩn lịch sử khi bất kỳ nguồn nào mất quyền, kể cả nguồn không trích dẫn.
- Bật mặc định bằng `RAG_AGENT_ENABLED`; cấu hình budget bằng môi trường. Có thể tắt để vận hành fixed RAG; lỗi Agent không tự fallback cloud hoặc ghi dữ liệu. Không SSE, tác vụ nền, tool tùy ý do client hoặc hệ thống memory mới. Chất lượng model và hiệu năng local phải đo thực tế; smoke tổng hợp không thay acceptance dữ liệu thật.

## ADR-038 — Cho phép chọn Gemini cho OCR cơ bản (2026-11-21)

- Quyết định: `OCR_PROVIDER=ollama|gemini` chọn adapter dưới `OcrProvider` khi `OCR_ENABLED=true`. Ollama là mặc định để tương thích các môi trường cũ. Môi trường đã được phép dùng Google có thể chọn Gemini, mặc định model Gemini 3.5 Flash-Lite qua `GEMINI_OCR_MODEL`.
- Cả hai adapter dùng cùng giới hạn concurrency OCR, và các giới hạn trang, ảnh, prefetch của F04 tiếp tục áp dụng. Không tự chuyển provider khi gặp timeout, quota hoặc lỗi model.
- Gemini chỉ nhận ảnh của trang hoặc ảnh nhúng cần OCR, cùng hướng dẫn chép nguyên văn. Key đọc từ biến backend `GEMINI_API_KEY` và gửi qua header HTTPS. Vận hành phải tuân theo quy định xử lý dữ liệu của chủ tài liệu.
- Quyết định này thay phần OCR của ADR-035. Embedding, AI Summary và RAG dùng Ollama. Hợp đồng API, schema, ACL và luồng reindex giữ nguyên.

## ADR-035 — Chuyển toàn bộ AI tài liệu về Ollama (2026-11-08)

- Accepted theo yêu cầu trực tiếp mới nhất; thay thế ADR-022 cho embedding, OCR, Summary và RAG. Giữ Next.js/Express/Atlas/JWT và các boundary provider; Audio Version/TTS không thay đổi.
- `createOllamaProviders` khởi tạo các adapter local. `OLLAMA_BASE_URL`, các model, context và timeout lấy từ environment. Summary/RAG chỉ nhận provider `ollama`; Gemini adapter cũ giữ để bảo toàn lịch sử/test nhưng không được khởi tạo hay fallback runtime. Gemini key không cần cho bốn capability này.
- Local dùng các model đã cài: `qwen3.5:4b` (completion + vision) cho chat/summary/OCR và `nomic-embed-text-v2-moe:latest` cho embedding 768 chiều. Tắt thinking ở request để nhận text/JSON trực tiếp; `OLLAMA_CONTEXT_LENGTH` cấu hình context. OCR giữ transcription-only prompt, giới hạn kích thước/MIME và timeout.
- Nomic v2 có context 512 token. Mẫu chunk giảm xuống 120 từ/overlap 20; không bảo đảm số từ bằng số token, phải kiểm tra dữ liệu dài/bảng và chất lượng trên bộ VERIFIED. Adapter gửi `truncate:false` để không âm thầm cắt nội dung. Query/document dùng tiền tố cấu hình `OLLAMA_QUERY_PREFIX` và `OLLAMA_DOCUMENT_PREFIX` theo model card Nomic (`search_query: ` / `search_document: `); không sửa canonical content. Ngưỡng vector cần hiệu chỉnh lại theo model, không tự công bố chất lượng tương đương Gemini.
- Query/document vector cùng một model. Vector Gemini cũ không tương thích dù cùng 768 chiều; reindex canonical content qua luồng hiện có theo từng tài liệu, kiểm tra READY/model/dimensions trước tài liệu tiếp theo. Không tự re-extract hoặc OCR lại nguồn để đổi embedding. Không sửa tệp gốc, quyền hoặc lịch sử chat.
- Triển khai cloud cần endpoint Ollama mà host Express truy cập được; localhost chỉ hoạt động khi Ollama cùng host/network thích hợp. Chưa thay cấu hình production từ workspace local.

## ADR-022 — Chuyển toàn bộ AI runtime sang Gemini (được ADR-035 thay thế)

- Trạng thái: Accepted theo yêu cầu trực tiếp ngày 2026-09-21; thay thế lựa chọn provider Ollama trong ADR-003/ADR-016/ADR-019/ADR-020 và phần Ollama của Demo 1. Giữ `EmbeddingProvider`, `LlmProvider`, `OcrProvider` làm boundary; không đổi MongoDB Atlas, quyền, tệp gốc hoặc canonical content.
- Chunk tài liệu được nhúng bằng `gemini-embedding-001` với `RETRIEVAL_DOCUMENT`; truy vấn Search/RAG dùng cùng model, cùng `EMBEDDING_DIMENSIONS` với `RETRIEVAL_QUERY`. Mặc định 768 chiều để khớp Atlas index hiện có. Summary và RAG generation dùng Gemini; OCR khi bật dùng Gemini Vision. Không còn request runtime tới Ollama.
- Dữ liệu đã nhúng bằng Ollama phải được reindex từ canonical content trước khi semantic Search/RAG có nguồn Gemini. Không trộn vector hai model hoặc giả định cùng 768 chiều là tương thích. Reindex theo từng tài liệu được kiểm tra, không tự phát hành batch trên dữ liệu thật.
- Gửi chunk, câu hỏi, nội dung tóm tắt và ảnh OCR tới Google theo tác vụ; key chỉ ở backend, không log dữ liệu nhạy cảm. Việc chuyển này có thể phát sinh chi phí và phải kiểm tra hạn mức/model/index trong môi trường vận hành.

## ADR-023 — Share link ổn định có cấu hình

- Trạng thái: Accepted theo yêu cầu trực tiếp ngày 2026-09-24; mở rộng ADR-021 và phần public-share của `SCOPE_DEMO_1.md`.
- Quyết định: link mới dùng short code URL-safe ngẫu nhiên 144-bit lưu cùng SHA-256 để có thể hiển thị/copy lại; không chứa document ID hoặc credential. Một document có tối đa một share active và cập nhật cấu hình không đổi URL. Record có expiry và download grant; public download luôn kiểm tra grant ở backend.
- Public relation chỉ tiết lộ metadata target khi chính target có share active, chưa hết hạn và còn `READY`; nếu không chỉ trả thông báo yêu cầu đăng nhập. `target_element_id` là hint optional để focus nội dung đã có ID, không tạo liên kết tự động tới đoạn/câu.
- Lý do: đáp ứng UX link ổn định/revoke/expire/download và ngăn public source làm cầu nối vượt ACL của target.

## ADR-024 — User được phát hành liên kết public trong ACL

- Trạng thái: Accepted theo yêu cầu trực tiếp ngày 2026-09-30; mở rộng ADR-021/ADR-023.
- Quyết định: User có thể phát hành liên kết public cho document `READY` mà User đang có quyền đọc. User chỉ cấu hình hoặc thu hồi share do chính mình tạo; nếu share active thuộc tài khoản khác thì chỉ được sao chép URL. Admin quản lý được mọi share và mỗi document vẫn chỉ có một share active.
- Lý do: popup Chia sẻ của User cần cùng khả năng phát hành như Admin nhưng không được vượt ACL hiện tại hoặc chiếm quyền quản lý liên kết của tài khoản khác.
## ADR-026 — DocumentAudio lưu bền vững và public playback (2026-10-06)

Trạng thái: lifecycle lưu file được khôi phục theo ADR-028; provider ElevenLabs được thay bằng Piper nội bộ. ADR-027 đã bị thay thế sau xác nhận mô hình Audio Version.

- Accepted theo yêu cầu trực tiếp triển khai phần còn thiếu trong `ke-hoach-public-share-audio.md`. Dùng MongoDB collection document_audio và StorageService hiện có; SpeechProvider ElevenLabs tiếp tục là boundary text → audio, không thêm công nghệ/dependency.
- Một phiên bản hiện hành gồm playlist sections có timing/source element, revision/source hash và trạng thái. Admin generate một lần, người đọc phát file đã lưu. Public không dùng Web Speech hoặc generation endpoint. Worker nền có lease và generation CAS; job gián đoạn được Admin retry sau hết lease.
- Share thêm grant nghe/tải Audio, xem bản gốc độc lập download; public thêm tab Liên kết và danh mục theo kế hoạch mới. Giữ compatibility grants của link cũ. Không mở rộng RAG, user roles, Audio tóm tắt hoặc relation anchor.

## ADR-027 — Trở lại giọng đọc trình duyệt (2026-10-06)

Trạng thái: Superseded bởi ADR-028 sau khi người dùng làm rõ yêu cầu Audio Version, không phải nút đọc TTS.

- Accepted theo yêu cầu trực tiếp: dùng Browser để đọc như trước, không dùng API ElevenLabs. Player dùng Web Speech API chung nội bộ/public; production không khởi tạo SpeechProvider, TTS_ENABLED cũ không bật lại ElevenLabs.
- Nút phát tạo giọng tại trình duyệt; không lưu/xuất file âm thanh. Không thêm engine, dependency hoặc dịch vụ TTS khác. Các giọng thiết bị có thể xử lý cục bộ hoặc online theo browser/OS.
- allow_audio cho phép public đọc nội dung mà không cần stored audio READY. Popup gửi allow_audio_download=false; file legacy/API và ACL giữ tương thích. Không xóa collection/storage cũ. Thời lượng/seek theo nội dung là ước tính, không phải media timing.

## ADR-028 — Audio Version với bộ máy giọng đọc nội bộ (2026-10-06)

- Accepted theo xác nhận mới: mỗi tài liệu có bản Audio do người quản lý tạo/quản lý/chọn chia sẻ. Khôi phục lifecycle stored Audio của ADR-026; thay ElevenLabs bằng Piper executable qua SpeechProvider. Browser chỉ phát file đã lưu, không phải nguồn tạo Audio Version.
- Backend Node/Express và MongoDB/private StorageService giữ nguyên. Piper tạo WAV PCM trên host, text qua stdin và spawn không shell; model/executable/voice/timeout/giới hạn input cấu hình môi trường. Không dùng dịch vụ TTS ngoài hoặc API key; không thêm dependency npm. Runtime/model native được cài riêng, cần tài nguyên CPU/RAM và giữ thông tin nguồn/license của model.
- WAV duration đo từ fmt/data chunks, không có alignment từng từ. Giữ transcript/seek theo section và bản Audio chỉ READY khi mọi section đã lưu hợp lệ.
- ADMIN tạo/tạo lại/retry/xóa và quyết định grant nghe/tải Audio. USER chỉ nghe ACL, không thay đổi grant Audio kể cả link do mình tạo (giữ nguyên grant khi sửa quyền bản gốc/expiry). Public chỉ phát/tải theo grant, share còn hiệu lực và nguồn/revision hiện tại. allow_audio yêu cầu saved Audio READY; Play không gọi engine. Không tạo role mới hoặc voice training.

## ADR-029 — Khôi phục ElevenLabs cùng Piper (2026-10-06)
Yêu cầu mới cho phép ADMIN chọn ElevenLabs hoặc Piper khi tạo Audio Version. ELEVENLABS_TTS_ENABLED độc lập TTS_ENABLED (Piper). Catalogue có namespace; không fallback giữa providers. Playlist vẫn lưu private, metadata MongoDB và quyền nghe/tải giữ nguyên. Chỉ generation gọi provider, Play phát file đã lưu. Không khôi phục endpoint TTS trực tiếp cho người đọc.

## ADR-030 — Giữ bản âm thanh cũ khi tạo lại (2026-10-06)
Theo yêu cầu trực tiếp, tạo lại thêm bản READY mới và giữ các bản cũ đến khi ADMIN xóa riêng. Metadata lịch sử retained_versions nằm trong document_audio; private playback đọc theo ID sau ACL. Public dùng READY mới nhất hợp lệ, vẫn nghe bản cũ trong lúc generation mới chưa hoàn tất. Không công khai lịch sử. DELETE /documents/{documentId}/audio/{audioId} xóa riêng; DELETE gốc và xóa tài liệu dọn tất cả. Giới hạn số bản cấu hình DOCUMENT_AUDIO_MAX_VERSIONS, đạt giới hạn từ chối tạo thêm 409, không tự xóa bản nào.

## ADR-031 — Deployment chỉ dùng ElevenLabs (2026-10-06)
Người dùng xác nhận không cần VAIS1000 khi triển khai Render Free, vẫn dùng ElevenLabs. Tắt TTS_ENABLED (Piper), bật ELEVENLABS_TTS_ENABLED; không cài/download engine/model trên deployment. Adapter Piper giữ làm mã tùy chọn, không được khởi tạo hoặc load model khi flag false. Không đổi lưu file/lịch sử/phân quyền Audio Version. Credit khả dụng của key cần đủ cho generation.

## ADR-032 — Bật lại đọc trực tiếp bằng trình duyệt (2026-11-06)

Theo yêu cầu trực tiếp, bổ sung Web Speech API vào tab Âm thanh nội bộ User/Admin. Không cần cấu hình provider, dependency hoặc migration. Nội dung lấy từ dữ liệu đã kiểm tra quyền của tài liệu READY. Browser/OS cung cấp giọng; không tạo file Audio Version. Giữ ElevenLabs và toàn bộ lưu file/lịch sử/ACL/public share hiện tại; không mở rộng Web Speech ra public.

## ADR-033 — Audio Version nghe phần đã tạo được (2026-11-06)

Theo yêu cầu trực tiếp, thay quy tắc toàn bộ sections phải thành công: sau lỗi giữa chừng, phần đã lưu được công bố READY với `is_partial: true` sau kiểm tra lại ACL/nguồn/lease. Không đổi status enum; `is_partial` là field tùy chọn tương thích dữ liệu cũ. Không có phần nào hoặc kiểm tra không đạt vẫn không phát. Lịch sử/xóa/public dùng lifecycle READY hiện có và thông báo chưa đầy đủ; không tự retry hoặc tạo thêm chi phí. Không tự phục hồi các record FAILED cũ.

## ADR-034 — VieNeu v3 Nano CPU, chỉ chạy khi bấm tạo (2026-11-06)

Người dùng yêu cầu cài bản nhẹ nhất và dùng CPU. Thêm adapter SpeechProvider cho VieNeu v3 Nano ONNX CPU, runtime Python biệt lập trong `.runtime/`, không PyTorch/CUDA, không thay Express bằng Python/FastAPI và không mở Python API server. Node chỉ spawn CLI Python khi Admin bấm tạo/tạo lại Audio Version; đọc catalogue/status/play không nạp model hoặc tạo giọng. Process thoát và giải phóng RAM sau mỗi section; giới hạn đồng thời ở adapter để tránh nhân RAM. Cấu hình model/voice/thread/steps/timeout bằng môi trường; không clone giọng hoặc huấn luyện. Giữ provider hiện có để lựa chọn rõ ràng, không tự fallback.

Dependency ngoài npm: `vieneu==3.8.3` CPU cùng ONNX Runtime và thư viện đi kèm; rủi ro dung lượng tải, lỗi native wheel và chất lượng thấp hơn Turbo. Cài venv riêng, không thay môi trường Python chung. Thay thế có sẵn là Web Speech hoặc ElevenLabs; người dùng đã chọn VieNeu CPU. Model tải sẵn vào disk, chỉ tạo giọng sau thao tác tạo của người dùng. Deployment cloud mặc định tắt VieNeu; local bật riêng.
## ADR-037 — Worker có tiến độ/checkpoint và bản đọc dẫn xuất (2026-11-10)

Theo yêu cầu người dùng, dùng `documents` PENDING làm backlog bền vững, sweep nền định kỳ và queue local giới hạn concurrency. Gia hạn lease suốt tác vụ, kiểm tra owner/attempt/expiry/deletion khi ghi; recover lease hết hạn về PENDING có giới hạn, vượt giới hạn cần Admin retry. Persist canonical marker và chunk batch, tái dùng extraction/vector phù hợp khi phục hồi. Không kéo dài JWT để giữ worker sống. Host phải chạy liên tục; không triển khai hoặc thay gói hosting trong lượt này.

Tiến độ phần trăm là estimate theo công đoạn, upload progress là byte progress riêng. Tab Nội dung tạo bản đọc có hệ thống từ canonical đã cấp quyền, không ghi lại nguồn, không dùng LLM biên tập và không sinh liên kết cấp mục. Tối ưu số batch, giới hạn job đồng thời và timeout PDF helper; không tăng giới hạn file hoặc thay kiến trúc công nghệ.
## ADR-042 — OpenAI diễn giải hội thoại, Ollama sinh câu trả lời (2026-11-30)

Theo yêu cầu trực tiếp, cho phép tách semantic planner khỏi `RAG_LLM_PROVIDER=ollama`. `RAG_PLANNER_PROVIDER=ollama|openai|auto`, mặc định ollama; auto chỉ chọn OpenAI khi có key, không tự thử lại bằng Ollama sau lỗi API. OpenAI Responses qua HTTPS cố định, backend giữ key, `store:false`, reasoning low, JSON object được kiểm tra lại bằng schema Zod và công cụ chỉ đọc hiện có. Không thêm dependency, API endpoint công khai, công cụ ghi hay migration.

Chỉ gửi câu hỏi, lịch sử câu hỏi có giới hạn, trạng thái tác vụ và tên/mã nguồn đã kiểm tra quyền. Không gửi câu trả lời trước, chunk, tệp hoặc embedding. Tên tài liệu và câu hỏi vẫn có thể là thông tin nhạy cảm: tổ chức phải chấp nhận việc gửi chúng ra dịch vụ ngoài; `store:false` không bảo đảm zero data retention. Câu tiếp nối dựa vào chi tiết trong câu trả lời cũ có thể cần hỏi rõ hơn. Answer generation, embeddings, summary và agent vẫn Ollama. Shortcut tóm tắt đang chọn và các truy vấn database rõ ràng giữ luồng trực tiếp. Đo riêng planner provider/model, thời gian và token; không hứa tổng thời gian dưới 10 giây khi Ollama còn là nút thắt.
## ADR-058 — Nhật ký hoạt động chỉ đọc cho Admin (2026-12-06)

Tái dùng audit_logs, thêm GET /audit-logs strict filter/page/limit, kiểm tra Admin cả trước/sau đọc dữ liệu. Chỉ projection event/action/outcome/time/actor/resource/request ID và tên hiển thị actor hiện hành; không trả metadata có thể chứa nội dung hoặc dữ liệu nhạy cảm cũ. Trang /admin/audit-logs lọc, phân trang và tải lại; không sửa/xóa/export log. Thêm index created_at/_id, action/time và actor/time tại startup, không TTL/migration/xóa log.

## ADR-057 — Sửa và gửi lại bản bị từ chối (2026-12-06)

Chỉ owner ACTIVE gửi lại REJECTED qua multipart POST /document-submissions/:id/resubmit với expected_updated_at, metadata strict và tệp tùy chọn. Dùng CAS status/owner/marker/deleted/updated_at; không cho Admin gửi thay owner hoặc gửi lại bản đã duyệt/hủy. Giữ ID/version v1, archive tệp cũ trong file_versions nếu thay, chưa công bố cho USER khác. Lưu submission_history cho từng quyết định và gửi lại (tối đa100event), clear review hiện tại rồi về PENDING_REVIEW; không enqueue trước duyệt. Gỡ tệp mới nếu validation/CAS lỗi; không xóa tệp cũ. Không thêm vai trò.

## ADR-056 — Bộ nghiệm thu RAG model thật có giới hạn (2026-12-06)

Chạy60 tình huống qua Express/RagService với planner/generation thực cấu hình hiện hành, tài liệu giả định có đáp án, ACL/history in-memory và ứng viên keyword/vector giả lập. Phân biệt rõ với150ca orchestration mock; không gọi Atlas, không đưa tệp doanh nghiệp vào API hoặc ghi dữ liệu thử lên kho thật. Script live opt-in riêng, không chạy khi npm test/test:integration mặc định. Kết quả là tiêu chí tự động, không tuyên bố độ chính xác production hoặc hiệu năng Atlas. Báo cáo lưu tmp/rag-evaluation và tóm tắt có thể tái hiện trong docs.
## ADR-059 — Câu hỏi gợi ý theo tài liệu (2026-12-06)

POST /documents/:id/question-suggestions chỉ nhận {} và ID; User/Admin có CONSUME/READY, recheck account/token_version/ACL/source trước/sau generation. Dùng generation provider/model đang cấu hình và chunk lấy mẫu đầu/giữa/cuối theo RAG_TOP_K/budget context, không embedding lại hoặc dùng lịch sử. Model trả tối đa5 question/evidence; validate strict, loại evidence không khớp nguồn, nhãn nội bộ/URL và trùng. Chỉ trả câu hỏi, không evidence hoặc answer. Không coi kiểm tra trích dẫn chuỗi là chứng minh ngữ nghĩa/đọc đủ cả tài liệu.

Cache RAM bounded TTL/LRU/single-flight, mặc định1giờ/100nguồn/1generation đồng thời; cấu hình max1ngày/1000nguồn/8generation. Key gồm source versions/checksum/title/updated_at/model, hit vẫn kiểm quyền hiện hành. Không cache lỗi, không persist DB hoặc ghi chat. Timeout/close abort provider và drain, không worker nền/timer dọn cache. UI tải độc lập để người dùng vẫn nhập câu hỏi; chọn gợi ý chỉ điền composer. Chưa làm gợi ý tiếp nối sau mỗi lượt chat hoặc học từ lịch sử.
