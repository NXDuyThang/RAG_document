# Decision Log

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

## ADR-022 — Chuyển toàn bộ AI runtime sang Gemini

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
