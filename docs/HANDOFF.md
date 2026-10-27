# Handoff

## Cập nhật hồ sơ NKS — 2026-10-18

- gender gửi NKS dùng 0 = Nam, 1 = Nữ theo xác nhận người dùng; client cũ male/female được adapter chuyển đổi. Hồ sơ trả gender dạng số được chuyển thành chuỗi cho client. Không cần biến môi trường hoặc migration mới; triển khai API cùng frontend và tải lại trang hồ sơ để dùng radio mới.
- Cần nghiệm thu bằng phiên NKS hợp lệ: đổi họ/tên và Nam/Nữ, lưu rồi tải lại để đối chiếu. Chưa ghi thử lên tài khoản NKS thật. Lỗi phiên NKS vẫn yêu cầu đăng nhập lại; lỗi upstream thật không được coi là cập nhật thành công.


## Chế độ Sáng/Tối — 2026-10-17

- Nút icon Sáng/Tối chỉ có tại trang chủ và header workspace Admin/User sau đăng nhập; không có trên trang đăng nhập hoặc chia sẻ public. Bấm icon mặt trăng để chuyển Tối, mặt trời để chuyển Sáng; tooltip giải thích thao tác và aria-pressed phản ánh chế độ tối. Trước lần chọn đầu tiên mặc định theo thiết bị, sau khi bấm lưu Sáng/Tối vào localStorage key `document.theme`. Thay đổi preference giữa các tab được đồng bộ bằng storage event. Các trang không có nút vẫn kế thừa màu đã chọn.
- Script tĩnh trong root head áp dụng màu trước paint. Không chứa thông tin tài khoản/token. Storage bị chặn không làm hỏng trang; lựa chọn vẫn dùng được trong trang hiện tại. Không thêm cookie, API, dependency hoặc cấu hình môi trường.
- Thứ tự stylesheet: styles.css → workspace.css → workspace-theme.css → color-theme.css. Inline màu tại danh mục, upload/chi tiết tài liệu, tài khoản và chia sẻ được đổi sang token để dùng được ở light mode. Nội dung tài liệu/PDF giữ cách trình bày nguồn.
- Browser chưa có phiên khả dụng, cần nghiệm thu đổi theme, refresh, điều hướng, đồng bộ hai tab, OS preference, menu mobile và modal ở cả hai chế độ.

## UI/UX chung — 2026-10-17

- Áp dụng UI UX Pro Max cho shell Admin/User, thẻ/bảng/bộ lọc, màu trang chủ và đăng nhập. Chi tiết: `docs/UI_UX_DESIGN.md`.
- WorkspaceLayout thay hai inline layout trùng nhau; CSS nạp tại root theo styles.css → workspace.css → workspace-theme.css. Không thêm dependency runtime hoặc đổi cấu hình triển khai; skill chỉ cần khi tiếp tục thiết kế, có thể dùng từ lượt Codex tiếp theo.
- Browser runtime không có browser khả dụng; cần nghiệm thu hiển thị desktop/mobile trước khi chốt UX. Không thay API/schema/quyền backend.

## Animated icons — 2026-10-06

- Trang chủ `/` và icon thương hiệu trên trang chia sẻ công khai dùng GIF/PNG Flaticon được đóng gói ở `apps/web/public/icons/flaticon/`; không cần thư viện hoặc dịch vụ ngoài. Giữ thư mục public khi build/deploy; các icon này bật `animated` để tải GIF khi hover/focus, reduced motion dùng PNG. Các icon còn lại ngoài trang chủ và thành phần dùng chung mặc định dùng SVG nét đơn, kế thừa màu chữ, không tải ảnh Flaticon.
- Theo yêu cầu người dùng, đã bỏ dòng ghi nguồn khỏi root layout. `sources.json` và README trong thư mục asset vẫn ghi nguồn từng icon và giấy phép. Bản miễn phí yêu cầu attribution hiển thị; khi triển khai cần ghi nguồn ở vị trí phù hợp hoặc giấy phép cho phép không ghi nguồn. Chưa xác minh giấy phép Premium của người dùng.

## Triển khai hiện hành — chỉ ElevenLabs (ADR-031)

Theo yêu cầu mới, local/deployment dùng ElevenLabs và tắt Piper/VAIS1000. Trên Render Environment đặt `TTS_ENABLED=false`, `ELEVENLABS_TTS_ENABLED=true`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` và `ELEVENLABS_MODEL` theo tài khoản; redeploy sau thay đổi. Không cần cài Piper binary hoặc tải VAIS1000. `.env` local đã đổi hai flag, giữ nguyên key/voice/model. `.env.example` bật ElevenLabs; cần điền key/voice trước startup. Vercel chạy giao diện; key nằm trên backend. File Audio giữ StorageService/Google Drive, metadata/lịch sử giữ MongoDB. Các bản cũ tiếp tục nghe sau ACL/grant. Environment Render chưa được thay từ workspace này. Key local hiện được API báo còn 8 credit, câu thử cần 9, nên generation thật vẫn cần hạn mức đủ.

Các hướng dẫn Piper/đa engine dưới đây là tùy chọn trước đây, không cần áp dụng cho deployment ElevenLabs hiện hành.

## Audio Version — vận hành hiện hành 2026-10-06 (ADR-029)

- Nhiều giọng: `PIPER_VOICES` là JSON một dòng gồm các giọng bổ sung, ví dụ `[{"id":"vi-other","name":"Tiếng Việt khác","modelPath":"/models/other.onnx","speakerId":0}]`. Giọng mặc định vẫn cấu hình bằng PIPER_VOICE_ID/NAME/MODEL_PATH. Mỗi id phải duy nhất; speakerId optional là số nguyên không âm và nhỏ hơn num_speakers trong model config. Native Piper dùng `--speaker`; không dùng đường dẫn từ client. GET audio chỉ trả id/name, không trả modelPath/speakerId. Restart API để nạp catalogue mới; chọn giọng rồi tạo/tạo lại Audio Version, bản đã lưu không đổi tự động.
- Model giọng bổ sung cần nguồn/giấy phép phù hợp mục đích. [VIVOS x_low](https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/vivos/x_low/MODEL_CARD) có 65 speakers nhưng MODEL_CARD ghi CC BY-NC-SA 4.0; [25hours_single low](https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/25hours_single/low/MODEL_CARD) ghi license Unknown. Không tự bật hai bộ này trong cấu hình doanh nghiệp; cần chọn model phù hợp sau khi xác định mục đích sử dụng. Giọng VAIS1000 hiện tại được giữ.

- Deploy Web/API cùng phiên bản. API dùng native Piper để tạo WAV và lưu private StorageService; MongoDB giữ document_audio. Piper không cần ElevenLabs key; để thêm ElevenLabs xem cấu hình ELEVENLABS_TTS_ENABLED bên dưới. Người quản lý ADMIN tạo/tạo lại/retry/xóa, USER nghe theo ACL; public chỉ phát bản READY hiện tại theo grant nghe/tải riêng.
- Cài native binary [Piper 2023.11.14-2](https://github.com/rhasspy/piper/releases/tag/2023.11.14-2) phù hợp OS của host API; adapter dùng CLI `--model ... --output_file ...` và stdin UTF-8. Giữ các DLL/shared libraries/espeak-ng-data đi kèm. Không thêm npm dependency/Python API. Binary thuộc nhánh archived; pin phiên bản và quản lý cập nhật runtime riêng.
- Cài model ONNX tiếng Việt và `.onnx.json` cùng tên từ [VAIS1000](https://huggingface.co/rhasspy/piper-voices/tree/main/vi/vi_VN/vais1000/medium); giữ MODEL_CARD/license/attribution của VAIS corpus CC BY 4.0 và các license runtime. Engine/model chạy CPU, cần dung lượng/RAM; WAV lớn hơn MP3 nên giữ giới hạn AUDIO_MAX_BYTES phù hợp. Không có fine-tuning.
- Cấu hình `TTS_ENABLED=true`, `PIPER_EXECUTABLE`, `PIPER_MODEL_PATH` (đường dẫn server), `PIPER_VOICE_ID`, `PIPER_VOICE_NAME`, `PIPER_TIMEOUT_MS`, `DOCUMENT_AUDIO_MAX_INPUT_CHARS`. Lease phải lớn hơn timeout. Cài engine/model trên máy chủ Express, không phải host Next/Vercel. Nếu host không cài được native runtime, cần host API hỗ trợ binary; không tự chuyển qua dịch vụ ngoài.
- Local Windows đã cài engine/model trong `var/tts` (gitignored), `.env` chỉ cập nhật nhóm TTS/Piper và giữ biến khác. Linux dùng gói linux_x86_64/aarch64 tương ứng, cấu hình đường dẫn riêng. Restart API sau thay đổi environment. Khi cả TTS_ENABLED và ELEVENLABS_TTS_ENABLED=false, bản đã lưu vẫn nghe được; generation bị từ chối 503.
- Admin mở tab Âm thanh → Tạo phiên bản âm thanh → theo dõi PENDING/PROCESSING → READY → cấp quyền nghe/tải trong popup. Tạo lại dùng regenerate=true; xóa chỉ xóa Audio. Playlist tải từng phần; Play không gọi engine. Thời lượng đo WAV PCM thật, transcript highlight theo section, không timing từng từ. Job gián đoạn retry sau lease.
- Route speech tạo đoạn trực tiếp không đăng ký với Piper production; không cho USER dùng nó để tạo Audio ngoài workflow người quản lý. Public không có endpoint generation. Model/source revisions và generation CAS vẫn kiểm tra trước mỗi section/public playback.

## ElevenLabs TTS trước đây — không còn là hướng dẫn bật production

- Bật bằng `TTS_ENABLED=true` trên host Express API và cấu hình `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL=eleven_v4`. Không đặt key trong Vercel frontend hoặc biến `NEXT_PUBLIC_*`.
- `ELEVENLABS_VOICE_ID` là giọng mặc định. Thêm các giọng cho người dùng lựa chọn bằng `ELEVENLABS_VOICES=Tên giọng|voice_id,Tên giọng khác|voice_id_khác`; backend chỉ chấp nhận ID trong allowlist này và frontend lấy danh sách qua `GET /api/v1/speech/voices`.
- Có thể cấu hình một pronunciation dictionary đã tạo trên ElevenLabs bằng cả `ELEVENLABS_PRONUNCIATION_DICTIONARY_ID` và `ELEVENLABS_PRONUNCIATION_DICTIONARY_VERSION_ID`; thiếu một trong hai làm startup từ chối cấu hình.
- `POST /api/v1/documents/{documentId}/speech` kiểm tra JWT, ACL, trạng thái `READY` và đoạn text có thuộc raw extraction hiện tại trước khi gọi provider. Request bị rate-limit theo user; lỗi provider trả thông báo 503 an toàn.
- Audio/timestamp được cache RAM có giới hạn theo document revision, voice, model và text. Cache mất khi restart/deploy và không phù hợp cho nhiều instance; nếu cần cache bền vững phải có thiết kế storage riêng được phê duyệt.
- Chủ dữ liệu phải chấp thuận việc đoạn tài liệu được gửi sang ElevenLabs và cấu hình retention/privacy phù hợp trong tài khoản ElevenLabs trước khi bật production.

## Chatbox F07

- Rà soát 2026-10-10: triển khai API trước hoặc đồng thời Web vì Web gửi thêm `context_chat_id` khi hỏi tiếp từ lịch sử. Không thêm dependency, biến môi trường, index hoặc migration bắt buộc. Chat mới lưu `answer_document_ids`; chat cũ tái dựng từ metadata chunk, không đủ nguồn thì ẩn answer. Xem [báo cáo hỏi đáp](QA_AUDIT_2026-10-10.md) về kiểm tra database/model thật và giới hạn nghiệm thu.

- Kết quả `CATALOG` dùng metadata tài liệu `READY` từ `SearchRepository.findAuthorizedDocuments`; câu hỏi danh mục phù hợp theo tiêu đề, mã hoặc mô tả. Danh sách hiển thị tối đa 30 tài liệu đầu, `total_documents` vẫn là tổng số phù hợp. Không cần cấu hình môi trường mới.
- Hỏi đáp loại tài liệu/phòng ban/người đăng chạy trước retrieval: `metadataQuestions.ts` đọc tên từ master data và tài khoản chỉ cho tài liệu đã lọc quyền; kiểm tra lại ACL trước trả lời, thiếu dữ liệu báo rõ. Không cần reindex, migrate hoặc thêm biến môi trường. Ví dụ: “Tài liệu QT.01 thuộc loại nào?”, “Tài liệu QT.01 thuộc phòng ban nào?”, “Tài liệu QT.01 do ai đăng lên?”, “Liệt kê tài liệu thuộc phòng ban Hành chính”. Câu hỏi nội dung vẫn dùng RAG. Nhận diện mẫu tiếng Việt, hỗ trợ không dấu; tài liệu được chỉ rõ bằng tên/mã, filters hoặc nguồn duy nhất của lượt trước trong phiên của chính người dùng; nhiều nguồn thì yêu cầu làm rõ. Lịch sử metadata giữ thông báo chung để tránh lộ sau thu hồi quyền.
- Câu hỏi danh mục không dùng embedding/LLM. Câu hỏi nội dung tiếp tục cần chunk có quyền, model và citation. Cần reindex embedding cũ trước khi kiểm thử RAG với corpus thật; xem mục tái lập chỉ mục bên dưới.
- Lịch sử trả thông báo chung cho `CATALOG`, không lưu tên hoặc tổng số vì quyền có thể thay đổi sau câu hỏi. Chatbox giữ câu trả lời danh mục trong phiên trang hiện tại.
- Câu hỏi “có bao nhiêu loại tài liệu”/“hệ thống này có bao nhiêu loại tài liệu” đọc `categories`, kể cả loại chưa được gắn tài liệu. USER chỉ ACTIVE như API danh mục; ADMIN thấy toàn bộ, câu trả lời tách đang/ngừng hoạt động. Danh sách loại cũng đọc categories. Nhánh này không tìm documents/chunks, không cần reindex/migration hoặc cấu hình mới; không trả `total_documents`. Kiểm tra bằng danh mục có nhiều loại nhưng tài liệu chỉ thuộc một loại, và trường hợp không có tài liệu.

## Public document read-only

- API startup phải tạo index của `document_public_shares`; tài khoản MongoDB cần quyền `createIndex`. Unique partial index `document_id` lọc `active: true`; không dùng `$exists: false` vì MongoDB Atlas từ chối biểu thức đó và API sẽ không khởi động (khi đó cả đăng nhập cũng lỗi).
- Admin hoặc User có quyền đọc có thể tạo link cho document `READY`. User chỉ đổi cấu hình/thu hồi share do chính mình tạo; Admin quản lý mọi share. Nếu share active thuộc tài khoản khác, User vẫn sao chép được URL nhưng không được chiếm quyền quản lý.
- URL Web mới là `/s/{shortCode}` với code ngẫu nhiên 144-bit; route cũ `/public/documents/{token}` vẫn hoạt động. Web gọi public read/download API không kèm JWT, vì vậy Web/API phải dùng HTTPS. Startup cần tạo thêm unique sparse index `short_code`; record cũ không có short code phải revoke rồi tạo lại nếu cần hiển thị URL trong modal.
- `/` là landing page public và form xác thực nằm tại `/login`. Khi một route nội bộ hết phiên hoặc được mở khi chưa có JWT, Web chuyển tới `/login?returnTo=...`; đăng nhập thành công quay lại đúng path/query/hash đã định mở. Chỉ các route nội bộ đã biết được chấp nhận và User thường không được trả về `/admin/*`.
- Thu hồi share, soft-delete document hoặc chuyển document khỏi `READY` làm link mất hiệu lực ở request tiếp theo. Public download chỉ hoạt động khi share bật `allow_download`; media và relation tiếp tục qua public-share validation, không dùng raw storage URL.
- Public viewer có các tab `Thông tin`, `Nội dung`, `Âm thanh`, `Bản gốc`, `Tóm tắt` tương ứng viewer User. Tab âm thanh phát Audio Version đã lưu do ADMIN tạo bằng Piper hoặc ElevenLabs; tab `Bản gốc` chỉ mở PDF khi share bật `allow_download`.

## Tái lập chỉ mục nội dung

- Admin có thể gọi `POST /api/v1/documents/{documentId}/process/reindex` cho tài liệu `READY` đã có `document_contents` để bổ sung schema chunk mới hoặc tạo lại embedding mà không tải lại tệp.
- Endpoint chuyển document sang `PENDING`; search/RAG chỉ thấy lại tài liệu sau khi worker hoàn tất và đặt `indexed_content_revision` bằng `content_revision`.
- Nhánh re-index `CONTENT` luôn force-normalize bảng từ `rows` raw đã giữ lại trước khi tạo chunk/embedding. Đây là chủ đích migration để rule sửa cột, Unicode hoặc repeated header mới cập nhật được `headers/normalized_rows` cũ; viewer phải đọc canonical `headers/normalized_rows`, không trình bày trực tiếp `rows` raw/debug khi canonical rows tồn tại.
- `token_count` hiện là số từ tách theo khoảng trắng đúng với chunker, không phải số token chính xác của model Ollama.
- Với dữ liệu PDF được tạo trước parser `4.2.0-ocr-media`, phải dùng `POST /api/v1/documents/{documentId}/process/reextract` để nhận layout mới cùng OCR/media reference; `reindex` từ `document_contents` không thể khôi phục physical line, ảnh hoặc text scan đã bị bỏ qua. Re-extract ghi physical structured output vào `document_extractions`, logical canonical output vào `document_contents`, rồi tạo lại toàn bộ `document_chunks` và embedding của đúng document đó.
- DOCX cũ chỉ nhận `runs`, paragraph spacing và indentation sau khi Admin gọi `process/reextract`; reindex từ canonical cũ không thể khôi phục formatting đã bị parser trước bỏ qua. PDF cũ cũng cần re-extract để bổ sung style hình học mới. DOC legacy tiếp tục dùng presentation fallback.
- Với DOCX tạo trước parser `2.1.0-structured-lines`, re-extract từ tệp gốc để khôi phục paragraph/explicit break từng bị whitespace normalization làm mất trong table cell; re-index từ canonical đã flatten không thể suy ra lại các dòng này.
- Trước khi reprocess dữ liệu thật, chạy `npm run inspect:pipeline -- <path-to-file> [maxWords] [overlapWords]` để xem JSON của từng tầng mà không ghi database hoặc gọi Ollama. Output chứa nội dung tài liệu nên chỉ dùng trong môi trường developer được kiểm soát, không đưa vào production log.

## 1. Điểm bắt đầu cho người/AI mới

Đọc theo thứ tự:

1. `AGENTS.md`.
2. `docs/PROJECT_BRIEF.md`.
3. `docs/SCOPE_DEMO_1.md`.
4. `docs/AI_ROLE.md` khi feature dùng OCR, embedding, semantic retrieval, summary hoặc RAG.
5. `docs/CURRENT_STATE.md`.
6. Feature đang thực hiện.
7. Phần API, Data Model và Security liên quan.
8. Các file mã nguồn được `docs/CODEBASE_MAP.md` chỉ ra.

Không cần đọc toàn bộ repository trước khi bắt đầu một feature.

## 2. Môi trường đã chốt

- Node.js LTS và npm.
- MongoDB Atlas project/cluster có quyền tạo search index.
- Gemini API key được cấu hình trong backend environment; không cần Ollama cục bộ.
- Thư mục lưu tệp có quyền ghi và không nằm trong public web root.

Biến môi trường phải được mô tả trong `.env.example`; không đưa giá trị bí mật vào tài liệu hoặc commit.

### Chọn private storage

- Local development tiếp tục dùng `STORAGE_DRIVER=local` và `STORAGE_LOCAL_ROOT=./var/private-files`; không cần biến Google Drive.
- Viewer dùng PDF.js cho mọi định dạng. Cài LibreOffice trên host/container API để tạo PDF rendition cho DOC/DOCX/XLS/XLSX; đặt `LIBREOFFICE_EXECUTABLE` thành `soffice` hoặc đường dẫn tuyệt đối, đồng thời cấu hình `PREVIEW_CONVERSION_TIMEOUT_MS` và `MAX_PREVIEW_BYTES`. Conversion chạy với profile tạm riêng cho từng request và không cần ONLYOFFICE Document Server.
- Deployment có persistent Google Drive dùng `STORAGE_DRIVER=google_drive` cùng `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` và `GOOGLE_DRIVE_FOLDER_ID` trong secret manager của backend.
- Credential phải thuộc tài khoản Google Drive vận hành riêng, không liên quan tài khoản/connector Codex. Dùng OAuth offline access với scope tối thiểu `https://www.googleapis.com/auth/drive.file`; folder đích phải được chính OAuth client tạo hoặc được cấp cho app qua file picker để scope này truy cập được.
- Quy trình một lần: bật Google Drive API trong Google Cloud project của tài khoản vận hành; cấu hình OAuth consent và thêm tài khoản làm test user nếu app còn Testing; tạo OAuth client có redirect URI của công cụ cấp token; authorize bằng đúng tài khoản Drive với `access_type=offline`; lưu refresh token vào secret manager; dùng cùng token/client tạo folder riêng rồi lấy `id` làm `GOOGLE_DRIVE_FOLDER_ID`.
- Không tạo public link cho folder/file. API ứng dụng vẫn là đường duy nhất để download sau ACL. Khi chuyển một deployment đã có document từ local sang Google Drive, phải migrate bytes và cập nhật từng `storage_key` có kiểm soát trước; chỉ đổi biến driver sẽ làm các key cũ không đọc được.

### Vận hành F00

1. Dùng Node.js 20.16 trở lên (`pdfjs-dist` dùng để render media PDF yêu cầu mốc này).
2. Chạy `npm ci`.
3. Sao chép `.env.example` thành `.env` và thay toàn bộ placeholder nhạy cảm bằng giá trị cục bộ.
4. Chạy `npm run dev` để `scripts/dev.mjs` khởi động Web và API đồng thời. Không chạy root workspace scripts tuần tự cho dev server; nếu gặp `EADDRINUSE`, đóng tiến trình cũ đang giữ `API_PORT` hoặc `WEB_PORT` rồi chạy lại.
5. Kiểm tra `GET /api/v1/health`; endpoint này là liveness và không yêu cầu JWT.

API validate cấu hình MongoDB/Gemini khi khởi động; endpoint health không kiểm tra độ sẵn sàng của Gemini. Build production chạy `contracts`, sau đó `api`, rồi `web`; API artifact nằm tại `apps/api/dist/server.js`.

### Vận hành F01

- Điền `MONGODB_URI`, `MONGODB_DATABASE`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL`, `BCRYPT_ROUNDS`, `LOGIN_RATE_LIMIT_PER_15_MINUTES`, `API_BASE_URL`, `NEXT_PUBLIC_API_BASE_URL` và `LOGIN_PROXY_TIMEOUT_MS` từ `.env.example`. Trên Vercel, cả hai URL trỏ tới cùng Express API public HTTPS và phải kết thúc ở `/api/v1`; redeploy sau khi đổi biến build-time `NEXT_PUBLIC_API_BASE_URL`. Trang đăng nhập gửi credential tới route cùng origin `/api/auth/login`; Next.js đọc `API_BASE_URL` ở server và proxy tới Express, nên request password không phụ thuộc CORS và không lộ URL cấu hình server-side trong bundle. Next development chạy trong `apps/web` có fallback `http://localhost:4000/api/v1` vì không tự nạp `.env` ở root monorepo; production không dùng fallback khi thiếu cấu hình. HTTP chỉ được chấp nhận khi API host là loopback (`localhost`, `127.0.0.1`, `::1`) để chạy local; mọi host production bên ngoài vẫn bắt buộc HTTPS. Timeout proxy mặc định 45 giây và cấu hình trong khoảng 1–60 giây để chịu được Render cold start nhưng không giữ request vô hạn.
- API kết nối MongoDB lúc khởi động và bảo đảm các index của collection `users`; lỗi kết nối/index làm startup thất bại thay vì chạy ở trạng thái giả khỏe.
- Nếu Node báo `querySrv ECONNREFUSED` trong khi `Resolve-DnsName -Type SRV` vẫn thành công, đặt `MONGODB_DNS_SERVERS` thành danh sách IP DNS phân cách bằng dấu phẩy (ví dụ DNS do tổ chức cung cấp). Để trống biến này để dùng DNS mặc định của Node.
- F01 không có public registration. Tài khoản Admin đầu tiên phải được nạp bởi dữ liệu quản trị/seed được kiểm soát; bộ seed Demo chính thức thuộc F09 và mật khẩu không được đặt trong source.
- Production phải đi qua HTTPS. API tin một reverse proxy (`trust proxy = 1`) và từ chối endpoint nhận password nếu request không được đánh dấu secure.
- Web giữ access token trong `sessionStorage` và gửi Bearer token; `/admin/users` có search/filter/sort/pagination và `/admin/users/{id}` hiển thị chi tiết, chỉnh sửa và khóa/mở khóa tài khoản LOCAL, còn quyền thật luôn được kiểm tra ở API. Trạng thái NKS trên UI là lần xác minh gần nhất, không phải realtime; UI không cho thay đổi trạng thái NKS.
- NKS contract hiện chỉ cho lấy hồ sơ của phiên đang đăng nhập; không có API Admin get-by-id/list/lock đã xác minh. `last_synced_at` chỉ được cập nhật sau phản hồi NKS thành công; lỗi refresh đặt `account_sync_status=FAILED` nhưng không xóa snapshot hoặc tự đổi account status.
- Mặc định `ADMIN_AUTH_DRIVER=local` giữ đăng nhập bcrypt hiện tại. Để bật NKS trên Render, đặt `ADMIN_AUTH_DRIVER=nks`, các URL `NKS_ACCOUNT_LOGIN_URL`, `NKS_ACCOUNT_PROFILE_URL`, `NKS_ACCOUNT_UPDATE_PROFILE_URL`, `NKS_ACCOUNT_UPDATE_PASSWORD_URL`, `NKS_ACCOUNT_UPDATE_AVATAR_URL`, `NKS_ACCOUNT_UPDATE_CCCD_URL`, `NKS_ACCOUNT_MEDIA_BASE_URL`, cùng `NKS_ACCOUNT_API_TIMEOUT_MS`, `NKS_ACCOUNT_UPLOAD_TIMEOUT_MS`, `NKS_PROFILE_IMAGE_MAX_BYTES`, `NEXT_PUBLIC_NKS_PROFILE_IMAGE_MAX_BYTES`, `NKS_ADMIN_IDENTIFIER`, `NKS_ADMIN_IDENTIFIERS` và `NKS_LOCAL_ADMIN_USERNAME` theo `.env.example`. Đặt `NKS_DEFAULT_USER_DEPARTMENT_NAME=Tài chính` trước khi cho phép provision User NKS mới; tài khoản đã tồn tại không phụ thuộc biến này. Phòng ban phải tồn tại và active tại thời điểm tạo User mới. Adapter gửi tất cả endpoint tài khoản NKS bằng `POST multipart/form-data`; không đổi sang JSON hoặc tự đặt header `Content-Type` vì NKS sẽ không đọc được `access_token` trong JSON và multipart boundary phải do runtime sinh. Hai biến giới hạn ảnh phải cùng giá trị để frontend chặn tệp quá lớn trước khi giải mã và backend tiếp tục kiểm tra tại ranh giới API. Timeout upload mặc định 60 giây, tách khỏi timeout 10 giây của request hồ sơ thông thường. Media base cần trỏ tới thư mục public HTTPS mà NKS dùng cho avatar/CCCD tương đối. Chạy lệnh sync sau khi đổi allowlist: script giữ/nâng các identifier được cấu hình thành Admin, hạ mọi Admin còn lại thành USER thuộc phòng ban cấu hình, tăng `token_version` và audit từng thay đổi. Script dừng nếu biến phòng ban trống hoặc phòng ban không tồn tại/inactive.
- Khi driver NKS bật, login luôn thử credential MongoDB trước rồi mới fallback NKS. Vì vậy Admin nội bộ vẫn đăng nhập được bằng mật khẩu MongoDB; chỉ credential nội bộ không khớp mới tạo outbound request. Identifier chưa có record được provision sau khi NKS xác thực thành công: allowlist nhận `ADMIN`, ngoài allowlist nhận `USER` thuộc phòng Tài chính cấu hình. Nếu phòng ban cấu hình không tồn tại hoặc inactive, request bị từ chối và không tạo record.
- Phiên access token NKS chỉ nằm trong RAM của process API và hết hạn cùng JWT nội bộ; đổi mật khẩu xóa phiên và thu hồi JWT. Sau restart/deploy, người dùng phải đăng nhập lại. Không triển khai nhiều instance nếu chưa có sticky session hoặc thiết kế session store dùng mã hóa/TTL; tuyệt đối không chuyển token NKS xuống browser hay lưu plaintext trong MongoDB.
- Log `server_started` cho biết `auth_driver` và revision Git. Khi login NKS thất bại, tìm event `nks_auth_rejected` để biết `stage=login|profile`, `reason` và HTTP status upstream; log này không chứa identifier, credential, token hoặc response body.
- Khi đăng nhập Admin NKS, cả `NKS_ADMIN_IDENTIFIER` và alias `NKS_LOCAL_ADMIN_USERNAME` đều được chấp nhận ở API nội bộ; alias được đổi về identifier NKS trước khi gửi multipart lên upstream.

#### Nạp hai tài khoản đăng nhập demo

1. Đặt `DEMO_ADMIN_PASSWORD` và `DEMO_EMPLOYEE_PASSWORD` trong environment cục bộ; hai giá trị phải khác nhau và dài 8–128 ký tự.
2. Chạy `npm run seed:demo-users`.
3. Đăng nhập bằng `admin` (role `ADMIN`) hoặc `user_tchc` (role `USER`, phòng `TCHC`).

Lệnh có thể chạy lại: nó dùng username/code làm khóa, không tạo trùng tài khoản hoặc phòng ban. Nếu mật khẩu environment thay đổi, seed cập nhật hash và thu hồi token cũ. Seed không ghi mật khẩu hay hash vào log/repository.

Lưu ý bảo mật: một credential có dạng thật từng xuất hiện trong phiên bản được Git theo dõi của `.env.example`. File hiện tại đã dùng placeholder, nhưng người quản trị phải rotate credential nếu từng có hiệu lực và xử lý lịch sử Git trước khi chia sẻ repository ra ngoài.

### Vận hành F02

- API khởi động sẽ bảo đảm index `departments.code`, `departments(status,name)` và `categories.code`; lỗi tạo index làm startup thất bại.
- Trang `/admin/departments` và `/admin/categories` dùng cùng JWT trong `sessionStorage`. UI chỉ hiện thao tác ghi sau khi xác nhận role qua `/auth/me`; API vẫn là lớp phân quyền quyết định.
- F03 DONE: upload `multipart/form-data` dùng Multer stream vào tệp tạm có giới hạn; file được chuyển vào local private storage ngoài static path với key sinh phía server. UI tài liệu có tại `/admin/documents` và `/documents`; worker nội dung đã được triển khai trong phần mã nguồn F04.
- Startup tạo unique index và timeline index cho `recently_opened_documents` và `document_bookmarks`. `POST /documents/{id}/open` chỉ chạy sau khi trang chi tiết tải được; các API gần đây/bookmark luôn lọc lại ACL hiện tại, vì vậy không dùng hai collection này như bằng chứng quyền truy cập.
- Startup bảo đảm unique token/short-code, unique share active theo tài liệu và index creator timeline cho `document_public_shares`; `GET /document-shares` trả danh sách cá nhân cho User hoặc toàn hệ thống kèm creator cho Admin.
- F02 đã DONE: mọi list/count tài liệu production dùng ACL filter BSON `ObjectId`; upload/update từ F03 cũng bắt buộc master data active và allowlist tồn tại, khử trùng đúng access level.
- Khi triển khai F03/F05/F06/F07, mọi MongoDB query tài liệu và relation target phải dùng `DocumentAccessService` qua `documentAccessFilters.ts`; không sao chép biểu thức ACL vào repository/controller mới.
- F05 cho phép relation tới URL HTTP(S). Khi API khởi động, repository tạo index `relations_unique_v2` gồm source/target document/target URL/type rồi bỏ index cũ `relations_unique`; tài khoản MongoDB cần quyền quản lý index. URL ngoài chỉ được lưu và mở, không được backend tải hoặc lập chỉ mục.
- Deactivate phòng ban trả conflict nếu còn User active hoặc tài liệu chưa soft-delete. Phải chuyển các tham chiếu trước rồi gửi lại yêu cầu.

### Vận hành F04

- API khởi động bảo đảm index thường của `document_chunks`/`document_extractions`, chuyển lease hết hạn sang `FAILED/PROCESSING_STALE`, rồi enqueue các tài liệu `PENDING` chưa xóa.
- OCR mặc định tắt. Để bật OCR cơ bản qua Gemini Vision, đặt `OCR_ENABLED=true`, cấu hình `GEMINI_OCR_MODEL`, `OCR_MAX_PAGES`, `OCR_MIN_TEXT_CHARACTERS`, `OCR_TIMEOUT_MS` và `OCR_MAX_IMAGE_BYTES`. Ảnh được gửi tới Google qua `generateContent` dạng inline data có giới hạn kích thước.
- PDF/DOCX đã xử lý trước khi có OCR/media reference phải dùng `process/reextract`; `reindex` không thể dựng ảnh hoặc text OCR từ canonical cũ. Endpoint `GET /documents/{id}/media/{mediaRef}` kiểm tra ACL trước khi đọc tệp gốc và không chấp nhận raw storage path.
- Gemini Embedding dùng `GEMINI_EMBEDDING_MODEL` (mặc định `gemini-embedding-001`) và `EMBEDDING_DIMENSIONS` (mẫu 768); vector trả về phải đúng kích thước. Chunk dùng `RETRIEVAL_DOCUMENT`, Search/RAG dùng `RETRIEVAL_QUERY`. Pipeline chỉ gửi nội dung chunk theo batch, không gửi metadata quyền hay tệp gốc. Không cần Ollama local.
- AI Summary dùng Gemini; cấu hình `GEMINI_API_BASE_URL`, `GEMINI_SUMMARY_MODEL` và secret `GEMINI_API_KEY` chỉ ở backend runtime/secret manager; không commit key. Các giới hạn dùng `AI_SUMMARY_TIMEOUT_MS`, `AI_SUMMARY_MAX_INPUT_CHARS`, `AI_SUMMARY_MAX_OUTPUT_CHARS`; input là canonical semantic content đã cắt giới hạn, không phải tệp gốc. Khi provider lỗi, document vẫn `READY` với `ai_summary_status=FAILED`; reindex/reextract sẽ thử lại. Không log prompt, key hoặc summary.
- Sau khi bật AI Summary và restart API, startup tự chuyển các tài liệu `READY` chưa có summary hoặc từng `DISABLED` sang re-index `CONTENT`, rồi hàng đợi tạo summary bằng provider hiện hành. Đây là migration một lần cho dữ liệu dẫn xuất; summary `READY` hoặc `FAILED` không tự chạy lại. Trong thời gian re-index, tài liệu tạm rời `READY` nên không tham gia Search/RAG. Nếu thiếu `document_contents`, summary được đánh dấu `FAILED/SUMMARY_NO_CANONICAL_CONTENT` và Admin phải re-extract đúng tài liệu từ tệp gốc.
- Tạo Atlas Vector Search index tên bằng `MONGODB_VECTOR_INDEX` trên collection `document_chunks`. Với cấu hình mẫu `EMBEDDING_DIMENSIONS=768`, dùng definition:

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
    { "type": "filter", "path": "document_id" }
  ]
}
```

- Nếu đổi model hoặc dimensions, cập nhật `numDimensions` đồng thời và đợi Atlas báo index `READY` trước khi kiểm thử semantic search. Không dùng index thường `createIndex()` thay cho Atlas Vector Search index.
- Metrics trong process gồm queue depth, số job thành công/thất bại, thời gian xử lý trung bình và embedding latency trung bình; structured log chỉ ghi ID, attempt, model, batch size, latency/chunk count/error code, không ghi nội dung.
- Manifest `data/demo/documents.csv` hiện không chứa tệp đã xác minh và không có bản ghi PDF, nên acceptance “một PDF và một DOCX từ manifest đạt READY” phải chờ dữ liệu F09 hoặc người vận hành cung cấp tệp/provenance đã xác minh.
- Quy trình reprocess an toàn: chọn một PDF `READY`; lưu/đối chiếu checksum và ID; gọi `POST /documents/{id}/process/reextract` bằng Admin đúng một lần; chờ `READY`; kiểm tra `document_extractions.raw_structured_document` có `bbox/line_id/region_id/column_index/alignment`, canonical có `source_bboxes/source_line_ids`, cùng `document_chunks.element_ids` và embedding model/dimensions; chỉ sau khi người vận hành duyệt kết quả mới lặp lại cho document khác. Không chạy batch tự động trong Demo 1.

### Vận hành F06

- API vẫn cung cấp `GET /api/v1/search` với ba mode `KEYWORD`, `SEMANTIC`, `HYBRID` để giữ tương thích backend. UI nhiều tài liệu cũ không còn điểm vào; `/search` và `/admin/search` chuyển hướng về kho tương ứng. Trang chi tiết `READY` mở mặc định ở `Xem văn bản có liên kết`; tìm keyword tương đối/tuyệt đối chỉ xuất hiện tại chế độ này. Chỉ PDF hiển thị thêm `Xem văn bản gốc`.
- Startup tạo text index `documents_search_text` trên mã/tiêu đề/mô tả và `document_chunks_search_text` trên nội dung với `default_language: none` để không stem sai tiếng Việt. Cả Search F06 và từ khóa trong `GET /documents` dùng lại `documents_search_text`; không tạo text index thứ hai trên collection `documents`.
- Semantic/hybrid dùng Atlas Vector Search index `MONGODB_VECTOR_INDEX` mô tả ở F04. Filter `document_id` phải tồn tại trong definition; API luôn lấy danh sách document `READY` có quyền trước rồi đưa danh sách đó vào keyword và vector retrieval.
- `SEARCH_KEYWORD_CANDIDATES`, `SEARCH_VECTOR_CANDIDATES`, `SEARCH_RRF_K`, `EMBEDDING_DIMENSIONS`, `GEMINI_EMBEDDING_MODEL` và `SEARCH_RATE_LIMIT_PER_MINUTE` phải khớp môi trường. Keyword vẫn dùng được khi Gemini lỗi; semantic/hybrid trả `503 DEPENDENCY_UNAVAILABLE`.
- Structured log Search chỉ có mode, latency và các count; không ghi query, chunk đầy đủ, vector hoặc ACL. Search response chỉ trả metadata tài liệu an toàn, excerpt tối đa và trang/vị trí nguồn.

### Vận hành F07

- Endpoint `POST /api/v1/rag/query` và trang `/ask` dùng hybrid retrieval F06. Chỉ document `READY`, chưa xóa và trong ACL mới vào candidate pool; backend đọc lại quyền trước khi dựng context và sau model call trước khi trả answer/citation.
- Runtime AI dùng Gemini cho RAG generation, query/document embedding, AI Summary và OCR tùy chọn. Cấu hình `GEMINI_RAG_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_SUMMARY_MODEL`, `GEMINI_OCR_MODEL`, `GEMINI_API_KEY`; `AI_SUMMARY_PROVIDER` và `RAG_LLM_PROVIDER` chỉ nhận `gemini`. Thiếu key không chặn khởi động hoặc đăng nhập, nhưng các tác vụ AI sẽ thất bại cho đến khi backend có key hợp lệ.
- Chunk cũ nhúng bằng Ollama không tương thích vector Gemini dù đều 768 chiều. Trước khi nghiệm thu semantic/RAG, Admin phải reindex từng document `READY` từ canonical content qua `POST /documents/{id}/process/reindex`, chờ `READY`, kiểm tra `embedding_model=GEMINI_EMBEDDING_MODEL` và vector/index đúng chiều; không chạy batch tự động. Tài liệu không có canonical content cần re-extract riêng. Giữ checksum/tệp gốc và đối chiếu kết quả trước khi tiếp tục document kế tiếp.
- Chỉ bật Gemini sau khi chủ dữ liệu chấp thuận việc question và chunk đã lọc quyền được gửi tới Google. API key không được đưa vào URL, source, browser, log hoặc DTO. F07 không gửi JWT, ACL, storage key, metadata người dùng hay tệp gốc.
- Các giới hạn vận hành gồm `RAG_TOP_K`, `RAG_MAX_CONTEXT_TOKENS`, `RAG_MIN_VECTOR_SCORE`, `RAG_LLM_TIMEOUT_MS`, `RAG_MAX_CONCURRENT_REQUESTS`, `RAG_MAX_ANSWER_CHARS`, `RAG_CIRCUIT_FAILURE_THRESHOLD`, `RAG_CIRCUIT_OPEN_MS` và `RAG_RATE_LIMIT_PER_MINUTE`. Trích dẫn trả toàn bộ chunk đã kiểm tra quyền, không cắt ở 500 ký tự.
- `COMPLETED` chỉ được trả khi model dùng ít nhất một citation key hợp lệ; citation DTO do backend dựng từ chunk. Thiếu bằng chứng trả `NO_CONTEXT` mà không gọi chat model; provider/retrieval lỗi trả `503`, không dùng kiến thức model để bù nguồn.
- Startup tạo index timeline và TTL của `chats`; F08 dùng cùng repository để đọc lịch sử.

### Vận hành F08

- `CHAT_RETENTION_DAYS` là số ngày giữ chat và feedback, mặc định 90. Khi startup, chat cũ chưa có `expires_at` được backfill từ `created_at`; MongoDB TTL xóa bất đồng bộ. Thay đổi giá trị chỉ áp dụng trực tiếp cho chat mới; muốn đổi hạn hàng loạt cho dữ liệu cũ phải dùng migration được duyệt riêng.
- `GET /chats` chỉ trả lịch sử của chính tài khoản đăng nhập, kể cả Admin; tham số `user_id` bị từ chối 403 và chi tiết chat của người khác trả 404. Lượt xem lịch sử cá nhân của Admin được ghi audit không chứa question/answer. Khi đọc, kiểm tra lại mọi nguồn bằng ACL/trạng thái hiện tại; nếu mất quyền hoặc không tái dựng đủ nguồn, giữ câu hỏi nhưng ẩn câu trả lời và nguồn ngoài quyền.
- `POST /feedback` là upsert idempotent theo `chat_id + user_id`; unique index và retry duplicate-key chống race. Admin không được phản hồi thay User. Feedback chỉ dùng cho đo lường thủ công, không được đưa thẳng vào prompt hoặc fine-tune.
- `GET /admin/metrics` chỉ trả count tài liệu chưa soft-delete, user, query và hai loại feedback; không trả nội dung câu hỏi, câu trả lời hoặc tài liệu. Demo 1 không có API xóa lịch sử thủ công.

### Chuẩn hóa bảng F04

- Pipeline giữ Camelot làm extractor PDF và chạy `TableNormalizer` ngay sau extraction. `document_contents.rows` là raw/debug; `headers` và `normalized_rows` là canonical semantic source.
- Tài liệu cũ có raw table trong `document_contents` có thể dùng re-index từ `CONTENT`; worker ghi lại normalized canonical content bằng lease guard trước khi tạo chunk. Nếu bản cũ đã mất raw row/provenance thì dùng re-extract từ tệp gốc.
- Bảng record tạo một chunk cho mỗi data row, không overlap giữa các row. Chunk/search provenance có `table_id`, `source_row_ids`, page và source element ID.
- PDF.js hiện có word coordinates trong extractor nhưng word trong bbox bảng bị loại trước khi tạo element; bridge Camelot chỉ xuất bbox toàn bảng và `table.data`, không xuất cell boundary/word bbox/span. Vì vậy repair PDF hiện dùng span thật khi có (DOCX/XLSX), còn PDF chỉ suy luận group row và repair 13-digit ID khi header/schema đủ chắc chắn; trường hợp khác được đánh dấu `needs_review`.

## 3. Quy trình một feature

1. Kiểm tra branch và working tree.
2. Đọc đặc tả và xác nhận dependency đã `DONE`.
3. Triển khai đúng phạm vi.
4. Chạy lint/typecheck/test/integration/build.
5. Review `git diff` bằng prompt độc lập.
6. Sửa finding hợp lệ và chạy lại kiểm tra.
7. Cập nhật `docs/CURRENT_STATE.md`, `docs/CODEBASE_MAP.md`, OpenAPI/Data Model nếu cần.
8. Người dùng quyết định commit/merge.

## 4. Những điều không được tự quyết

- Thay stack hoặc thêm database/queue mới.
- Mở đăng ký công khai.
- Bỏ qua lọc quyền trong search/RAG.
- Tự coi relation AI gợi ý là chính thức.
- Chấp nhận `.doc`/`.xls` trực tiếp mà không cập nhật scope và parser.

## 5. Khi gặp mâu thuẫn

Ghi vào phần Blocker của `docs/CURRENT_STATE.md`, nêu file và yêu cầu mâu thuẫn, sau đó dừng phần bị ảnh hưởng. Không âm thầm chọn một phương án.
# Re-extract dữ liệu pipeline cũ

Sau khi triển khai parser PDF `4.2.0-ocr-media` và DOCX `2.3.0-ocr-media`, tài liệu cũ không tự có ảnh/OCR. Admin gọi `POST /api/v1/documents/{documentId}/process/reextract`; worker đọc lại tệp gốc, dựng cấu trúc và media reference, chạy OCR khi được bật, ghi đè `document_contents`, rồi tái tạo toàn bộ chunk/embedding. Re-index từ `CONTENT` không sửa được cấu trúc đã flatten và không bổ sung được media/OCR. Biến cấu hình chunk là `CHUNK_SIZE_WORDS` và `CHUNK_OVERLAP_WORDS`; tên `*_TOKENS` cũ vẫn được đọc làm fallback migration.
# Bàn giao F03.3 — DocumentAudio legacy (được thay thế bởi giọng đọc trình duyệt)

- Khởi động API bình thường để tạo unique index `document_audio_document_unique`. Không cần dependency mới hoặc backfill Audio; share cũ mặc định không có quyền nghe/tải Audio. `allow_original_view` thiếu ở link cũ kế thừa allow_download.
- Bật `TTS_ENABLED=true` và cấu hình ElevenLabs server-side hiện có khi muốn tạo Audio. READY vẫn nghe được khi tắt TTS vì playback chỉ dùng MongoDB/private storage. Không đặt key vào NEXT_PUBLIC.
- Cấu hình mới trong `.env.example`: `DOCUMENT_AUDIO_MAX_SECTIONS`, `DOCUMENT_AUDIO_MAX_BYTES`, `DOCUMENT_AUDIO_LEASE_MS`; lease phải lớn hơn ELEVENLABS_TIMEOUT_MS và đủ cho một thao tác provider/storage. Giới hạn section tính cả title và hàng bảng. Private local storage phải nằm trên volume bền vững; nếu dùng Google Drive thì tiếp tục dùng driver hiện có.
- Admin mở tài liệu READY → tab Âm thanh → chọn giọng → Tạo phiên bản âm thanh. POST trả 202, UI poll status. Sẵn sàng rồi mới bật “Nghe phiên bản âm thanh” trong modal chia sẻ; tùy chọn tải Audio độc lập, tải theo từng phần của playlist.
- Tạo lại dùng cùng endpoint với regenerate=true. Retry FAILED dùng POST; khi process/API restart làm gián đoạn job, đợi lease hết hạn rồi retry. Không tự resume/call provider sau restart. File phần cũ được dọn khi retry/regenerate/delete; xóa document chờ Audio cleanup và từ chối nếu Audio đang xử lý.
- Public xem PDF/Office rendition qua `/original` với grant xem bản gốc riêng; LibreOffice vẫn là điều kiện vận hành Office preview. Cấp quyền xem gửi bytes PDF cho trình duyệt; download grant điều khiển endpoint/nút tải riêng, không phải DRM.
- Chưa chạy nghiệm thu bằng ElevenLabs/Atlas/storage thật. Browser runtime không có phiên khả dụng nên chưa xác nhận responsive/nghe thực tế trên desktop/tablet/mobile. Timing dùng alignment, không đo thời lượng container file bằng decoder; nếu cần timing từng từ/độ chính xác media tuyệt đối thì bổ sung sau.
- MongoDB và object storage không có transaction chung: process chết đúng giữa save file và save manifest có thể để file orphan không có storage key trong record; cần đối soát storage khi vận hành dài hạn. Generation fencing vẫn chặn worker cũ xuất bản record.

## Tạo Audio Version bằng ElevenLabs hoặc Piper
Bật ELEVENLABS_TTS_ENABLED=true và cấu hình ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL; thêm giọng qua ELEVENLABS_VOICES dạng Tên|id,Tên|id. TTS_ENABLED chỉ bật Piper và có thể chạy đồng thời. Restart API sau khi đổi môi trường. Admin chọn giọng có nhãn ElevenLabs/Piper trong tab Âm thanh rồi tạo hoặc tạo lại. ElevenLabs gửi nội dung canonical ra dịch vụ và dùng hạn mức tài khoản; key không đưa ra client. Không tự fallback. Cấu hình local đã bật ElevenLabs với key/voice có sẵn. Voice ID API có namespace piper__ hoặc elevenlabs__; file cũ vẫn nghe được.

## Audio history và giao diện — ADR-030
Deploy Web/API/contracts đồng bộ. Tab Âm thanh chọn bản đã lưu để nghe; Tạo lại giữ bản cũ, Xóa âm thanh chỉ xóa bản đang chọn. Bản READY mới nhất được dùng cho share; bản cũ đúng nguồn vẫn nghe được khi tạo bản mới thất bại/đang chạy. ADMIN xóa riêng bằng DELETE documents/{documentId}/audio/{audioId}; endpoint DELETE gốc xóa tất cả. DOCUMENT_AUDIO_MAX_VERSIONS mặc định 10, có thể cấu hình và restart API. Khi đầy, trả 409 yêu cầu xóa bản không cần dùng, không tự loại bản cũ. Nếu xóa storage lỗi, retry cùng ID hoặc xóa tất cả để hoàn tất cleanup. Lịch sử cũ chỉ nghe sau ACL, public không chọn lịch sử. Mongo không cần đổi index/migration; retained_versions là trường optional.

## Xử lý lỗi tạo âm thanh ElevenLabs
Nếu trạng thái FAILED báo hết hạn mức: mở tài khoản ElevenLabs tương ứng key đang cấu hình, kiểm tra credit còn lại và giới hạn usage của API key. Cần phục hồi hạn mức hợp lệ hoặc cấu hình key có quyền Text to Speech và đủ hạn mức; restart API nếu đổi key rồi bấm Thử lại. Không sửa model/voice chỉ vì nhận quota_exceeded. API có thể trả HTTP 401 cho quota; phải đọc mã detail.status, không kết luận mọi 401 là key sai. Adapter chỉ ánh xạ mã allowlist sang thông báo cố định, không lưu/log upstream message. Bản READY cũ vẫn được giữ và phát; không tự retry job FAILED. Lời gọi thử local ngày 2026-10-06 nhận 401 quota_exceeded, chưa tạo file thật thành công.

Cập nhật chẩn đoán credit: quota_exceeded nghĩa hạn mức khả dụng không đủ cho yêu cầu, không đồng nghĩa balance bằng 0. Lời gọi local với key trong .env ngày 2026-10-06 được ElevenLabs báo quota 10000, remaining 8, required 9; endpoint thường và timestamps giống nhau. Khi dashboard cho số khác, kiểm tra đúng tài khoản/workspace/key và xem % là used hay remaining. Thông báo mới chỉ trích xuất remaining/required là số nguyên an toàn từ mẫu quota; không đưa raw response vào metadata/log. Job FAILED cũ giữ thông báo lúc thất bại; bấm Thử lại sau khi xử lý hạn mức để nạp thông báo hiện tại.
