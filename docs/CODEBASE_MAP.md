# Codebase Map

## Hộp thoại và ô nhập Hỏi đáp

- `apps/web/src/components/WorkspaceFormDialog.tsx` cung cấp dialog gốc, quản lý focus, Escape và tiêu đề dùng chung cho các biểu mẫu. `apps/web/src/app/hub.css` chứa kiểu nút đóng, footer và màu thao tác.
- `apps/web/src/components/QuestionAnswerView.tsx` quản lý chiều cao ô nhập theo nội dung. `QuestionPrompts.tsx` hiển thị danh sách gợi ý trong hội thoại mới.

## UI/UX lần 5

- `apps/web/src/app/login/login.css` định dạng bố cục đăng nhập, biểu mẫu và bộ chọn tài khoản. `apps/web/src/app/hub.css` cung cấp màu và kiểu dùng chung trong workspace.
- `apps/web/src/components/AccessBadge.tsx` hiển thị nhãn và biểu tượng quyền truy cập. `apps/web/src/components/confirmAction.tsx` cung cấp xác nhận thao tác cho giao diện quản trị.
- `apps/api/src/interfaces/http/documentWorkflowRoutes.ts` xác thực và kiểm tra đầu vào khi xóa vĩnh viễn từ thùng rác. `apps/api/src/infrastructure/mongodb/documentWorkflows.ts` quản lý lượt dọn dẹp và gọi `documentRepository.ts` để dọn dữ liệu phụ thuộc.

## Đăng nhập và hoạt động phiên

- `apps/web/src/app/login/lucian-sign-in.css` chứa ô nhập, nút hiện mật khẩu và trạng thái gửi theo Lucian #403.
- `LoginAccountSwitcher.tsx` áp dụng Lucian #037 cho danh sách tài khoản đã lưu. `LoginAlert.tsx` áp dụng Lucian #072 cho thông báo trên form. Cả hai dùng `lucian-login-feedback.css` trong thư mục `apps/web/src/app/login`.
- `apps/web/src/components/watchSessionActivity.ts` theo dõi tương tác và báo hoạt động qua `POST /auth/session/activity`. `WorkspaceEntry` gắn bộ theo dõi, `sessionRecovery` xử lý nháp và chuyển về đăng nhập.
- `apps/api/src/domain/auth/AuthService.ts` kiểm tra hạn bất hoạt theo mã phiên và cấp JWT mới khi còn hoạt động. `authRoutes.ts` nhận thao tác hoạt động và đăng xuất. `authSessionRepository.ts` lưu hạn phiên trong MongoDB, còn `workspaceSessionFetch.ts` dùng JWT mới cho yêu cầu API của cùng phiên.

## Giao diện điện thoại và bảo vệ HTTP

- `apps/web/src/app/mobile-workspace.css` điều chỉnh điều hướng, menu và trang hỏi đáp trên điện thoại. `WorkspaceLayout.tsx` dùng chung dữ liệu điều hướng với sidebar.
- `apps/api/tests/integration/requestProtection.test.ts` kiểm tra origin, header, hạn mức, kích thước JSON và kiểu đầu vào trước khi truy vấn tài khoản.

- `.github/workflows/ci.yml` kiểm tra mã trên GitHub Actions và gọi triển khai production sau khi CI đạt. `deploy/linode/deploy-release.sh` nhận mã nguồn của commit qua SSH, build release và đổi phiên bản đang chạy. `deploy/linode/` chứa cấu hình systemd, Nginx và quyền sudo cho tài khoản triển khai.

- `apps/api/src/domain/rag/AttachmentQuestionService.ts` đọc văn bản/ảnh tạm cho trang hỏi đáp chung, chọn ngữ cảnh có giới hạn và đối chiếu tên nguồn. Điểm vào là `POST /rag/attachments/query` trong `ragRoutes.ts`, giao diện nằm trong `QuestionAnswerView.tsx`.

## Điều hướng vào kho tài liệu và Hỏi đáp

- `apps/web/src/components/authNavigation.ts` chọn đích theo vai trò cho hai đường dẫn mặc định `/documents` và `/ask`. Hai trang dùng `WorkspaceEntry.tsx` để chọn đích từ phiên hiện tại trước khi tải dữ liệu trang. Luồng login dùng cùng quy tắc với vai trò từ phản hồi API.

## Giao diện hỏi đáp, chia sẻ và nhật ký

- `apps/web/src/app/feature-pages.css` định nghĩa kiểu chữ, bố cục và trạng thái cho Hỏi đáp, Quản lý chia sẻ, Chia sẻ nội bộ, Nhật ký hoạt động và tài liệu công khai. Root layout nạp CSS sau các lớp giao diện chung. Các trang dùng chung token sáng/tối và bộ icon hiện có.

## Giao diện danh sách quản trị (2026-12-15)

- `apps/web/src/app/admin/directory.module.css` định nghĩa kiểu chữ, bảng, bộ lọc và trạng thái dùng chung cho danh sách phòng ban và tài khoản.
- `apps/web/src/app/admin/master-data-page.tsx` hiển thị tổng theo trạng thái và thao tác tạo, khóa hoặc mở khóa phòng ban. `apps/web/src/app/admin/users/page.tsx` hiển thị tìm kiếm, bộ lọc, danh sách và phân trang tài khoản.

## Danh sách câu hỏi có sẵn — 2026-12-14

`apps/web/src/components/QuestionPrompts.tsx` và `QuestionPrompts.module.css` hiển thị các dòng câu hỏi không viền. `QuestionAnswerView.tsx` dùng danh sách mẫu để gửi ngay, còn `DocumentQuestionSuggestions.tsx` điền gợi ý vào ô soạn thảo. Bố cục khi chưa có tin nhắn nằm trong `apps/web/src/app/document-actions.css`.

## Thanh thao tác và chế độ xem tài liệu — 2026-12-14

- `apps/web/src/components/DocumentControls.tsx` dùng chung thanh hành động và dãy tab cho Admin và User. `ControlIcon.tsx` bổ sung SVG cho thao tác theo dõi, sửa, phiên bản, liên kết và khôi phục. `apps/web/src/app/document-controls.css` điều chỉnh thanh công cụ, tab, tìm kiếm theo chiều rộng vùng đọc và hộp phiên bản.
- `DocumentWorkflows.tsx` và CSS module cùng tên quản lý vị trí nút thùng rác, bộ lọc phản hồi và điều khiển so sánh. `DocumentValidity.tsx` đặt nút sửa bên cạnh khoảng ngày.

## Các thao tác tài liệu và phản hồi — 2026-12-14

- API trong `apps/api/src/interfaces/http/documentWorkflowRoutes.ts`, lưu trữ trong `infrastructure/mongodb/documentWorkflows.ts`, nối vào app.ts và server.ts. notificationRepository.ts ghép thông báo UPDATED, historyRepository.ts đặt lại dấu xem. documentRoutes.ts và DocumentService.ts dùng `domain/documents/versionComparison.ts` để đối chiếu văn bản.
- Web dùng `apps/web/src/components/DocumentWorkflows.tsx` và CSS module cùng tên trong danh sách Admin, hai trang chi tiết, DocumentFileVersions và Dashboard. Kiểm thử mới tại `apps/api/tests/{unit,integration}/documentWorkflows.test.ts`.

## F03 — Hiệu lực tài liệu (2026-12-14)

`packages/contracts/src/index.ts` định nghĩa DocumentValidity và validityStatus. API dùng `interfaces/http/validation.ts`, `documentRoutes.ts` và `domain/documents/DocumentService.ts` để ghi thời hạn qua upload và PATCH. `apps/web/src/components/DocumentValidity.tsx` và CSS module cùng tên cung cấp ô nhập, nhãn và trình sửa cho trang danh sách và chi tiết. Kiểm thử ở `documentValidity.test.ts` và `documentManagement.test.ts`.

## F09 — CLI kiểm tra bộ dữ liệu (2026-12-14)

- `apps/api/src/scripts/demo/validateDemo.ts` nhận `--validate`, kiểm tra tham chiếu, quyền khai báo, quan hệ và câu hỏi trong bốn CSV. `manifest.ts` đọc UTF-8 và CSV. `evidence.ts` kiểm tra provenance, SHA-256 và dấu hiệu định dạng tệp.
- `apps/api/tsconfig.demo.json` biên dịch riêng CLI cho `npm run seed:demo -- --validate`. Kiểm thử trong `apps/api/tests/unit/demoValidation.test.ts` dùng thư mục tạm.

## Đọc tài liệu có deadline — 2026-12-14

apps/web/src/components/documentResource.ts: readDocumentResource/DocumentResponseError bọc fetch+body, no-store, timeout và abort; dùng tại kho/chi tiết User, SourceDocumentReader và AuthenticatedDocumentImage. Tests: apps/api/tests/unit/documentResource.test.ts. pdfPageNavigation.ts xác định trang PDF khi scroll chạm đáy hoặc toàn bộ trang vừa khung, kiểm thử tại unit/pdfPageNavigation.test.ts. documentPresentation.documentImageText tách nội dung ảnh Word legacy với OCR PDF; tests trong documentPresentation.test.ts. Không entry point/backend module mới.

## Đóng gói lịch sử hội thoại — 2026-12-14

apps/api/src/domain/rag/conversationHistory.ts đóng gói một turn đã kiểm quyền vào JSON budget, chia giới hạn answer, giữ câu hỏi, đánh dấu answer_truncated và cắt an toànUnicode; dùng trong SemanticConversationPlanner và conversationContext. Kiểm thử tại unit/conversationHistory, semanticConversationPlanner, conversationContext, openAiPlannerProvider/env và integration/openAiPlannerRouting. Không persistence hoặc model call riêng.

## Giải thích thêm theo hội thoại — 2026-12-06

apps/api/src/domain/rag/elaborationFollowup.ts: grammar hẹp cho yêu cầu mở rộng câu trả lời và tạo truy vấn độc lập không lồng; dùng trong SemanticConversationPlanner/conversationContext sau kiểm provenance/ACL/phiên bản. Kiểm thử tại unit/elaborationFollowup, semanticConversationPlanner, conversationContext và integration/semanticConversation.

## Siết chia sẻ công khai — ADR-060, 2026-12-06

- `domain/publicShares/publicationPolicy.ts`: fingerprint source/ACL/versions và grant snapshot key. types.ts thêm PublicShareApproval; MongoPublicDocumentShareRepository persist stamp + expectedShareId CAS update/revoke.
- PublicDocumentShareService: authoritative Admin checks, explicit consent, rotate legacy/expired/unapproved, publication validity mọi anonymous route/recheck sau I/O, relation target redaction, approved-share reader cho RAG. publicDocumentRoutes role middleware/strict query/private cache; validation.publicShareOptions yêu cầu literal true.
- DocumentAccessService.canShareDocument chỉ Admin READY; createApp nối approved reader cho shared stats. Không đổi internal read ACL.
- DocumentShareDialog: consent/cảnh báo restricted/approval_required; User details canCreatePublic=false, /shares hướng dẫn nội bộ; WorkspaceLayout đổi nhãn. shareManagement thêm approval state/retire expired; PublicDocumentView thông báo policyblocked.
- Public share integration đổi assertion User publish cũ thành Admin explicit/USER403, thêm legacy allroutes/source-version/approver revocation/post-I/O cases. publicSharePublication unit kiểm hash/canonical ACL và Mongo CAS; fix type annotation helper live cũ để typecheck toàn repo đạt.

## Đánh giá trong câu trả lời — 2026-12-06

- `apps/web/src/components/AnswerFeedback.tsx`: toolbar thích/không thích và form reason/comment độc lập từng chat_id, request lock/abort, local saved/error status, POST /feedback hiện có.
- QuestionAnswerView: HistoricalAnswer/LiveTurn gắn component trong assistant bubble, bỏ panel/state feedback toàn hội thoại; rating không đổi selected/context/session. AnimatedIcon thêm SVG like/dislike; document-actions.css style scoped/theme/focus/touch targets.
- Không thêm route/schema/dependency; dùng lại integration historyFeedback cho quyền/validation/upsert, kiểm chứng tương tác UI bằng browser trên production snapshot.

## Gợi ý câu hỏi và kiểm tra chia sẻ — 2026-12-06

- `domain/rag/DocumentQuestionSuggestions.ts`: sampling/grounded-output validation, source/version ACL fencing, TTL/LRU/single-flight, timeout/concurrency, close/drain.
- `interfaces/http/documentQuestionRoutes.ts`: POST /documents/:id/question-suggestions, auth/validation/rate/private-no-store. createApp nối generation config hiện hành; server shutdown abort/drain gợi ý trước close DB.
- `components/DocumentQuestionSuggestions.tsx`: tải câu hỏi scoped, stale/abort guards, loading/error/retry, điền composer; QuestionAnswerView thay mẫu cứng riêng tài liệu. SourceDocumentReader bỏ manual extracted toggle.
- Config3key DOCUMENT_QUESTIONS_*, .env.example, DTO DocumentQuestionSuggestionsResponse; không schema DB mới. Unit documentQuestionSuggestions/env; integration documentQuestionSuggestions và3ca public share matrix; live documentQuestionModel opt-in riêng.

## Nghiệm thu và quản trị — 2026-12-06

- `apps/api/tests/datasets/rag-live.v1.ts`, `tests/live/ragRealModel.test.ts`, `jest.live.config.cjs`:60ca model thật trên fixture, chạy opt-in npm run test:rag-live; base Jest loại live khỏi suite mặc định. Report tmp/rag-evaluation/real-model-60.json.
- `domain/rag/{documentSummaryScope,metadataQuestions,SemanticConversationPlanner}.ts`: phân biệt chỉ dẫn đoạn văn/nguồn khác và bên tiếp nhận hồ sơ/danh bạ hoặc metadata phòng ban.
- DocumentService.resubmit, documentRoutes POST resubmit, DocumentRepository.updateSubmission CAS REJECTED/PENDING_REVIEW; submission_history DTO/contracts; DocumentSubmissions form gửi lại và history.
- `interfaces/http/auditRoutes.ts`: schema query và route Admin read/recheck. MongoAuditRepository trong authRepositories.ts có list projection/index; server startup gọi indexes. AuditLogDto/ListResponse ở contracts.
- `apps/web/src/app/admin/audit-logs/page.tsx`, `components/AuditLogList.tsx`, `app/audit-logs.css`: trang nhật ký, bộ lọc/phân trang/theme/mobile; entry navigation WorkspaceLayout.
- `tests/integration/auditLogs.test.ts`, `tests/unit/auditRepository.test.ts`: quyền, projection, filter, recheck và thứ tự; mở rộng documentSubmissions/documentSubmissionRepository cùng classifier regressions.

## Nút tài liệu và âm thanh — 2026-12-05

- `apps/web/src/components/DocumentReloadButton.tsx`: nút tải/xử lý lại dùng chung, icon, nhãn, trạng thái chờ và chặn nhấn lặp khi request chưa xong.
- `apps/web/src/app/document-actions.css`: giao diện scoped cho nút reload, nhóm điều khiển phát/tùy chọn nghe và nút quản lý âm thanh; dùng theme tokens, responsive và reduced motion. Import sau các stylesheet theme tại root layout.
- Admin documents, DocumentSubmissions và DocumentAudioPlayer dùng chung nút reload. StoredDocumentAudioPlayer nhóm các nút phát/tua, tùy chọn và âm lượng; dùng cả trang nội bộ và chia sẻ.

## Tăng tốc VieNeu — 2026-12-05

- infrastructure/vieneu/VieNeuWorker.ts: worker JSONL private, tham số khởi động Nano CPU/Turbo CUDA dùng chung với one-shot, acknowledge/timeout, kiểm tra/xóa WAV, idle và cleanup.
- infrastructure/speech/createDocumentAudioProvider.ts: danh mục preset Nano và Turbo GPU tùy cấu hình, dùng chung routing và FIFO. scripts/vieneu/runner.py tải model cục bộ tương ứng khi có tác vụ.
- VieNeuSpeechProvider.ts: chọn warm/one-shot, key theo runtime config, FIFO/retry cũ và close khi shutdown. VieNeuSpeechError.ts tách mã lỗi an toàn, vẫn re-export từ provider để tương thích.
- scripts/vieneu/runner.py --session: một engine, nhận text từng dòng, stdout chỉ ready/done, SDK diagnostics không vào protocol.
- SpeechProvider.close?/AudioSpeechProvider.close/DocumentAudioService.shutdown: drain và đóng các engine duy nhất, tránh model còn nằm sau shutdown.
- env/createDocumentAudioProvider/.env.example: VIENEU_KEEP_ALIVE_MS (0–300000, default30000).
- Unit vieneuWarmWorker.test.ts: reuse, queue, idle restart, idle-closing race, config switch, crash/retry, malformed protocol, audio invalid, inference/startup timeout và cancel. Bổ sung env/close tests.

## VieNeu dài/ổn định — 2026-12-05

- VieNeuSpeechProvider: FIFO có timeout/giới hạn, retry local có giới hạn, typed safe errors, seed model identity, AbortSignal kill/cleanup.
- scripts/vieneu/runner.py: nhận seed đã validate và truyền infer; requirements/model không đổi.
- DocumentAudioService: preflight BSON size, kiểm tra current manager/source, heartbeat/abort/drain; SpeechProvider và AudioSpeechProvider chuyển signal nội bộ.
- MongoDocumentAudioRepository.renewLease + inMemoryDocumentAudio: gia hạn lease độc lập không ghi đè checkpoint.
- app.ts/server.ts: inject users để kiểm tra quyền hiện hành và stopDocumentAudio khi shutdown.
- TtsNormalizer: ưu tiên câu ở nửa sau mỗi phần, giữ Unicode/source; env/.env.example đổi giới hạn có cấu hình; DocumentAudioPlayer diễn giải tiến độ/hàng chờ.
- Unit vieneuSpeechProvider/documentAudioService/documentAudioRepository/env/createDocumentAudioProvider: FIFO/retry/abort/seed/heartbeat/quyền/metadata/playlist hơn500phần; integration Audio hiện có giữ auth/ACL/invalid/missing/duplicate/playback.

## Hoàn thiện giao diện hồ sơ/bản gửi/tài khoản — 2026-12-05

- profile/page.tsx: bỏ thẻ CCCD, IdentityImage và copy các trường CCCD vào state; giữ thông tin cá nhân/avatar/password.
- DocumentSubmissions.tsx: /auth/me lấy phòng ban USER hiện hành; select controlled ưu tiên chỉnh sửa/lựa chọn chủ động, chỉ dùng mặc định khi tạo mới và phòng ban ACTIVE.
- WorkspaceLayoutProps.pageActions: đặt thao tác cấp trang cạnh tiêu đề; admin/users mở `UserCreateDialog` từ đây để modal dùng được trên điện thoại.

## Thông báo và TXT context — 2026-12-05

- domain/notifications/types.ts + infrastructure/mongodb/notificationRepository.ts: projection trạng thái documents đã lọc owner/ACL, phân trang/count/unread và receipt notification_reads.
- interfaces/http/notificationRoutes.ts: GET /notifications, POST /notifications/read; app/server wiring và index khởi động.
- web/components/NotificationCenter.tsx + app/notifications.css: chuông, dialog native, read state, polling, light/dark/responsive; WorkspaceLayout gắn chung hai vai trò.
- DocumentSubmissions/DocumentService: mục riêng, mở form upload, refresh trạng thái; tracking metadata bản đã duyệt không đòi READY nhưng giữ ACL.
- domain/processing/EmbeddingChunker.ts: isolate/split context-overflow TXT/MD, giữ vector/hash/source; ProcessingService lưu checkpoint/chunk_index sau refinement.
- OllamaEmbeddingProvider: phân loại context error typed và không log phản hồi gốc.
- integration/notifications, unit/notificationRepository/embeddingChunker; bổ sung documentSubmissions/processingService/ollamaEmbeddingProvider.

## Bulk users — 2026-12-04

- AuthService.createUsersBulk + POST /users/bulk trong authRoutes: băm/lưu tuần tự qua UserRepository, quyền hiện hành, kết quả từng dòng. MongoUserRepository/index users không đổi.
- `components/UserCreateDialog.tsx` dùng một modal cho tạo đơn lẻ và tạo hàng loạt, có xem trước và giữ các dòng chưa tạo. `components/bulkUserInput.ts` đọc CSV/TSV và đối chiếu giới hạn số dòng với API.
- Kho tài liệu User/Admin và kệ tài liệu gần đây/đã đánh dấu dùng lại `components/DocumentShareDialog.tsx` cho thao tác chia sẻ tại danh sách.
- components/bulkUserInput.ts: đọc/ghiTSV, giữ password nguyên vẹn và validate giới hạn/cột.
- integration/bulkUsers.test.ts + unit/bulkUserInput.test.ts: persistence/login/hash, schema/role/replay/concurrency/revocation/audit/DB/rate và parser.
- profile/page.tsx: bỏ nút, dialog, state/handler upload CCCD; giữ card căn cước chỉ đọc.

## VieNeu-only — 2026-12-04

- apps/api/src/infrastructure/speech/createDocumentAudioProvider.ts: factory generation chỉ VieNeu, giữ namespace vieneu__ để tương thích các bản đã lưu. app.ts không đăng ký engine/standalone speech legacy.
- tests/unit/createDocumentAudioProvider.test.ts: catalogue, cờ retired, voice ngoài catalogue và local failure không fallback HTTP. env.test/documentAudioService/publicDocumentShare kiểm tra cấu hình chỉ VieNeu, giữ playback cũ và chặn voice retired.
- Adapter SpeechProvider/error/parser legacy còn trong source để kiểm thử dữ liệu/lifecycle cũ, không được production factory nối tới dịch vụ ngoài.

## Hồi quy form và ngày hết hạn — 2026-12-04

- apps/web/src/components/WorkspaceFormDialog.tsx: native modal dùng cho upload Admin, tạo master data và sửa tài khoản; focus, Escape, busy và body scroll.
- apps/web/src/components/shareExpiry.ts: ngày local, validate ngày tùy chọn và tính expiry tại thời điểm lưu; DocumentShareDialog gọi helper và khóa lưu trước khi tải settings.
- apps/api/tests/unit/shareExpiry.test.ts: 12 ca ngày sai/quá khứ/nhuận/UTC-local/relative time. Browser QA và kết quả lệnh xem CURRENT_STATE mục2026-12-04; không thêm endpoint/module backend.

## ADR-049 — bản đọc có liên kết và văn bản UTF-8

- apps/api/src/domain/processing/PlainTextExtractor.ts: decode/validate UTF-8, canonical TXT/MD cho pipeline hiện có.
- apps/web/src/components/pdfReadingLinks.ts: kiểm tra URL, khớp chữ và highlight, chỉ whole-document links.
- apps/web/src/components/PdfReadingOverlay.tsx: đo vùng chữ PDF.js, overlay anchor/mark theo zoom/trang.
- SourceDocumentReader.tsx + PaginatedPdfViewer.tsx: mặc định Nội dung PDF/Word, danh sách quan hệ được cấp quyền và fallback trích xuất.
- PublicDocumentShareService.original: chặn xem nguồn công khai; Download vẫn độc lập.

### Nhận diện trang chia sẻ công khai

- `components/KnowledgeHubBrand.tsx`: logo SVG KnowledgeMark trích từ trang chủ và brand link AI Knowledge Hub; trang chủ reuse KnowledgeMark, PublicDocumentView reuse cả brand.
- `PublicDocumentView.tsx` + styles.css: header/title/footer/read-only/tabs/error/loading và skip link responsive theo theme tokens, không thêm auth/workspace.
- `app/public/layout.tsx`, `app/s/[shareToken]/page.tsx`: browser title AI Knowledge Hub và robots/referrer metadata cho cả hai đường dẫn public.

### Hoàn thiện bản gửi / v1 / feedback Admin (ADR-048)

- `contracts.INITIAL_DOCUMENT_VERSION`, `DocumentService.saveUpload`, `types.toDocumentDto`, `documentFileVersions`: gán v1 lúc tạo mới, fallback initial label cũ và kiểm tra trùng nhãn.
- `DocumentSubmissions.tsx`/styles.css: dialog gửi/sửa/duyệt, focus/ESC/restore, list version/phân loại, validation reason và hành động chính/phụ.
- `HistoryService.upsertFeedback` chỉ kiểm tra owner cho cả hai role; `QuestionAnswerView.tsx` rating ở history/live và trạng thái gửi.
- Regression cập nhật/thêm trong documentService, documentDto, documentFileVersions, documentSubmissions, historyService, historyFeedback tests.

### Gửi và duyệt tài liệu (ADR-047)

- `DocumentService.submit/submissions/submission/downloadSubmission/changeSubmission`: upload riêng chưa enqueue, owner/Admin authorization, CAS duyệt/edit/hủy, queue sau approve.
- `documentRepository.ts`: listSubmissions lọc owner/ACL/status trước count/paging; updateSubmission CAS; index bản gửi; catalog filter AND ACL.
- `documentRoutes.ts`: `/document-submissions` GET/POST, PATCH `/:id`, POST `/:id/review` và `/withdraw`, GET `/:id/download`. Rate limit trước multipart, strict schema trong validation.ts.
- `apps/web/src/components/DocumentSubmissions.tsx`: upload/progress, edit/hủy, review/reject/ACL, download, list/filter/pagination. Entry `/documents/submissions` và `/admin/documents/submissions`; liên kết từ kho User/Admin.
- `tests/integration/documentSubmissions.test.ts`, `tests/unit/documentSubmissionRepository.test.ts`: ownership, validation, dedupe/cleanup, CAS race/idempotency, queue failure, rate limit, ACL isolation, repository query/worker guard.

- F03 đọc từng trang: `components/PaginatedPdfViewer.tsx` xếp trang PDF thật, lazy canvas/text layer, nhập/chuyển trang và zoom. `SourceDocumentReader.tsx` fetch preview có `purpose=reading` cho Nội dung PDF/DOC/DOCX ở Admin/User. `domain/documents/DocumentPreviewService.ts` chứa cache một rendition, kiểm tra quyền lại và hàng đợi native Office; `validation.ts`/`documentRoutes.ts` validate query/revision. Unit `documentPreviewPagination.test.ts`, integration `pagedDocumentReading.test.ts`; renderer HTML cũ vẫn còn cho tương thích, không là mặc định Nội dung.

- F03 source Word reading: `domain/documents/SourceWordHtml.ts` dựng HTML an toàn từ cây Word qua Mammoth/JSZip; `SourceDocumentReadingService.ts` quản lý ACL/revision/cache và luồng DOC→DOCX qua `LibreOfficeWordConverter` tại `DocumentPreviewService.ts`. Endpoint `/documents/:documentId/reading` ở `documentRoutes.ts`, khởi tạo ở `app.ts`. Frontend `components/SourceDocumentReader.tsx` dùng chung cho chi tiết Admin/User, CSS `.source-word-*` tại `styles.css`. Test: `sourceWordHtml.test.ts`, `wordReadingConverter.test.ts`, `sourceDocumentReading.test.ts` và JWT thực trong `documentManagement.test.ts`; fixture tổng hợp `helpers/sourceWordFixture.ts`.

- `apps/web/src/components/documentReadingFlow.ts`: projection per-page cho Nội dung Admin/User: gộp dòng PDF thành đoạn, bbox vùng phải/hai cột, số trang và caption; giữ nguồn/alias. `documentReadingLayout.ts` áp typography và whitespace, `StructuredDocumentPresentation.tsx` opt-in bảng bố cục. GET text dùng `DocumentService.readingDocument` + `processing/SourceFormatting.ts` để phục hồi tab DOCX chỉ đọc, sau ACL và bảo toàn revision/DB. Tests: `documentReadingFlow`, `documentReadingFormatting` (unit/integration), `documentReadingLayout`; helper test `readingDocumentFixture` dùng nguồn giả lập, không đưa tệp người dùng vào test.

- `apps/api/src/domain/rag/databaseQuestions.ts`: phân loại bảo thủ câu chỉ cần dữ liệu trước planner; dùng các executor catalog/metadata/accounts/shares hiện có. `conversationContext.ts` hỗ trợ `allowModelRewrite=false` cho tham chiếu dữ liệu rõ ràng; `RagTrace` đánh dấu `database_lookup`. Unit `databaseQuestions.test.ts` và integration `databaseAnswers.test.ts` kiểm chứng planner bật/Ollama lỗi vẫn trả số liệu đúng, phân quyền và tham chiếu hội thoại.

- `apps/api/src/domain/rag/documentQuestionScope.ts`: đối chiếu tham chiếu nguồn với đúng tài liệu đã được kiểm tra quyền/READY, dùng chung cho semantic compile và guard legacy; trả thông báo phạm vi cố định, không tra tài liệu ngoài scope. QuestionAnswerView ẩn badge COMPLETED/NO_CONTEXT, giữ CitationList.

- `apps/api/src/domain/processing/DocumentSummaryService.ts`: worker tóm tắt nền độc lập với READY/indexing, dùng summary lease/revision/attempt guard trong MongoProcessingRepository. `server.ts` chạy thêm summary queue/sweep; backlog bền vững vẫn nằm trong collection documents, không thêm dịch vụ ngoài.

- Trang chủ theo ảnh mẫu (2026-11-25): `apps/web/src/app/page.tsx` + `home.css` chứa header, hero và ba thẻ tính năng; CSS `.hub-*` tách khỏi workspace. `apps/web/public/images/knowledge-hub-hero.webp` là ảnh nền minh họa được tạo bằng Imagegen, prompt/nguồn tại `images/README.md`. Link Bộ sưu tập dùng `/documents?view=bookmarks`, parse allowlist ở `documentListFilters.ts` và mở bộ lọc cá nhân hiện có trong `documents/page.tsx`; unit test tại `homeDocumentNavigation.test.ts`.

- `apps/api/src/domain/rag/SemanticConversationPlanner.ts`: JSON Schema, gom history/state đã kiểm tra quyền, deadline, compiler kế hoạch chỉ đọc và đối chiếu tên/mã/filter. `RagService` dùng kết quả typed thay phân loại từ khóa khi flag bật; `LlmProvider` gửi schema native cho Ollama.
- `apps/api/tests/integration/semanticConversation.test.ts` và `tests/unit/semanticConversationPlanner.test.ts` (dưới `apps/api/`): kiểm tra planner bật với model giả, kiểm tra quyền/history/filter và lỗi schema/deadline. `scripts/evaluate-semantic-planner.mjs`: đo diễn giải bằng Ollama thật với fixtures giả, không dùng Atlas hoặc lịch sử sản xuất.

- `apps/api/src/domain/rag/sourceClarification.ts`: nhận lượt cung cấp tên/mã, nối với tác vụ tóm tắt đang chờ; đối chiếu mã trong quyền và chặn giải nghĩa mã đơn lẻ bằng kiến thức chung. `MongoChatRepository.findLatestTurnBySession` lấy lượt mới nhất còn TTL để kiểm soát vòng đời pending. `tests/integration/ragClarification.test.ts` (dưới `apps/api/`) kiểm tra hội thoại ba nguồn, mã sai/thiếu, quyền, đổi phiên/chủ đề và chống chèn state từ client.

- `apps/api/src/domain/rag/queryUnderstanding.ts`: phân tích intent, đích nguồn/tham chiếu, bộ lọc thống kê, định dạng và nhu cầu Agent; dùng chung trong thực thi và đánh giá, không gọi model/database.
- `apps/api/tests/datasets/rag-context.v1.json`, `tests/integration/ragEvaluation.test.ts` và `tests/helpers/ragFixture.ts` (dưới `apps/api/`): dataset giả, bộ chạy qua API và fixture dùng chung cho kiểm thử RAG. `scripts/evaluate-rag.mjs` chạy đánh giá theo split, lưu báo cáo JSON theo nhóm.

- `apps/api/src/domain/rag/documentSummaryScope.ts`: đối chiếu tên/mã của một hoặc nhiều tài liệu cần tóm tắt với danh mục đã lọc quyền; hỗ trợ khác biệt dấu và khoảng trắng, yêu cầu làm rõ khi trùng tên hoặc thiếu nguồn. Chọn prose/table theo số nguồn thật và làm sạch nhãn trích dẫn nội bộ trong answer, giữ mã/thuật ngữ nguồn thật.

- `GET /api/v1/chat-sessions` trong `historyRoutes.ts` và `MongoChatRepository.listSessions`: gom lịch sử theo phiên của owner trước phân trang. `QuestionAnswerView` mở transcript qua GET `/chats?session_id=...`.
- `apps/web/src/components/documentChatSession.ts` lưu mã phiên theo tài khoản và tài liệu. Tab Hỏi đáp dùng API `/chats` để khôi phục lượt khi mở lại. `RagService` chọn giới hạn lịch sử riêng khi đầu vào có đúng một ID tài liệu.

- `apps/api/src/domain/rag/conversationContext.ts`: diễn giải câu hỏi tiếp nối từ bộ lọc, danh sách có thứ tự và lịch sử giới hạn theo owner/session. Kiểm tra lại nguồn trước khi tham chiếu hoặc đưa lịch sử vào model.

- `apps/api/src/infrastructure/createOcrProvider.ts`: chọn adapter OCR ảnh Gemini/Ollama theo cấu hình, dùng chung limiter và được PDF/DOCX dùng qua `OcrProvider`. `createOllamaProviders.ts` khởi tạo embedding và completion đến Ollama.

- `.codex/hooks.json` và `.codex/hooks/antigravity-review.mjs` lưu cơ chế review Antigravity CLI đã được tắt theo yêu cầu. hooks.json có hooks rỗng và script bỏ qua lời gọi từ CLI còn cache; không tự gửi review. Kiểm thử hành vi bằng `node --test .codex/hooks/antigravity-review.test.mjs`.

- `apps/web/src/components/SuggestionInput.tsx`: ô gợi ý có nhập và lọc văn bản, hỗ trợ mở lại đầy đủ lựa chọn và điều hướng bàn phím. Dùng cho tài liệu đích và từ khóa trong form thêm liên kết Admin.

## Local development launcher — 2026-11-18

- `scripts/dev.mjs`: nạp cấu hình local, kiểm tra các cổng trước khi spawn Web/API, xử lý lỗi/thoát và dừng cây tiến trình con trên Windows. Các helper export chỉ phục vụ kiểm thử, không tự khởi động khi import.
- `apps/api/tests/unit/devLauncher.test.ts`: kiểm tra cổng hợp lệ/bị chiếm/trùng, giải phóng probe, fail trước khi spawn npm và dừng watcher cùng server con Windows. Không truy cập Mongo hoặc dữ liệu doanh nghiệp.

## F03 — Phản hồi upload (2026-11-12)

- `apps/web/src/components/documentUpload.ts`: XHR multipart có authorization và byte progress; xử lý HTTP/network/abort/timeout, không tự retry POST hoặc hiển thị body HTML từ proxy.
- Trang Admin documents dùng ID trực tiếp từ select phòng ban/danh mục/phạm vi và state lỗi upload riêng; refresh danh sách không xóa lỗi trong popup. Unit `apps/api/tests/unit/documentUpload.test.ts` kiểm tra transport và các trường hợp lỗi.

## F07 — Trạng thái/timing/khôi phục phiên (2026-11-11)

- `apps/api/src/domain/rag/RagTrace.ts`: duration theo request/route và callback stage, không nội dung; RagService/ReadOnlyDocumentAgent đo retrieval/context/model/planner/tools.
- `apps/api/src/domain/rag/answerPolicy.ts` chứa system prompt dùng chung, kiểm tra mã sinh ra và mã trích dẫn, cùng ánh xạ trích dẫn trong câu sang thứ tự tài liệu nguồn của frontend.
- `apps/api/src/interfaces/http/ragRoutes.ts`: JSON hoặc SSE theo Accept trên cùng POST có auth/schema/limit; stage/result/failure/heartbeat. `LlmProvider.ts`: allowlist native Ollama timing; `errorHandler.ts`: Retry-After cho concurrency 429; app.ts expose header qua CORS.
- `apps/web/src/components/ragTransport.ts`: parser fetch SSE/JSON, stage label, terminal/error/Retry-After. `sessionRecovery.ts`: expiry redirect một lần, notice login, question draft owner/path/TTL. QuestionAnswerView/WorkspaceLayout/login/AccountIdentity dùng chung helper.
- Tests mới `apps/api/tests/unit/{ragTrace,ragTransport,sessionRecovery}.test.ts`; mở rộng Ollama provider và integration documentAgent cho stage trước model, result sau ACL, revocation và busy/retry/auth/schema/anchor.

- `apps/api/src/domain/rag/socialReplies.ts`: allowlist câu xã giao hoàn chỉnh tiếng Việt/không dấu/tiếng Anh và mẫu trả lời tĩnh; không nhận diện chỉ bằng tiền tố. `RagService` xử lý sau auth/anchor, trước retrieval/Agent với status CONVERSATION; `MongoChatRepository.findLatestBySession` bỏ qua lượt xã giao khi tự tìm anchor tài liệu. `QuestionAnswerView` hiển thị nhãn Trò chuyện; contracts/OpenAPI/Data Model có enum tương ứng.
- `apps/api/tests/unit/socialReplies.test.ts`: chào/cảm ơn/tạm biệt/help/hỏi thăm/xác nhận/xin lỗi và chống nuốt câu hỏi tài liệu trộn lời chào, chỉ dẫn hoặc chữ Unicode khác. Các suite RagService, HistoryService, MongoChatRepository, integration Agent/RAG kiểm tra không gọi model/retrieval, auth/validation/session/rate limit, lịch sử và tham chiếu sau lời cảm ơn.

- `apps/api/src/domain/rag/ReadOnlyDocumentAgent.ts`: allowlist 4 tool chỉ đọc, strict validation, orchestration/budgets/deadline, kiểm tra lại account/ACL/READY/filter/quan hệ, evidence/citation thật và final JSON. `RagService.ts` giữ metadata/catalog nhanh, reference owner/session và circuit breaker, route nội dung/phức hợp sang Agent; lưu đầy đủ provenance.
- `apps/api/src/infrastructure/ollama/LlmProvider.ts`: native `callTools` qua `/api/chat`, validate message/tool envelope, không execute tool trong adapter; signal deadline cho cả completion và native tool request. `app.ts` khởi tạo Agent với cùng Ollama/search/relations/users và env limits.
- `SearchRepository.readDocumentChunks` / `MongoSearchRepository`: đọc chunk theo document_id, offset/limit và thứ tự ổn định; domain kiểm tra quyền trước/sau đọc. `MongoChatRepository` mã hóa nguồn metadata/quan hệ có chunk_id null và IDs quan hệ/đích; `HistoryService` lọc cả hai tài liệu nguồn quan hệ. `packages/contracts` và QuestionAnswerView nhận/hiển thị source_kind cấp tài liệu.
- Tests Agent: `apps/api/tests/helpers/documentAgentFixture.ts`, `tests/unit/readOnlyDocumentAgent.test.ts`, `tests/integration/documentAgent.test.ts`; tăng các suite env, Ollama LLM, chat repository và history để kiểm tra giới hạn, native protocol, provenance và ACL sau thu hồi.

- `apps/api/src/infrastructure/ollama/createOllamaProviders.ts`: điểm khởi tạo chung embedding, chat/Summary và OCR Ollama từ environment; `app.ts` dùng các adapter này cho toàn bộ AI tài liệu theo ADR-035. Không khởi tạo Gemini hoặc fallback cloud.
- `apps/api/tests/unit/ollamaRuntime.test.ts`: kiểm tra cả bốn capability chỉ gọi Ollama host được cấu hình, model/context/JSON/vision đúng và không fallback khi model lỗi; `env.test.ts` kiểm tra provider/model/URL/giới hạn mới. `ocrAndDocumentMedia.test.ts` kiểm tra MIME trước khi gửi ảnh.

- `apps/api/src/infrastructure/vieneu/VieNeuSpeechProvider.ts`: adapter Audio Version on-demand ONNX CPU, một tiến trình/Node, stdin/timeout/WAV cleanup. `scripts/vieneu/{runner.py,requirements.txt,README.md}`: runtime CLI, tải/check model không tạo audio và hướng dẫn local. Cấu hình `VIENEU_*` ở env.ts, catalogue tại app.ts; không thêm endpoint/schema.

- `apps/web/src/components/browserSpeechPlayback.ts`: tiện ích Web Speech theo đoạn ngắn, hủy callback phiên cũ; dùng bởi `SpeechControls.tsx`. Theo yêu cầu mới nhất 2026-11-06, không còn gắn vào tab Âm thanh qua `DocumentAudioPlayer.tsx`. `apps/api/tests/unit/browserSpeechPlayback.test.ts` kiểm tra tiện ích này; tab Âm thanh chỉ dùng Audio Version đã lưu.

- Dashboard Admin: `apps/web/src/app/admin/metrics/page.tsx` và mục đầu menu `WorkspaceLayout.tsx`; giữ URL cũ `/admin/metrics`. `MongoMetricsRepository` trong `apps/api/src/infrastructure/mongodb/historyRepository.ts` tổng hợp thống kê cơ bản và số người đọc/Top 10 tài liệu READY trong khoảng 7/30/365 ngày (query days, mặc định 30) từ `recently_opened_documents`; kiểm tra quyền Admin qua HistoryService/historyRoutes. `apps/api/tests/unit/metricsRepository.test.ts` kiểm tra khoảng thời gian, lọc trước xếp hạng, giới hạn và DTO không lộ dữ liệu người đọc.
- `apps/web/src/components/themePreference.ts`: parse/resolve/lưu theme và script khởi tạo trước paint; `ThemeControl.tsx`: nút icon mặt trời/mặt trăng bật/tắt Sáng/Tối, theo dõi system/storage event. Root layout nạp bootstrap và `color-theme.css`; control chỉ dùng tại WorkspaceLayout và trang chủ, không có trên login/public share.
- `apps/api/tests/unit/themePreference.test.ts`: 18 ca kiểm tra preference, storage lỗi/thiếu, replay và script prepaint trong VM; không phụ thuộc tài khoản hoặc dữ liệu tài liệu.

- `apps/web/src/components/WorkspaceLayout.tsx`: shell chung Admin/User, navigation theo vai trò, menu mobile, skip link, header và vòng đời phiên hiện có. AdminLayout/UserLayout là wrapper giữ props cũ.
- `apps/web/src/app/workspace.css`, `workspace-theme.css`: control được chuyển khỏi inline layout và hệ thống màu/bố cục mới; nạp sau styles.css. Quyết định thiết kế ở `docs/UI_UX_DESIGN.md`.

- Kiểm thử hỏi đáp mở rộng: `apps/api/tests/unit/questionRouting.test.ts` chứa ma trận ý định/tên/mã/filter tiếng Việt; `ragRepository.test.ts` kiểm tra lưu nguồn đầy đủ và đọc ngữ cảnh theo owner/session/expiry. `RagService` dùng tham chiếu một tài liệu rõ ràng, không gửi toàn bộ lịch sử vào LLM; `HistoryService` ẩn answer khi nguồn mất quyền. Báo cáo ở `docs/QA_AUDIT_2026-10-10.md`.
- Nhánh danh mục loại trong `metadataQuestions.ts`/`RagService` phân biệt số loại với số tài liệu: câu hỏi tổng số/liệt kê loại đọc `masterData.listCategories` theo quyền giống API categories trước truy vấn documents.
- `apps/api/src/domain/rag/metadataQuestions.ts`: nhận diện câu hỏi metadata tiếng Việt, đọc tên loại/phòng ban/người đăng từ các repository theo tập tài liệu đã lọc quyền, lọc và tạo câu trả lời trực tiếp. `RagService` chạy nhánh này trước catalog cũ và retrieval nội dung; lịch sử chỉ lưu thông báo chung.
- `apps/web/src/components/AnimatedIcon.tsx`: mặc định dùng SVG nét đơn, kế thừa màu chữ, không tải ảnh Flaticon. Trang chủ `/` và icon thương hiệu trên trang chia sẻ công khai truyền `animated` để dùng PNG/GIF khi hover/focus, hỗ trợ reduced motion và fallback khi GIF lỗi. Asset/nguồn/giấy phép ở `apps/web/public/icons/flaticon/`; dòng ghi nguồn trong root layout đã được bỏ theo yêu cầu người dùng.

Tài liệu `docs/AI_ROLE.md` ánh xạ các capability AI theo hành trình người dùng, trạng thái triển khai, ranh giới dữ liệu và fallback. Đây là chính sách xuyên feature; không phải module runtime hay API mới.

Cấu trúc thực tế hiện tại:

```text
package.json                       # Quality gate và script dev toàn monorepo
tsconfig.base.json                 # TypeScript strict dùng chung
scripts/dev.mjs                    # Chạy Web và API đồng thời
apps/
  api/
    src/
      app.ts                       # Express app, middleware và health route
      server.ts                    # HTTP production/dev entry point
      config/env.ts                # Nguồn đọc và validate environment duy nhất
      common/
        errors/AppError.ts         # AppError và chuẩn hóa lỗi
        text/normalizeReadableText.ts # Sửa ranh giới câu/list bị parser làm dính, bảo toàn structured numbers
        middleware/
          requestLogger.ts         # Request ID và structured access log
          errorHandler.ts          # ErrorResponse và safe error log
        errors/httpErrors.ts       # Lỗi 401/403/409/429 chuẩn
      domain/auth/
        types.ts                   # User, repository contract và DTO mapper
        AuthService.ts             # Login, JWT, vòng đời và luật Admin cuối cùng
      domain/access/
        DocumentAccessService.ts   # Nguồn sự thật quyền tài liệu CONSUME/MANAGE
      domain/masterData/
        types.ts                   # Record, repository contract và DTO mapper
        MasterDataService.ts       # Luật phòng ban, danh mục và hierarchy
      domain/documents/
        types.ts                   # Document record, repository contract và DTO mapper
        DocumentService.ts         # Upload, quyền đọc, metadata, delete, retry, download
        DocumentSpeechService.ts   # ACL, source validation và cache giới hạn cho TTS tài liệu
      domain/processing/
        TextExtractor.ts           # Parser PDF/DOCX và chuẩn hóa tối thiểu, có cấu trúc bbox
        DocumentMedia.ts           # Ảnh DOCX/PDF, opaque media ref và render trang scan
        SourceFormatting.ts        # Đọc OOXML paragraph spacing/indent và inline runs của DOCX
        PdfLayout.ts               # Physical line, region/cột, alignment và reading order PDF
        StructureNormalizer.ts     # Ghép physical PDF lines thành paragraph/list logical, giữ source IDs
        TableNormalizer.ts         # Canonical table, repair cột, merged row, continuation và row provenance
        SemanticConverter.ts       # Chuyển đổi element cấu trúc thành text semantic cho nhúng
        Chunker.ts                 # Chunk overlap, provenance, bảo toàn table structure
        ProcessingService.ts       # Pipeline, lưu cấu trúc, trích xuất References
        DocumentSummaryGenerator.ts # Prompt an toàn, giới hạn input/output và kết quả summary dẫn xuất
        ProcessingMetrics.ts       # Metrics tiến trình/embedding trong process
        types.ts                   # Contract extraction/chunk/repository
      domain/relations/
        types.ts
        RelationService.ts
        ReferenceExtractor.ts      # Primitive nhận diện tham chiếu; không tự tạo relation chính thức
      domain/search/               # SearchService, queryTerms, RRF và types F06
        types.ts                   # Search input/result và repository contract
        queryTerms.ts              # Nhận diện mã chữ-số và đếm literal occurrence
        SearchService.ts           # Keyword/semantic/hybrid, RRF, nhiều match và excerpt
      domain/rag/
        types.ts                   # Contract query/citation/chat repository F07
        RagService.ts              # Hybrid retrieval, ACL recheck, prompt/citation validation và circuit breaker
      domain/history/
        types.ts                   # Contract lịch sử, feedback và metrics F08
        HistoryService.ts          # Owner/Admin, lọc lại citation, audit và feedback F08
      domain/publicShares/
        types.ts                   # Contract repository liên kết public F03.2
        PublicDocumentShareService.ts # Phát hành/thu hồi/read-only, token hash và audit F03.2
      interfaces/http/
        authMiddleware.ts          # Xác thực token và tải User hiện hành
        authRoutes.ts              # Endpoint auth/users và login rate limit
        masterDataRoutes.ts        # API phòng ban/danh mục F02
        documentRoutes.ts          # API vòng đời tài liệu F03 và multipart parser
        speechRoutes.ts            # POST speech có JWT, validation và rate limit
        searchRoutes.ts            # GET /search, xác thực và rate limit F06
        ragRoutes.ts               # POST /rag/query, xác thực, validation và rate limit F07
        historyRoutes.ts           # GET /chats, POST /feedback và GET /admin/metrics F08
        publicDocumentRoutes.ts    # Admin quản lý share và guest đọc document public F03.2
        validation.ts              # Zod schema strict cho body/query/path
      infrastructure/
        mongodb/
          connection.ts            # MongoClient lifecycle
          authRepositories.ts      # users/departments/audit_logs và index
          masterDataRepository.ts  # CRUD departments/categories và kiểm tra usage
          documentAccessFilters.ts # Adapter ACL filter dùng BSON ObjectId
          documentRepository.ts    # Mongo documents/index và recently-opened đã lọc ACL
          processingRepository.ts  # Lease, raw extraction, chunk/index và stale recovery
          searchRepository.ts      # ACL-first IDs, text/literal search và Atlas Vector Search
          ragRepository.ts         # Lưu lượt hỏi đáp và index timeline collection chats
          historyRepository.ts     # Feedback upsert/TTL và metrics aggregation F08
          publicDocumentShareRepository.ts # Token hash, active-share unique index F03.2
        storage/
          StorageProvider.ts       # Contract private file storage
          StorageService.ts        # Boundary duy nhất cho domain document/processing
          LocalStorageProvider.ts  # Local private storage adapter
          GoogleDriveStorageProvider.ts # Google Drive adapter dùng OAuth refresh token
        nks/NksAdminAuthProvider.ts # Adapter xác thực credential Admin qua API account.nks.vn
        elevenlabs/                # SpeechProvider và REST adapter ElevenLabs có timestamp
        ollama/EmbeddingProvider.ts
        ollama/OcrProvider.ts       # OCR ảnh qua Ollama vision, timeout/retry hữu hạn
        ollama/LlmProvider.ts      # Ollama chat adapter timeout/retry/JSON cho AI Summary/RAG
        gemini/GeminiLlmProvider.ts # Gemini REST adapter tùy chọn cho AI Summary/RAG
        gemini/GeminiEmbeddingProvider.ts # Gemini REST batch embedding, tách task document/query
        gemini/GeminiOcrProvider.ts # Gemini Vision OCR ảnh tùy chọn
        tesseract/TesseractOcrProvider.ts # OCR CLI CPU local, giới hạn tiến trình/thread/output và dọn tệp tạm
        queue/ProcessingQueue.ts
        queue/InMemoryProcessingQueue.ts # Queue dedupe và worker handler trong process
      scripts/
        demoUsersConfig.ts        # Validate password seed từ environment
        seedDemoUsers.ts          # Nạp idempotent admin và nhân viên TCHC
        syncNksAdmins.ts          # Đồng bộ idempotent allowlist NKS thành ACTIVE/ADMIN
        inspectProcessingPipeline.ts # Dev CLI xem raw -> physical -> logical -> semantic -> chunk
    tests/
      unit/relationService.test.ts # Logic vòng lặp quan hệ F05
      integration/relations.test.ts # API/Quyền quan hệ F05
      unit/env.test.ts
      unit/authService.test.ts
      unit/demoUsersConfig.test.ts
      integration/health.test.ts
      integration/auth.test.ts
      integration/masterData.test.ts
      integration/documentAccessFilters.test.ts
      unit/documentAccessService.test.ts
      unit/masterDataService.test.ts
      unit/documentService.test.ts   # Nghiệp vụ lifecycle, ACL và cleanup F03
      unit/localStorageProvider.test.ts # Storage provider contract và traversal
      unit/googleDriveStorageProvider.test.ts # Drive file ID, upload/read/delete và StorageService delegation
      unit/documentPresentation.test.ts # Quy tắc ép trái PDF/DOC/DOCX, giữ alignment XLS/XLSX
      unit/documentMasterDataPresentation.test.ts # Nhãn danh mục/phòng ban và fallback khi thiếu dữ liệu tham chiếu
      unit/processingPrimitives.test.ts # PDF/DOCX, chuẩn hóa, chunk/provenance
      unit/structureNormalizer.test.ts # Wrapped paragraph/list, boundary, heading, page và provenance xuyên tầng
      unit/pdfLayout.test.ts       # Hai cột/cùng baseline, region boundary, reading order và alignment
      unit/tableNormalizer.test.ts # Repair/header/merged/continuation/Unicode/row chunk
      unit/processingService.test.ts # Pipeline, validation, idempotency và recovery
      unit/documentSummaryGenerator.test.ts # Summary bounded, disabled/failure và prompt injection
      unit/ollamaLlmProvider.test.ts # Chat request, timeout/retry và response sai
      unit/geminiLlmProvider.test.ts # Header API key, request/response, timeout và retry Gemini
      unit/geminiEmbeddingProvider.test.ts # Batch embedding Gemini, task/dimensions/retry
      unit/geminiOcrProvider.test.ts # OCR Gemini, giới hạn ảnh và output
      unit/processingSummaryIntegration.test.ts # Canonical content -> summary -> READY commit
      unit/ollamaEmbeddingProvider.test.ts # Timeout/retry/batch Ollama
      unit/processingQueue.test.ts # Dedupe và queue depth
      integration/documentManagement.test.ts # API multipart/lifecycle/quyền F03
      integration/structuredDocumentEditing.test.ts # Validation/quyền/revision khi sửa văn bản web
      integration/tablePipeline.test.ts # Extracted table -> document_contents -> semantic -> chunk
      unit/searchService.test.ts    # RRF, ranking, grouping, excerpt và embedding validation
      integration/search.test.ts    # API contract, ACL-before-retrieval, filter/lỗi/rate limit
      unit/ragService.test.ts        # Grounding, NO_CONTEXT, injection, ACL recheck và citation F07
      integration/rag.test.ts        # API/auth/ACL/validation/provider failure/rate limit F07
      unit/historyService.test.ts    # Owner/Admin, citation ACL, audit, feedback và metrics F08
      integration/historyFeedback.test.ts # API history/feedback/metrics và concurrency F08
      integration/publicDocumentShare.test.ts # Stable short link, revoke/expire, download grant và relation chống leak
      helpers/inMemoryAuth.ts       # Adapter cô lập cho test F01
      helpers/inMemoryMasterData.ts # Adapter cô lập cho test F02
    tsconfig.build.json             # Chỉ emit source vào dist
  web/
    src/app/layout.tsx              # Next.js root layout
    src/app/page.tsx                # Landing page public trước đăng nhập
    src/app/login/page.tsx          # Form đăng nhập F01
    src/app/loginError.ts           # Ánh xạ status login an toàn: chỉ 401 là sai credential
    src/app/loginRequest.ts         # Request login phía browser có AbortController/timeout hữu hạn
    src/app/api/auth/login/route.ts # Proxy login cùng origin từ Vercel/Next.js tới Express API
    src/app/api/auth/login/loginProxy.ts # Validate body và chuẩn hóa URL backend HTTPS cho proxy
    src/app/profile/page.tsx        # Xem/cập nhật hồ sơ, avatar, mật khẩu và CCCD qua phiên NKS backend
    src/app/admin/users/page.tsx    # Danh sách user: search/filter/sort/pagination và trạng thái sync nguồn
    src/app/admin/users/[userId]/page.tsx # Chi tiết identity/account source và tài liệu mở gần đây cho Admin
    src/app/admin/master-data-page.tsx # UI master data dùng chung, ẩn write action theo role
    src/app/admin/departments/page.tsx # Quản trị phòng ban
    src/app/admin/categories/page.tsx  # Quản trị danh mục
    src/app/admin/documents/page.tsx   # UI Admin upload/trạng thái/tìm kiếm-lọc tài liệu F03
    src/app/admin/documents/[documentId]/page.tsx # Chi tiết/quan hệ và Hỏi đáp theo tài liệu (F05/F07 Admin)
    src/app/admin/search/page.tsx      # Redirect route Search cũ về kho tài liệu Admin
    src/app/documents/page.tsx         # UI User tìm kiếm/lọc/list/download tài liệu trong quyền
    src/app/documents/[documentId]/page.tsx # Chi tiết/quan hệ và Hỏi đáp theo tài liệu (F05/F07 User)
    src/app/search/page.tsx            # Redirect route Search cũ về kho tài liệu User
    src/app/ask/page.tsx               # Workspace Hỏi đáp và lịch sử cá nhân của User
    src/app/admin/ask/page.tsx         # Workspace Hỏi đáp và lịch sử cá nhân của Admin
    src/app/history/page.tsx           # Redirect route lịch sử cũ sang /ask
    src/app/admin/history/page.tsx     # Redirect route lịch sử Admin cũ sang /admin/ask
    src/components/QuestionAnswerView.tsx # Hỏi đáp độc lập/nhúng theo tài liệu, lịch sử, citation và feedback dùng chung User/Admin
    src/components/questionAnswerRequest.ts # Dựng request RAG và giữ document filter xuyên các lượt hỏi nhúng
    src/components/SpeechControls.tsx # Điều khiển TTS ngắn cho câu trả lời F07
    src/components/DocumentAudioPlayer.tsx # Player kiểu talk và transcript có cấu trúc trong tab Âm thanh riêng
    src/components/speechVoice.ts # Chia văn bản dài thành speech chunk và helper TTS cũ cho chat
    src/app/admin/metrics/page.tsx     # Số liệu quản trị tối thiểu F08
    src/app/public/documents/[shareToken]/page.tsx # Route public read-only cũ, giữ tương thích liên kết
    src/app/s/[shareToken]/page.tsx # URL public ưu tiên dạng ngắn, không cần đăng nhập
    src/components/PublicDocumentView.tsx # View public dùng chung, tách khỏi layout quản trị
    src/components/PublicStructuredDocumentView.tsx # Structured content public dùng presentation helpers và inline relation tooltip
    src/components/publicDocumentLinks.ts # Dựng link và hover card metadata public với HTML escaping
    src/components/PublicDocumentAudioPlayer.tsx # Tab Audio public phát StoredDocumentAudioPlayer theo grant/READY
    src/components/PublicOriginalDocumentViewer.tsx # Tab PDF gốc public, chỉ tải khi share cấp allow_download
    src/app/admin/shares/page.tsx # Danh sách toàn hệ thống, creator, copy và revoke cho Admin
    src/app/shares/page.tsx # Danh sách liên kết của User hiện tại
    src/components/ShareManagementView.tsx # UI danh sách chia sẻ theo role
    src/components/shareManagement.ts # Quy tắc thao tác theo trạng thái share
    src/components/DocumentShareDialog.tsx # Modal internal/public share, expiry, download, copy và revoke
    src/components/authNavigation.ts # returnTo nội bộ an toàn và đích sau đăng nhập
    src/components/DocumentFiltersPanel.tsx # Bộ lọc dùng chung, form desktop và hộp thoại trên điện thoại
    src/components/DocumentSearchEmpty.tsx # Trạng thái kho trống hoặc tìm kiếm rỗng và thao tác sửa từ khóa, bỏ lọc
    src/components/lucian-document-filters.css # Mẫu Lucian #305 và #092 theo theme workspace
    src/components/DocumentViewToggle.tsx # Chuyển Grid/List dùng chung cho kho User/Admin
    src/components/documentView.ts # Lưu lựa chọn view và format metadata list
    src/components/RecentlyOpenedDocuments.tsx # View cá nhân chỉ hiện khi chọn lọc Gần đây/Đã đánh dấu
    src/components/DocumentBookmarkButton.tsx # Nút bookmark dùng chung trên card, list, chi tiết và tài liệu cá nhân
    src/components/documentBookmarks.ts # Tải, cập nhật và đồng bộ trạng thái bookmark giữa các khu vực UI
    src/components/documentEvents.ts # Sự kiện client báo thay đổi tài liệu để làm mới recent/bookmark
    src/components/DocumentAiSummary.tsx # Summary READY/PENDING/FAILED trong trang chi tiết
    src/components/ProfileImageEditor.tsx # Crop/pan/zoom/rotate/flip avatar trước khi gửi NKS
    src/components/ProfileImageUpload.tsx # Chọn và xem trước ảnh CCCD gốc, không crop
    src/components/passwordGenerator.ts # Sinh mật khẩu Web Crypto và chuẩn hóa khoảng trắng
    src/components/profileImageGeometry.ts # Hình học editor ảnh dùng chung và kiểm thử độc lập
    src/components/documentListFilters.ts # Kiểu, giá trị rỗng và serializer query list tài liệu
    src/components/documentMasterDataPresentation.ts # Ánh xạ category_id/department_id sang tên danh mục/phòng ban trên danh sách
    src/components/DocumentContentSearch.tsx # Tìm keyword tương đối/tuyệt đối và điều hướng match trong tài liệu đang mở
    src/components/documentSearchQuery.ts # Chuẩn hóa query tương đối/tuyệt đối, tách khỏi UI để unit test
    src/components/AccountIdentity.tsx # Tên/avatar tài khoản lấy từ profile đăng nhập; mở trang hồ sơ
    src/components/HighlightedText.tsx # Tô nổi bật literal query an toàn trong excerpt F06
    src/components/SearchDocumentNavigation.tsx # Context Search tạm, highlight và cuộn tới provenance trong viewer
    src/components/StructuredDocumentEditor.tsx # Trình soạn thảo nhiều trang và định dạng block cho Admin
    src/components/StructuredDocumentPresentation.tsx # Renderer block/table/image dùng chung cho semantic reader AI/Search của User/Admin
    src/components/extractedContentPresentation.ts # Chính sách reader AI/Search thuần semantic, bỏ source geometry không ổn định và heuristic theo mẫu
    src/components/OriginalDocumentViewer.tsx # Tải PDF preview đã kiểm tra quyền cho PDF.js
    src/components/PdfJsViewer.tsx # Viewer PDF.js có phân trang, text layer và zoom responsive
    src/components/documentPresentation.ts # Chọn chính sách bám trái theo file type, dùng chung và test độc lập
    src/app/styles.css              # Giao diện login/admin responsive
packages/
  contracts/
    src/index.ts                    # Contracts dùng chung, gồm SearchResponse F06
```

Các thư mục module nghiệp vụ, MongoDB adapter và UI feature sẽ chỉ được thêm trong feature tương ứng.

## Quy tắc cập nhật

- Sau mỗi feature, ghi entry point, service chính và test tương ứng.
- Không liệt kê module dự kiến như thể đã tồn tại.
- `CURRENT_STATE.md` phải chỉ ra các đường dẫn liên quan đến feature đang làm.-
# Pipeline structure-first

- `apps/api/src/domain/processing/StructureDetection.ts`: nhận diện heading/list dùng chung cho các parser.
- `apps/api/src/domain/processing/TextExtractor.ts`: adapter PDF, DOCX, DOC, XLSX và provenance cấu trúc.
- `apps/api/src/domain/processing/SemanticConverter.ts`: hierarchy và biểu diễn semantic cho paragraph/list/table/sheet.
- `apps/web/src/components/StructuredDocumentSheetView.tsx` và `structuredDocumentSheets.ts`: tab sheet dùng chung cho viewer văn bản có liên kết, chọn đúng sheet theo thao tác người dùng hoặc provenance của kết quả tìm kiếm.
- `apps/web/src/components/structuredTablePresentation.ts`: dựng hàng/cell canonical cho viewer, phục hồi merge coverage và loại trailing empty columns của spreadsheet cũ.
- `apps/api/src/domain/processing/Chunker.ts`: chunk theo section/paragraph/table-row và lưu provenance dẫn xuất.
- `apps/api/src/domain/documents/DocumentPreviewService.ts`: kiểm tra READY/ACL, trả PDF gốc hoặc gọi LibreOffice headless tạo PDF rendition Office trong vùng tạm cô lập.
# Module nguồn đọc Audio (2026-10-06)

- F07/F08: `apps/api/src/domain/rag/answerSources.ts` tái dựng nguồn câu trả lời để kiểm tra quyền khi hỏi tiếp/đọc lịch sử; `apps/api/tests/unit/answerSources.test.ts` kiểm tra provenance mới, legacy và nguồn không tái dựng đủ.

- `apps/api/src/domain/documents/TtsNormalizer.ts`: lấy nội dung hiển thị từ structured document, chuẩn hóa NFC/khoảng trắng và ưu tiên hàng bảng normalized; dùng bởi DocumentSpeechService. Không đọc chunk/metadata kỹ thuật.
- `apps/api/src/domain/documentAudio/`: entity/repository boundary và DocumentAudioService (generation, lease, private sections, retry/delete, DTO).
- `apps/api/src/infrastructure/mongodb/documentAudioRepository.ts`: unique document key, CAS và generation fencing.
- `apps/api/src/interfaces/http/documentAudioRoutes.ts`: JWT/ACL API cho status/generate/delete/playback; public playback nằm trong publicDocumentRoutes.
- `apps/web/src/components/StoredDocumentAudioPlayer.tsx`, `audioPlayback.ts`: player playlist dùng chung nội bộ/public, transcript và seek xuyên sections.
- `apps/web/src/components/DocumentAudioPlayer.tsx`: quản lý Audio Version/poll trạng thái cho ADMIN; USER chỉ nghe StoredDocumentAudioPlayer.
- `apps/api/src/infrastructure/piper/PiperSpeechProvider.ts`: local Piper process, WAV PCM duration, timeout/limits và cleanup; test `piperSpeechProvider.test.ts`.
- `docs/features/F03-document-audio.md`: hợp đồng nghiệp vụ và giới hạn vận hành F03.3.

- apps/api/src/infrastructure/speech/AudioSpeechProvider.ts: catalogue nhiều engine, namespace voice, route generation đúng provider; unit audioSpeechProvider.test.ts.

- Audio history dùng DocumentAudioService.readyVersions/removeVersion, snapshots retained_versions trong domain/documentAudio/types và Mongo repository; không thêm collection/module. DocumentAudioPlayer chọn lịch sử, StoredDocumentAudioPlayer dùng typography đồng bộ tab. Contract GET Audio bổ sung versions, router thêm DELETE /audio/:audioId.
- `apps/web/src/components/AnswerContent.tsx` và `answerPresentation.ts`: trình bày phản hồi Hỏi đáp mới/lịch sử theo đoạn, heading, list, quote, code và bảng Markdown. Bảng có header/căn cột/vùng cuộn bàn phím; React escape nội dung, không render raw HTML hoặc tự tạo link. Test parser: `apps/api/tests/unit/answerPresentation.test.ts`.
- F04 background lifecycle: `apps/api/src/infrastructure/queue/ProcessingWorker.ts` sweep backlog Mongo/lease định kỳ, được `server.ts` khởi động/dừng; `InMemoryProcessingQueue.ts` chỉ điều phối số job cấu hình. `ProcessingService.ts` heartbeat/progress/dedup/batch checkpoints; `MongoProcessingRepository` giữ marker/cached chunk và kiểm tra owner/attempt/expiry.
- F04 presentation: `DocumentProcessingStatus.tsx` ở danh sách/chi tiết Admin; `documentReadingLayout.ts` giữ provenance, chọn số trang cần mở và giới hạn source style cho bản đọc. `StructuredDocumentSheetView.tsx` opt-in trang giấy theo trang nguồn cho Nội dung PDF/DOC/DOCX Admin/User, giữ tìm kiếm và sheet selection của XLS/XLSX. `StructuredDocumentPresentation.tsx` bảng có th/căn header/vùng cuộn bàn phím. Tests: processingService/Queue/Worker/Repository, documentReadingLayout, documentDto, env và integration documentManagement.
- OCR CPU/GPU: `apps/api/src/domain/processing/OcrPipeline.ts` giới hạn prefetch/backpressure/drain/error; `TextExtractor.ts` xếp OCR PDF chồng CPU/GPU và giữ slot trang nguồn; `DocumentMedia.createPdfOcrRenderer` dùng PDF.js lazy dùng chung + native async JPEG encoding. `OllamaOcrProvider.ts` semaphore inference và options OCR-only. Tests: `ocrPipeline.test.ts` mới, mở rộng pdfOcrFallback/ocrAndDocumentMedia/ollamaRuntime/env; setupEnv đặt runtime OCR trung lập độc lập `.env` local.
### OpenAI planner — 2026-11-30

- `apps/api/src/infrastructure/openai/OpenAiPlannerProvider.ts`: Responses API, key phía server, deadline, JSON và lỗi an toàn.
- `apps/api/src/infrastructure/openai/createPlannerProvider.ts`: lựa chọn planner riêng, không thay answer/embedding provider.
- `apps/api/src/scripts/benchmarkPlanner.ts`, `scripts/benchmark-planner.cjs`: so sánh planner bằng dữ liệu giả lập, báo cáo trong `tmp/planner-benchmark/`.
- `apps/api/tests/unit/openAiPlannerProvider.test.ts`, `tests/integration/openAiPlannerRouting.test.ts`: provider, lỗi API, wiring, shortcut và quyền; bổ sung kiểm tra env/privacy/telemetry ở suite hiện có.
### OpenAI generation — 2026-11-30

- `apps/api/src/infrastructure/openai/OpenAiLlmProvider.ts`: Responses text/JSON, Chat Completions function tools, deadline/budget và metrics.
- `apps/api/src/infrastructure/openai/createGenerationProvider.ts`: lựa chọn provider/model/budget cho RAG hoặc processing summary.
- `apps/api/tests/unit/openAiLlmProvider.test.ts`, `tests/integration/openAiAnswers.test.ts`: text/JSON/tool transcript, schema, citation, lỗi, JWT/quyền/READY và wiring provider.
- `app.ts`, `server.ts`, `config/env.ts`, `RagService.ts`, `RagTrace.ts`, `rag/types.ts`: wiring, startup/timing identity và lưu `llm_provider=openai`.
### Phiên bản tệp và tóm tắt trải tài liệu — 2026-12-02

- `apps/api/src/domain/documents/documentFileVersions.ts`: snapshot, chuyển trạng thái và DTO lịch sử tệp; `DocumentService.ts` điều phối validation/storage/CAS/queue/audit/download.
- `infrastructure/mongodb/documentRepository.ts`: replaceFileVersion atomic CAS và archive push trong documents; `interfaces/http/documentRoutes.ts`, `validation.ts`: ba endpoint Admin versions.
- `apps/web/src/components/DocumentFileVersions.tsx`: dialog form/progress/history/download; Admin detail toolbar tích hợp, styles.css dùng theme tokens.
- `apps/api/src/domain/rag/sourceVersions.ts`: nhận biết source epoch/turn stale; planner/history/RAG/agent áp dụng.
- `apps/api/src/domain/rag/summaryCandidates.ts`: lấy candidate đầu/giữa/cuối với tổng budget có giới hạn; SearchRepository projection nội bộ thêm chunk_count và epoch.
- `apps/api/tests/helpers/documentVersionFixture.ts`, `tests/integration/documentFileVersions.test.ts`, `tests/unit/documentFileVersions.test.ts`, `tests/unit/sourceVersions.test.ts`, `tests/unit/summaryCandidates.test.ts`: lifecycle, conflict, lỗi/quyền và provenance; mở rộng regression history/planner/OpenAI mid-flight replacement.
### Nội dung liên tục — 2026-12-02

- `apps/web/src/app/documents/[documentId]/page.tsx`, `admin/documents/[documentId]/page.tsx`: TEXT dùng trực tiếp renderer structured và highlight/link, không mount SourceDocumentReader.
- `StructuredDocumentSheetView.tsx`: non-spreadsheet reflow thành một luồng tất cả trang; sheet selection/public non-reflow giữ nguyên.
- `documentReadingLayout.ts`: giữ buildReadingElements/provenance và typography; bỏ readingPageCount cũ không còn dùng. `styles.css`: document-continuous-view/content thay vùng giấy phân trang trong tab Nội dung.
- `apps/api/tests/unit/documentReadingLayout.test.ts`: regression20trang, aliases trang cuối, thứ tự và bất biến canonical; Browser QA kiểm tra luồng User/Admin, highlight đoạn/bảng, điều hướng, clear, sheet và Bản gốc qua dữ liệu giả lập.

## Biểu mẫu tải tệp
- apps/web/src/components/UploadFileField.tsx hiển thị tên tệp, định dạng và dung lượng từ GET /upload-limits cho cả hai vai trò.

### Các điểm vào UI/UX 14

- `apps/web/src/components/ProfileDocuments.tsx` dùng `GET /documents?personal_view=…` cho danh sách cá nhân.
- `apps/api/src/domain/documents/fileAuthor.ts`, `GET /documents/{documentId}/file-metadata` và `DocumentFileMetadata.tsx` phục vụ tab Thông tin của phiên bản hiện tại.
- `GET /document-submissions/{documentId}/preview` sử dụng `DocumentPreviewService.renderSubmission` cho Admin.
- `deploy/linode/request-size.mjs` tính kích thước request Nginx từ cấu hình API để quản trị áp dụng template.
