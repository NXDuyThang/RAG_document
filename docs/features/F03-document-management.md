# F03 — Quản lý vòng đời tài liệu

## Trường bắt buộc khi tải và gửi tài liệu

Admin tải trực tiếp và tài khoản gửi mới hoặc gửi lại để duyệt phải cung cấp tên, mã tài liệu, danh mục và phòng ban phụ trách. API từ chối tên hoặc mã rỗng sau khi bỏ khoảng trắng đầu cuối. Mô tả và các trường tùy chọn vẫn theo luồng hiện có.

Hộp thoại gửi mới của User chọn phòng ban đang hoạt động theo `/auth/me`. Với Admin, mặc định chọn phòng Tài chính trong danh sách phòng ban đang hoạt động. Người dùng có thể đổi phòng ban trước khi gửi. Nếu phòng mặc định không khả dụng, ô này để trống để chọn. Khi sửa hoặc gửi lại bản cũ, lấy phòng ban từ bản gửi nếu còn hoạt động.

## Bản đọc của bộ Lam Hải

Tab Nội dung của User và Admin dùng kiểu trình bày riêng cho mã `LH-01` đến `LH-26`. Bản đọc bỏ khối giới thiệu do giao diện tạo ở đầu và giữ các nút chọn sheet. Tiêu đề được in đậm, tiêu đề mục gạch chân nhẹ, đoạn có nhãn ghi chú hoặc lưu ý được in nghiêng, và bảng có tiêu đề rõ cùng vùng cuộn ngang trên màn hình hẹp. Văn bản trích xuất, trang nguồn, mã đối chiếu khi tìm kiếm và bản gốc giữ nguyên.

## Phông chữ trong tab Nội dung — 2026-12-14

Admin và User mở PDF, DOC hoặc DOCX vẫn thấy trang gốc trước. Khi có văn bản đã trích xuất và bản trình bày khả dụng, hai nút Bản gốc và Bản đọc chuyển qua lại giữa hai cách xem. Bản đọc sử dụng phông không chân ưu tiên Segoe UI, cỡ chữ thân bài 16–18 px theo màn hình với thiết lập trình duyệt mặc định, giãn dòng 1,75 và tối đa 72ch. Tệp văn bản và nội dung dự phòng dùng cùng kiểu chữ. Không sửa tệp gốc, trình soạn thảo, bảng tính hay dữ liệu tìm kiếm.

## Thùng rác, theo dõi và đối chiếu phiên bản — 2026-12-14

- Nút xóa trong danh sách Admin dùng POST /documents/{documentId}/trash cho READY hoặc FAILED. Loại khỏi luồng đọc bằng deleted_at, giữ tệp, phiên bản, chunk, âm thanh và quan hệ. Không tự dọn theo thời gian. Admin xem danh sách phân trang tại GET /admin/trash và dùng POST /documents/{documentId}/restore. Giữ quyền nội bộ cũ. Thu hồi chia sẻ công khai khi chuyển vào thùng rác và kiểm tra thu hồi lần nữa trước khi khôi phục. Khi trùng mã hoặc checksum trả 409, tài liệu vẫn nằm trong thùng rác. DELETE cũ vẫn chạy cleanup, không dùng endpoint đó cho thao tác có thể hoàn tác.
- Hành động **Xóa vĩnh viễn** trong thùng rác gọi `DELETE /admin/trash/{documentId}` với `deleted_at` đã được Admin xác nhận. Chỉ tài liệu `READY` hoặc `FAILED` đủ điều kiện. API trả xung đột khi âm thanh đang xử lý hoặc khi một lượt xóa khác đang giữ quyền dọn dẹp. API giữ thông tin để thử lại khi dọn dẹp lỗi. Khôi phục bị chặn từ khi bắt đầu xóa.
- Ở chi tiết READY của cả hai vai trò, GET/PUT /documents/{documentId}/follow đọc và đặt trạng thái theo từng tài khoản. Chuông hiện bản cập nhật gần nhất có updated_at sau mốc theo dõi, giữ cách polling và đánh dấu đã đọc hiện có. Không gửi email hay push. Khi bỏ theo dõi hoặc mất quyền, thông báo cập nhật không còn hiển thị.
- Admin chọn hai revision khác nhau ở Phiên bản tài liệu. GET /documents/{documentId}/versions/compare kiểm tra quyền và checksum qua luồng tải phiên bản. So sánh văn bản gốc theo dòng đã chuẩn hóa NFC, bỏ khoảng trắng đầu cuối và dòng trống. Dòng chuyển vị trí có thể tính là thêm và bỏ. Hiển thị tới 100 dòng mỗi bên, tối đa 1.000 ký tự mỗi dòng. Không so sánh bố cục, ảnh, OCR hay bản chỉnh sửa trên web. Nếu không lấy được văn bản của một bên, chỉ báo kết quả so sánh checksum.

## Hiệu lực tài liệu — 2026-12-14

Admin có thể nhập ngày khi tải tài liệu trực tiếp hoặc sửa trong trang chi tiết. POST multipart nhận valid_from và valid_until tùy chọn. PATCH nhận validity gồm cả from và until, một trường có thể null. Gửi validity bằng null để xóa. Bỏ qua trường này khi sửa metadata khác để giữ nguyên thời hạn. Hai mốc có thể bằng nhau. Từ chối ngày không tồn tại và ngày kết thúc trước ngày bắt đầu.

Danh sách và chi tiết nội bộ hiển thị hiệu lực theo ngày Việt Nam, tính cả ngày hết hạn. Không có mốc nào thì chi tiết ghi “Chưa đặt thời hạn”. Trước ngày bắt đầu là “Chưa có hiệu lực”, sau ngày kết thúc là “Đã hết hiệu lực”, trong khoảng là “Đang có hiệu lực”. Thời hạn áp dụng cho toàn tài liệu và giữ nguyên khi đổi phiên bản. Không thay đổi ACL, READY, tìm kiếm, RAG, liên kết thay thế hoặc thời hạn chia sẻ. Không cần migration.

## Ổn định phần đọc tài liệu của User — 2026-12-14

Trang User phân biệt lỗi tải nội dung với tài liệu rỗng, có nút thử lại. Tài liệu chuyển READY khi đang chờ xử lý/tóm tắt tự tải text/structured; dữ liệu được gắn với nguồn hiện tại, hủy request/poll/download khi đổi tài liệu hoặc rời trang. Metadata/text trả401/403 và metadata404 không giữ nội dung cũ; không polling vô hạn sau lỗi quyền. Kho tài liệu bỏ kết quả cũ khi lọc/tìm/tải trang mới, có loading/error/retry và bỏ phản hồi đến muộn. Tải bản gốc luôn nhả trạng thái busy khi mạng lỗi, hủy khi rời trang. Shared reader/ảnh giới hạn chờ toàn fetch+body30giây (preview90giây để chứa timeout chuyển đổi60giây); có fallback/thử lại, lỗi worker/trang PDF cũng về nội dung đã lưu. Preview401/403 không trả fallback cached. Ảnh hỏng MIME/giải mã báo lỗi thay vì giữ ảnh cũ; ảnh Word không in OCR text legacy bên dưới, PDF scan vẫn có text. XLS/XLSX giữ sheet/table layout, không thay kiểu bản gốc hoặc tạo tab mới. PDF nhiều trang ở mobile/zoom nhỏ: đáy vùng cuộn nhận đúng trang cuối, không nhảy về trang1 khi không đủ khoảng để căn trang cuối lên đầu; khi các trang vừa khung, giữ trang được chọn. Tab nội dung/khung quan hệ dùng theme tokens, mobile ưu tiên nội dung trước khung liên quan. Không API/schema/quyền hoặc dữ liệu gốc mới.

### Phòng ban mặc định của bản gửi — 2026-12-05

Form gửi mới tự chọn phòng ban ACTIVE của USER từ GET /auth/me; không dùng cache role/phòng ban trên browser làm nguồn mặc định. Nếu request trả chậm, tự điền khi dữ liệu đến nhưng không ghi đè lựa chọn user đã thay. Mở lại form gửi mới lấy mặc định hiện tại; sửa bản gửi giữ phòng ban đã lưu. Thiếu/phòng ban ngừng hoạt động thì yêu cầu chọn thủ công, không chọn ngẫu nhiên phòng ban đầu tiên. Đây là mặc định UI, không phải giới hạn quyền chọn phòng ban; validation/master-data và duyệt Admin vẫn backend hiện có.

### Thông báo và mục bản gửi — ADR-052, 2026-12-05

Chuông trong WorkspaceLayout cho USER/ADMIN, số chưa đọc, danh sách trạng thái mới nhất, link đến bản gửi/tài liệu, đọc từng mục hoặc cả trang. Receipt lưu MongoDB; refresh khi mở, thao tác và mỗi30giây khi tab hiển thị. Mục sidebar Tài liệu đã gửi / Duyệt tài liệu riêng, nút Gửi tài liệu mở đúng form. Bản gửi đã duyệt được theo dõi trạng thái xử lý nếu owner còn trong ACL cuối; download/content vẫn chỉ khi READY. GET /notifications và POST /notifications/read theo hợp đồng OpenAPI, không có chọn owner ngoài JWT, không gửi email/web push.

### Cập nhật ADR-049 — 2026-12-03

Định dạng hỗ trợ: PDF/DOC/DOCX/XLS/XLSX/TXT/MD. TXT/MD bắt buộc UTF-8 hợp lệ, có nội dung, không có control binary hoặc header PDF giả đuôi; hỗ trợ upload đầu và thay phiên bản, giữ size limit/ACL/checksum/CAS/hàng đợi duyệt hiện có. PlainTextExtractor tạo canonical và chunk/embedding, giữ newline trong đoạn; Markdown không chạy HTML/URL. Nội dung PDF/Word đọc phân trang từ nguồn/rendition, quan hệ đã cấp quyền xuất hiện trong tab và trên chữ khớp; bản sửa tay/lỗi rendition giữ bản canonical. Bỏ tab Bản gốc, giữ download. XLS/XLSX không đổi renderer.

Ngày 2026-12-03 (ADR-048): form gửi/sửa/duyệt dùng dialog native responsive, focus/ESC/restore; list luôn hiển thị, có nhãn version/phân loại và hành động chính/phụ. Tạo mới luôn lưu v1 ở backend (direct Admin và submission), không phụ thuộc label client. Revision0 cũ chưa nhãn trình bày v1, không sửa nhãn đã đặt. Version mới vẫn Admin nhập tên riêng, không dùng lại nhãn initial v1. Native form bắt buộc reason khi chọn từ chối.

## Tài khoản gửi tài liệu, Admin duyệt — 2026-12-03

- USER/ADMIN ACTIVE vào Tải tài liệu / Tài liệu đã gửi (`/documents/submissions`) để nhập tên/mã/mô tả/danh mục/phòng ban/phạm vi đề xuất và chọn tệp. Giới hạn loại/dung lượng/magic/macro/encryption theo upload hiện có; rate limit cấu hình riêng, duplicate mã/checksum409. Restricted proposal chỉ owner, quyền cuối do Admin quyết định. Bản chờ PENDING_REVIEW không xử lý/OCR/AI hoặc lập chỉ mục.
- Owner/Admin xem danh sách phân trang/lọc trạng thái, tải tệp gốc riêng no-store. Owner sửa metadata/hủy khi còn chờ, Admin vào Duyệt tài liệu (`/admin/documents/submissions`, mặc định Chờ duyệt), kiểm tra tệp và chỉnh metadata/phạm vi rồi duyệt/từ chối kèm lý do. UI hạn chế cho người gửi/phòng ban/công khai nội bộ, ACL tùy chọn phức tạp vẫn chỉnh qua quản lý Admin/API hiện có.
- CAS xử lý snapshot cũ/gửi lại/race409, approved chuyển PENDING nguyên tử và queue sau commit; worker chỉ claim PENDING, READY theo ACL mới được consume. Queue lỗi giữ durable backlog. Owner sau duyệt chỉ thấy/tải khi READY và còn ACL; Admin theo dõi processing trong danh sách. Bản rejected/withdrawn giữ original, Admin có thể xóa qua kho hiện có; không tự khôi phục hoặc resubmit rejected trong bước này. Audit submit/edit/download/approve/reject/withdraw. Admin upload trực tiếp và file versions giữ quyền cũ.

## Bản Nội dung phân trang theo tệp gốc — 2026-11-26

- Thay bản Word HTML liền mạch mặc định bằng bản trình bày phân trang cho PDF/DOC/DOCX. PDF dùng đúng byte nguồn; DOC/DOCX dựng PDF bằng LibreOffice local, giữ ngắt trang, trang bìa, khung/ảnh/logo, header/footer và vùng chữ ký theo khả năng engine/font. Không chia trang bằng số dòng/ký tự hoặc chỉnh riêng tên tài liệu. XLS/XLSX/public reader giữ hiện tại; Bản gốc vẫn dùng trình xem một trang cũ.
- `SourceDocumentReader` gọi GET `/documents/{id}/preview?purpose=reading`; API validate query strict, kiểm tra ACL/READY và revision0 trước dựng, so revision sau I/O để không thay nội dung đã sửa bằng source cũ. Search/focus/chỉnh sửa/revision>0 tiếp tục dùng structured viewer. `/reading` HTML cũ còn tương thích nhưng không là trình bày mặc định.
- `PaginatedPdfViewer` xếp các trang giấy tách nhau theo thứ tự vật lý, có Trang trước/sau, nhập số trang, zoom và cập nhật trang đang cuộn. Text layer cho chọn/sao chép; annotation link không tự kích hoạt ở Nội dung. IntersectionObserver chỉ mount canvas gần vùng xem, unmount trang xa; input buffer được sao chép để bật/tắt bản trích xuất không bị detached. Mỗi tài liệu mới về trang1.
- `DocumentPreviewService` cache nhiều nhất một rendition theo id/checksum/type, gộp yêu cầu đồng thời, bỏ lỗi khỏi cache, kiểm tra lại tài khoản/token/quyền/READY/checksum sau render và trên cache hit. Office chạy tuần tự chung, profile riêng; Windows ưu tiên launcher `.com` cùng thư mục khi cấu hình `.exe` và có file đó. `--norestore/--nofirststartwizard`, timeout/giới hạn và cleanup hiện có. Không dependency/env/DB mới.
- Thiếu/hỏng source hoặc lỗi dựng PDF: thông báo bản trích xuất có thể khác bản gốc, không khẳng định phân trang chính xác. Định dạng Office có thể khác ngắt trang/font trên VPS thiếu font; đây là rendition, không cam kết pixel-perfect với Microsoft Word. Không thay tệp gốc, canonical, chunks, index, audio hoặc quan hệ.

## Bản đọc Word từ định dạng nguồn — 2026-11-26

- GET `/documents/{documentId}/reading` trả `{ data: { format: "source-word-html", html } }` cho READY DOC/DOCX, revision0/chưa chỉnh sửa. JWT/ACTIVE/token_version/ACL được kiểm tra trước và sau đọc/render; revision đọc lại sau I/O. Query lạ trả400. Thiếu/hỏng nguồn hoặc chuyển đổi lỗi trả503 an toàn, định dạng khác415, chưa READY/nội dung sửa tay409. Không ghi DB hoặc thay tệp gốc.
- DOCX dùng Mammoth/JSZip đã có để đọc cây Word; renderer riêng chỉ sinh tag/style có kiểm soát và escape text. Giữ đoạn, heading, emphasis, font allowlist/cỡ chữ, spacing/indent và style kế thừa, danh sách lồng nhau, bảng/cell gộp/tỉ lệ cột, ảnh raster nhúng và chú thích chân trang. Tab phía phải chỉ tạo vùng ký cho dòng ngắn; không kéo đoạn thân dài vào cột phải. Bản đọc liên tục, không cam kết khớp ngắt trang/shape/font không cài như Office. Hyperlink nguồn chỉ giữ chữ; không tự tạo liên kết chính thức.
- DOC dùng LibreOffice chuyển DOCX với profile/thư mục tạm riêng, windowsHide/timeout/giới hạn PREVIEW hiện có; luôn cleanup. Cache chỉ một HTML theo checksum, gộp retry đồng thời, vẫn kiểm tra quyền khi cache hit và bỏ cache lỗi. Không dependency/env mới, không gọi LLM/dịch vụ ngoài.
- Admin/User hiển thị `SourceDocumentReader` trong Nội dung, giữ vùng giấy/lề và font nguồn. Có loading và chuyển sang nội dung đã lưu; thiếu nguồn tự fallback. Tìm kiếm/focus hoặc chỉnh sửa/revision>0 dùng structured viewer hiện tại để giữ match/ID và nội dung sửa tay. PDF, XLS/XLSX, Bản gốc và public reader chưa đổi trong bước này.

## Dàn lại đoạn văn và vùng ký theo tài liệu thực — 2026-11-26

- `documentReadingFlow.ts` tạo projection per-page từ nguồn: đo vùng thân bằng bbox của dòng rộng hoặc các block thực; nối paragraph PDF liên tiếp chỉ khi cùng cỡ/kiểu chữ, sát nhau theo trục dọc, cùng lề và dòng trước chưa kết thúc đoạn. Không nối qua heading/table/image/trang/cột hay block lệch vào vùng phải; giữ toàn bộ ID/alias, source_line_ids/source_bboxes và runs. Các dòng mềm PDF được reflow bằng whitespace normal. Thân và nội dung list dài căn đều, dòng cuối trái; bullet giữ hanging indent.
- Vùng ngắn thực sự nằm trong nửa phải được giữ trong cột phải, không bị ép về lề trái; số trang nguồn có ưu tiên riêng, luôn ở giữa và không thêm số trang thứ hai. Hai block cùng baseline không chồng x/y được trình bày trái→phải trong hai cột. Khoảng trống lớn giữa block của biểu mẫu được giữ trong giới hạn đọc; không tự sinh dấu chấm hoặc nội dung đã mất khi trích xuất. Chú thích ngắn cạnh ảnh có source alignment center vẫn căn giữa.
- Table nguồn một hàng/hai cột, cả hai cell có nhiều dòng, được trình bày như hai vùng bố cục không kẻ bảng khi opt-in readingLayout ở Nội dung Admin/User. List trong cell trái vẫn trái, vùng ký/cơ quan giữa cột; bảng dữ liệu và XLS/XLSX/public không bật projection này. Không dò tên cơ quan/tên tài liệu riêng để quyết định bố cục.
- `SourceFormatting.ts` đọc leading tab và tab stop của DOCX để nhận vị trí vùng ký, chiếu vào alignment/indent hiện có; không sửa text. GET `/documents/{id}/text` phục hồi định dạng nguồn cho DOCX chưa sửa tay nếu còn original, match đoạn theo text chuẩn hóa và thứ tự trùng. Chỉ giữ cache một tài liệu, gắn id/checksum; kiểm tra actor/token_version/ACL trước và sau read. Không đổi raw text, ID, revision, hash/DB hoặc tệp gốc. Không có original/ZIP hỏng giữ cached structured; revision>0 giữ chỉnh sửa của Admin.

## Căn lề bản đọc nội dung — 2026-11-26

- Tab Nội dung PDF/DOC/DOCX của Admin/User chuẩn hóa đoạn văn mặc định căn đều, dòng cuối căn trái và thụt đầu dòng khi không có thiết lập cụ thể; paragraph center không làm thân văn bản căn giữa. Giữ left/justify/right chủ ý của Word và indentation hợp lệ; đoạn right (ngày/ký tên) không chịu text-align-last:start hoặc thụt đầu dòng mặc định. Heading giữ alignment nguồn, danh sách căn trái.
- Dòng PDF có line_id dùng chung lề trái, không áp tọa độ căn giữa/căn phải, indent hoặc khoảng cách dòng nguồn vào từng block trong bản đọc. Giữ bold/italic/underline và cỡ chữ hợp lệ; không gộp dòng/đổi text, thứ tự, ID hoặc provenance. Trang giấy tối đa rộng210mm, measure72ch, lề trái/phải/trên/dưới responsive, line-height đọc từ1.5 trở lên. Màn nhỏ thu lề, không ép chiều rộng giấy gây cuộn ngang.
- Không thay tệp gốc, PDF rendition/LibreOffice, canonical, index, API hoặc quyền. XLS/XLSX và public reader giữ cách trình bày hiện có. Áp dụng ngay với dữ liệu READY cũ sau cập nhật frontend, không reprocess/reindex. Đây là bản đọc đã dàn lại, không bảo đảm khôi phục chính xác bố cục tệp gốc.

Giao diện kho tài liệu Admin/User (2026-11-25): nhãn Trang và nút Trước/Sau nằm cuối vùng nội dung, căn cùng đáy với Đăng xuất ở sidebar desktop. Danh sách dài cuộn tự nhiên đến phân trang; không phủ lên kết quả. Mobile giữ nút tối thiểu 44px và tự xuống dòng khi thiếu chỗ. Không đổi tham số hoặc logic phân trang API.

Theo yêu cầu 2026-11-10 và F04/ADR-037, Admin thấy thanh tiến độ ước tính bên cạnh trạng thái ở danh sách/chi tiết. Upload byte progress riêng với processing progress; tác vụ sau tiếp nhận chạy nền không phụ thuộc JWT/trình duyệt. Retry FAILED giữ checkpoint canonical hợp lệ và reset recovery count; reextract/reindex mới bỏ checkpoint cũ. Tab Nội dung Admin/User tự dàn bản đọc dẫn xuất, không sửa tệp gốc/canonical.

Yêu cầu mới nhất ngày 2026-11-08: gỡ nút `Tạo lại chỉ mục` cùng handler, trạng thái và thông báo riêng khỏi trang chi tiết tài liệu Admin sau khi người dùng xác nhận đã lập lại chỉ mục toàn bộ tài liệu. Giữ API reindex dành cho Admin, cơ chế tự cập nhật trạng thái xử lý/tóm tắt chung và toàn bộ dữ liệu/chỉ mục hiện có.

## 1. Mục tiêu

Cho phép Admin tải lên, cập nhật metadata, theo dõi trạng thái, tải xuống, xóa mềm và yêu cầu xử lý lại tài liệu; User chỉ xem/tải tài liệu trong quyền.

## 2. Phụ thuộc

F01 và F02. Nghiệp vụ chỉ dùng `StorageService`; adapter `StorageProvider` được chọn bằng cấu hình, collection `documents` và API `/documents*` không đổi.

## 3. Phạm vi API

- `GET|POST /documents`
- `GET|PATCH|DELETE /documents/{documentId}`
- `GET /documents/{documentId}/download`
- `POST /documents/{documentId}/process/retry`
- `POST /documents/{documentId}/process/reindex` (Admin, từ `document_contents`)
- `GET /documents/{documentId}/text`
- `PATCH /documents/{documentId}/structured-document` (Admin)
- `GET /documents/{documentId}/preview` (PDF gốc hoặc PDF rendition của DOC/DOCX/XLS/XLSX)
- `POST /documents/{documentId}/open`
- `GET /documents/recent`
- `GET /documents/bookmarks`
- `PUT|DELETE /documents/{documentId}/bookmark`

Upload dùng `multipart/form-data`; metadata phải validate cùng tệp như một transaction nghiệp vụ bù trừ được.

## 4. Tiếp nhận tài liệu

Thứ tự xử lý:

1. Xác thực và yêu cầu role Admin.
2. Parse multipart theo giới hạn dung lượng.
3. Xác minh phần mở rộng, MIME do client khai báo và magic bytes. Demo 1 chỉ nhận PDF và DOCX.
4. Từ chối tệp rỗng, mã hóa/password-protected không hỗ trợ, macro hoặc cấu trúc lỗi.
5. Validate `title`, `document_code`, owner department, category, access level và allowlist.
6. Stream vào vùng tạm riêng; tính SHA-256, không nạp toàn bộ tệp lớn vào RAM.
7. Tạo bản ghi `PENDING`, chuyển tệp sang private storage và enqueue xử lý.
8. Nếu lưu DB thất bại, xóa tệp tạm/tệp mới; nếu enqueue thất bại, đặt `FAILED` với lỗi an toàn để Admin retry.

## 5. Trạng thái

```text
PENDING -> PROCESSING -> READY
                    \-> FAILED
FAILED -> PENDING (Admin retry, sau đó worker chuyển PROCESSING)
Mọi trạng thái chưa xóa -> đặt deleted_at (soft delete)
```

- Chỉ worker đổi `PROCESSING` thành `READY`/`FAILED`.
- Retry chỉ hợp lệ từ `FAILED` và phải idempotent: một tài liệu không có hai job active trong cùng `processing_attempts`.
- Demo 1 không có API thay tệp cho document đã tạo. Muốn thay nội dung phải tải thành document mới và có thể dùng quan hệ `REPLACES`.
- Thay metadata không ảnh hưởng nội dung, chỉ cập nhật `updated_at`; thay quyền có hiệu lực tức thì với search/download/relation.

## 6. Download và storage

- Tệp nằm ngoài thư mục static của Web/API.
- `storage_key` là giá trị sinh phía server, không dùng tên tệp người dùng làm path.
- Với `local`, `storage_key` là opaque UUID; với `google_drive`, trường này là Google Drive file ID. Không lưu local path, credential hoặc URL chia sẻ trong metadata.
- Upload, download, đọc tệp để process/media và cleanup đều phải đi qua `StorageService`; domain không được gọi trực tiếp SDK Drive hoặc filesystem provider.
- Download tải document, áp quyền F02, rồi stream qua backend với `Content-Disposition` an toàn.
- Không nhận path tùy ý từ request; chống traversal và header injection.
- Nếu storage thiếu tệp, trả lỗi phụ thuộc chuẩn và audit, không lộ path vật lý.
- Tab `Bản gốc` ở Admin/User mở cho cả PDF/DOC/DOCX/XLS/XLSX khi READY (yêu cầu 2026-11-24). PDF dùng byte gốc; Office dùng PDF rendition do LibreOffice dựng từ tệp nguồn rồi hiển thị bằng PDF.js. Không ghi ngược hoặc thay tệp gốc; tải bản gốc vẫn trả đúng định dạng tải lên. Bản xem Office có thể khác font/ngắt trang tùy font và thiết lập in, không phải trình chỉnh sửa Office trong trình duyệt.
- Endpoint preview bắt buộc access JWT, kiểm tra trạng thái `READY`, soft-delete và ACL trước khi đọc byte hoặc chạy chuyển đổi. Input/output tạm dùng tên do server sinh và luôn được dọn; đường dẫn executable, timeout và giới hạn PDF đầu ra lấy từ môi trường.

## 7. List/detail/delete

- List luôn ghép filter quyền trước phân trang và count; User chỉ thấy `READY`, Admin có thể lọc mọi trạng thái chưa xóa.
- Ô tìm mặc định chỉ khớp tương đối, không phân biệt hoa thường trên `title`; không tìm `document_code`, mô tả hay nội dung. Nút `Thêm` chỉ mở department, category, nhóm file type và status dành cho Admin; UI không hiển thị access level hoặc khoảng ngày. Dropdown file type hiển thị `Tất cả`, `PDF`, `DOCX`, `XLSX`; mỗi nhãn đại diện cho nhóm tương thích dữ liệu cũ. Các chiều filter được AND với nhau và ACL trước count/phân trang; nhiều định dạng tương đương trong `file_types` được OR nội bộ, ví dụ chọn `XLSX` gửi `XLS|XLSX`, chọn `DOCX` gửi `DOC|DOCX`. Catalog nhóm lấy từ package contract dùng chung, không lặp danh sách riêng tại UI. `file_type` đơn vẫn được nhận để tương thích client cũ nhưng không được gửi cùng `file_types`. User không thể dùng filter để mở rộng quyền hoặc lấy tài liệu chưa `READY`.
- Danh sách hỗ trợ sắp xếp phía server bằng `sort_by`/`sort_order`; UI có tên A→Z, Z→A và mặc định tài liệu mới tạo trước. Sắp xếp title dùng collation tiếng Việt và tie-break theo ID để phân trang ổn định; cấu trúc tham số cho phép bổ sung trường ngày cập nhật mà không đổi hợp đồng chiều sắp xếp.
- Bộ lọc UI giữ ô tìm và sort luôn hiển thị, phần metadata có thể đóng/mở mà không mất draft. Toolbar luôn có `Bộ lọc` và `Áp dụng`; `Xóa bộ lọc` chỉ xuất hiện khi draft hoặc bộ lọc đang áp dụng khác mặc định. Badge hiển thị số chiều đang áp dụng; reset đưa cả filter và sort về mặc định rồi thu gọn metadata. Toolbar được phép xuống hàng theo breakpoint có kiểm soát, không ép control vượt chiều rộng panel.
- Kho tài liệu User/Admin cho phép đổi giữa Grid và List như Google Drive và nhớ lựa chọn trong localStorage. List hiển thị tên/mã, loại tệp, kích thước, ngày cập nhật và các thao tác được phép; đổi chế độ chỉ thay cách trình bày, không thay query, ACL, filter, sort hoặc phân trang.
- Khi trang chi tiết tải thành công, UI gửi một sự kiện mở idempotent. Backend kiểm tra lại quyền rồi upsert theo cặp user/document; danh sách gần đây riêng cho từng người được sắp theo `opened_at`, join với document và áp lại ACL/trạng thái hiện tại trước khi trả. Lịch sử không giữ quyền vĩnh viễn và không lộ tài liệu đã xóa/mất quyền.
- Bookmark thuộc từng tài liệu người dùng được phép đọc, không chỉ thuộc khu vực `Tài liệu của bạn`: nút thêm/bỏ đánh dấu xuất hiện trên card, hàng danh sách và trang chi tiết của User/Admin. Trạng thái được đồng bộ giữa các khu vực trên cùng trang; backend kiểm tra lại ACL khi thêm và khi liệt kê, nên bookmark không giữ hoặc mở rộng quyền truy cập.
- View cá nhân `Gần đây`/`Đã đánh dấu` chỉ hiện khi được chọn trong bộ lọc ở trang danh sách User/Admin; không còn khu vực riêng mặc định dưới danh sách. View gọi lại recent/bookmark ngay sau các thay đổi tài liệu trong cùng UI (upload, retry, xóa), khi cửa sổ/tab được kích hoạt lại và theo chu kỳ có giới hạn lúc trang đang hiển thị. Kết quả mới thay thế state cũ; tài liệu đã xóa, mất quyền hoặc không còn hợp lệ không được giữ lại trên client. Hai view dùng giới hạn endpoint hiện hành, không kết hợp với filter metadata/search khác.
- Detail User chỉ áp dụng cho `READY`; Admin xem được metadata, trạng thái và thông tin lỗi đã làm sạch. Không trả `storage_key`.
- Trang chi tiết User/Admin cung cấp tab `Hỏi đáp` cho tài liệu `READY`; tab dùng F07 với filter đúng một document ID và không thay thế kiểm tra quyền của backend.
- Delete mềm đặt `deleted_at/deleted_by/cleanup_pending`, loại khỏi mọi API/search/RAG ngay, hủy job chờ nếu có rồi enqueue cleanup tệp/chunk/relation. Cleanup thất bại giữ cờ để retry; response 204 chỉ xác nhận logical delete.
- Quan hệ/chunk không được cascade xóa cứng ngoài quy tắc `DATA_MODEL.md`.

## 8. Kiểm thử bắt buộc

- Upload PDF/DOCX hợp lệ và chuyển sang `PENDING`.
- Sai role, MIME giả, extension không khớp, quá dung lượng, tệp rỗng, metadata thiếu và allowlist sai.
- Lỗi DB sau upload không để tệp mồ côi; lỗi enqueue đưa trạng thái có thể retry.
- List/count theo quyền; download được phép/bị từ chối; path traversal.
- List filter: tổ hợp hợp lệ, tham số/range ngày sai, chưa xác thực, kết quả rỗng khi không tìm thấy, tài liệu ngoài quyền không xuất hiện và request GET lặp lại cho kết quả ổn định.
- Retry đồng thời chỉ tạo một job.
- Delete mềm loại tài liệu khỏi list/download ngay; mô phỏng cleanup lỗi vẫn giữ `cleanup_pending` và lần retry sau xóa hết tài nguyên.
- Thay quyền có tác dụng trên token đang còn hạn ở request tiếp theo.
- Chỉnh sửa văn bản có cấu trúc: payload hợp lệ, payload sai, chưa đăng nhập, sai role, không tìm thấy và xung đột revision.
- Preview: PDF gốc, Office rendition hợp lệ, tham số sai, chưa xác thực, ngoài quyền, không tìm thấy, tài liệu chưa `READY`, request lặp lại và lỗi converter.
- Grid/List: parse giá trị lưu hợp lệ, fallback khi giá trị sai, format kích thước/ngày và giữ nguyên dữ liệu/thao tác giữa hai chế độ.
- Recently opened: ghi hợp lệ, request lặp không tạo trùng, input sai, chưa xác thực, tài liệu không tồn tại/không đủ quyền và quyền bị thu hồi sau khi đã mở.
- Bookmark: thêm/xóa hợp lệ và idempotent, input sai, chưa xác thực, tài liệu không tồn tại/không đủ quyền, quyền bị thu hồi sau khi đánh dấu và trạng thái UI nhất quán ở card/list/detail.

## 8.1 Chỉnh sửa bản văn bản trên web

- Chỉ Admin được sửa; User chỉ đọc qua endpoint text sau khi backend kiểm tra quyền tài liệu.
- Cho phép sửa nhiều trang, thêm/xóa/sắp xếp đoạn, tiêu đề, danh sách và bảng; định dạng cơ bản áp dụng ở cấp block.
- `expected_revision` bắt buộc khi lưu. Repository tăng revision nguyên tử và trả `409` nếu một phiên khác đã lưu trước.
- Validate nghiêm số trang, số phần tử, độ dài nội dung, kích thước bảng và thuộc tính định dạng tại API.
- Bản raw extraction và tệp gốc không bị ghi đè. Chỉnh sửa thay `structured_document`, tăng content revision, chuyển tài liệu sang `PENDING` và enqueue tái tạo chunk/embedding từ `document_contents`; trong thời gian đó tài liệu không tham gia search/RAG.
- Chế độ `Nội dung trích xuất (AI/Search)` của User/Admin là semantic reader nhất quán, không cố tái tạo layout nguồn. Reader bỏ font-size, margin, indent và alignment không ổn định từ parser, chỉ giữ bold/italic/underline, phân cấp heading bằng `heading_level`, căn trái paragraph/list và dùng typography chung cho mọi định dạng. Bảng chỉ phân loại bằng hình dạng key-value/data, không dùng từ khóa của một mẫu tổ chức hay tỷ lệ cột cố định; chỉ gộp các bảng canonical liền kề khi header lặp hoàn toàn. Khi có `headers/normalized_rows`, viewer dùng canonical cells cùng rowspan/colspan/group/page provenance, không ưu tiên `rows` raw. Relation decoration và Search highlight không được làm mất text run hoặc provenance.

## 9. Tiêu chí hoàn thành

- API đúng OpenAPI và audit đủ `DOCUMENT_UPLOADED`, `DOCUMENT_UPDATED`, `DOCUMENT_DOWNLOADED`, `DOCUMENT_DELETED`, `DOCUMENT_RETRY_REQUESTED`, `DOCUMENT_STRUCTURED_CONTENT_UPDATED`.
- Storage có contract test cho local và Google Drive; đổi driver không làm thay API nghiệp vụ.
- Việc trích xuất/chunk/embedding thuộc F04; F03 chỉ chuyển trạng thái và enqueue đúng nguồn `ORIGINAL` hoặc `CONTENT`.
- UI Admin có form upload/trạng thái/retry và bộ lọc phân trang; UI User chỉ tìm/lọc thấy tài liệu `READY` được phép.
## Tải phiên bản tệp mới — 2026-12-02

- Admin mở tài liệu → Phiên bản tài liệu → nhập nhãn phiên bản mới và chọn tệp. Hộp thoại có tiến độ, lỗi, lịch sử và tải lại tệp cũ; hỗ trợ keyboard/Escape/focus return, light/dark và mobile. Giữ snapshot updated_at lúc mở để không tự ghi đè thay đổi của phiên khác. Đang PENDING/PROCESSING chỉ xem/tải lịch sử, không tải bản tiếp theo.
- API: GET `/documents/{id}/versions`, POST multipart `/documents/{id}/versions` (`file`, `version` 1..50 ký tự, `expected_updated_at` ISO), GET `/documents/{id}/versions/{fileRevision}/download` (integer >=0). Chỉ Admin, JWT/current actor trước/sau I/O, query/body/path nghiêm. DTO không có đường dẫn/key/checksum nội bộ. POST trả202; trùng/stale/busy409, payload400/413/415, role403, thiếu404. Tên/mã/quyền/bộ phận/danh mục/quan hệ và ID không đổi.
- Bản đầu chưa có file_revision được hiểu là0; archived original có ordinal, nhãn, tên tệp, type/MIME/size/checksum, storage_key, uploaded_at/by/replaced_at. Mongo CAS đẩy lịch sử và thay current cùng một document. Không thay khóa file cũ hoặc xóa bản cũ khi upload thành công. Giữ processing_attempts tăng đơn điệu; reset derived state/resume và xử lý ORIGINAL. Nếu queue lỗi, worker sweep nhận backlog PENDING.
- Tải lại bản cũ chỉ là tải tệp gốc, không phục hồi bản chỉnh tay/AI/audio/chunk cũ. Đổi tệp giữ URL chia sẻ/tài liệu theo bản hiện hành. Admin muốn quay lại nội dung cũ có thể tải tệp lịch sử rồi tải lên nhãn mới. Xóa tài liệu xóa toàn bộ tệp; lỗi storage giữ tombstone và keys cho retry.
- Audit thêm DOCUMENT_VERSION_UPLOADED và DOCUMENT_VERSION_DOWNLOADED. Test hợp lệ, dữ liệu sai, role/JWT, missing, checksum/label trùng, concurrency, storage/DB/queue/audit failures, actor bị thu hồi và cleanup lịch sử.
## Nội dung cuộn liên tục và highlight — 2026-12-02

- Bổ sung 2026-12-03: readingFlow nối single LF/CRLF/CR trong paragraph thành khoảng trắng, đồng bộ text/runs để giữ emphasis và source aliases. Giữ dòng trống, ngắt trước mục danh sách, ngắt sau nhãn kết thúc dấu hai chấm, heading/list/table, paragraph bảng tính, vùng ký căn phải và caption cạnh ảnh căn giữa. Không gộp block độc lập hoặc ép CSS nowrap; geometry PDF hiện có vẫn kiểm tra ranh giới đoạn/vùng. Không đổi canonical, search sources hoặc tab Bản gốc.

- User/Admin dùng chung bản HTML liên tục trong tab Nội dung cho PDF/DOC/DOCX; bỏ auto-request /preview?purpose=reading trong tab này và không có chuyển qua lại giữa source PDF với extracted khi tìm kiếm. Mọi trang nguồn render sẵn theo thứ tự, không page cards/A4/footer/nút Xem tiếp, không giới hạn8trang. Chữ/bảng/ảnh và thứ tự canonical giữ nguyên; nguồn trang và aliases vẫn có trong DOM.
- Tìm trong tài liệu hỗ trợ match tương đối/tuyệt đối, tô vàng từ/cụm và Trước/Sau kết quả ngay trong bản đọc. Kết quả ở trang cuối/bảng được tìm và cuộn tới; xóa tìm kiếm bỏ highlight nhưng không đổi kiểu xem. Link do Admin tạo/xác nhận vẫn được decorate. HTML từ nguồn vẫn escape trước render, không thực thi markup nguồn.
- Tab Bản gốc vẫn dùng OriginalDocumentViewer + /preview; không bỏ khả năng xem bản gốc. Sheet XLS/XLSX và public reader không đổi. Backend/JWT/ACL/READY/phiên bản và API contract giữ nguyên; chỉ sử dụng dữ liệu đã được API cho phép đọc.
## Sửa và gửi lại sau từ chối — ADR-057, 2026-12-06

Owner ACTIVE thấy nút Sửa và gửi lại ở bản REJECTED; form hiện lý do, sửa metadata và tùy chọn thay tệp (không chọn giữ tệp cũ). POST multipart resubmit dùng snapshot expected_updated_at và cùng upload limits. Backend CAS REJECTED→PENDING_REVIEW trên cùng ID/version, giữ lịch sử phản hồi và tệp cũ, không OCR/AI/queue trước duyệt. Bản PENDING_REVIEW dùng luồng duyệt hiện có; bản APPROVED/WITHDRAWN không gửi lại. Admin xem history, không gửi thay owner. Conflict yêu cầu tải lại; không auto retry. History hiển thị thời gian/quyết định/lý do cho owner/Admin, không lộ qua tài liệu thường/public.
## Ẩn chuyển sang nội dung trích xuất — 2026-12-06

SourceDocumentReader dùng chung Admin/User bỏ nút Xem nội dung trích xuất và nút Xem nội dung đã lưu khi đang tải, bỏ state chuyển thủ công. Nội dung ưu tiên bản phân trang; preview lỗi vẫn tự hiển thị fallback đã lưu cùng thông báo, revision đã chỉnh vẫn theo hành vi cũ. Không xóa text/chunk hoặc thay RAG, XLS/XLSX/links/highlight/download.
