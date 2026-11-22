# F03 — Quản lý vòng đời tài liệu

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
- PDF được viewer Web dựng bằng PDF.js thay cho iframe phụ thuộc trình duyệt và có nút `Xem văn bản gốc`. UI không hiển thị nút xem bản gốc cho DOC/DOCX/XLS/XLSX; backend vẫn có thể tạo PDF rendition qua endpoint preview để giữ tương thích contract và không ghi ngược hoặc thay tệp gốc.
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
