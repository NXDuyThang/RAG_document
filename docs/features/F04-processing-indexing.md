# F04 — Trích xuất, chia đoạn và lập chỉ mục

## 1. Mục tiêu

Biến PDF, DOCX, DOC, XLS và XLSX đã tiếp nhận thành các đoạn có thể truy vết, tạo embedding bằng Ollama và lập chỉ mục Atlas Vector Search mà không làm thay đổi ý nghĩa tài liệu.

## 2. Phụ thuộc

F03. Cần MongoDB Atlas, `ProcessingQueue`, `StorageProvider`, `EmbeddingProvider` và model embedding đã cấu hình.

## 3. Pipeline

1. Claim job theo `document_id + processing_attempts`; chỉ nhận document `PENDING`, đặt `PROCESSING` và lease.
2. Đọc tệp từ private storage, xác minh checksum.
3. Trích xuất cấu trúc trước khi lấy semantic text: PDF theo dòng/layout/font; DOCX/DOC theo thứ tự block; XLS/XLSX theo sheet/range/row/cell, không qua CSV trung gian.
   - Khi `OCR_ENABLED=true`, trang PDF có ít hơn `OCR_MIN_TEXT_CHARACTERS` ký tự được render và gửi tới model ảnh `OLLAMA_OCR_MODEL`; giới hạn `OCR_MAX_PAGES` ngăn một job gửi ảnh không giới hạn. OCR chỉ chép lại nguyên văn, không tóm tắt/dịch/viết lại.
   - Ảnh nhúng DOCX được giữ thành element `image` theo block Mammoth, có opaque `media_ref`; OCR text của ảnh tham gia semantic conversion. Nội dung ảnh không nhúng base64 vào MongoDB và chỉ được đọc từ tệp gốc qua endpoint có ACL.
   - XLS/XLSX xác định effective used range từ ô có giá trị hoặc formula và merged range có master cell chứa nội dung; không giữ hàng/cột chỉ kéo dài `!ref` do formatting, không nhân bản master text vào các ô bị merge phủ.
   - PDF phải tách text item thành physical line segment, nhận diện region/cột và alignment, sau đó mới dựng reading order. Không được gom mọi item cùng Y thành một dòng xuyên nhiều vùng và không được reconstruct bằng sort toàn trang theo `y/x` rồi nối text.
   - Physical element giữ `bbox`, `line_id`, `region_id`, `column_index`, `style.alignment`; logical element đã ghép giữ thêm `source_bboxes` và `source_line_ids`.
   - DOCX phải giữ paragraph và explicit line break bên trong từng table cell; không được dùng whitespace normalization làm `\n` trong ô biến thành dấu cách.
4. Với PDF, chạy `StructureNormalizer` trên physical line/layout để dựng logical heading/paragraph/list và giữ `source_element_ids`; DOC/DOCX/XLS/XLSX giữ logical block từ cấu trúc nguồn.
   - Canonical style giữ block alignment/font size/bold/italic/underline cùng line spacing, paragraph spacing và indentation khi parser nguồn cung cấp đáng tin cậy. Inline `runs` giữ đậm/nghiêng/gạch chân từng cụm từ và phải ghép lại đúng bằng `element.text`.
   - DOCX đọc paragraph/run properties từ OOXML; PDF chỉ suy ra font emphasis, alignment, indentation và vertical gap từ font/layout; DOC cũ dùng fallback vì extractor không cung cấp formatting đáng tin; XLS/XLSX giữ style cell khi adapter trả style.
5. Chạy `TableNormalizer`: NFC/header, merged coverage, row classification, repair có điều kiện, logical continuation và row provenance.
6. Lưu raw text + physical structured extraction để đối chiếu và lưu logical structured content đã normalize làm canonical source.
7. Làm sạch tối thiểu theo mục 4.
8. Chuyển semantic sau normalization; bảng record phát một semantic block cho mỗi data row.
9. Chia đoạn có overlap cho văn bản; `table_row` là atomic chunk và không overlap sang row khác.
10. Gọi Ollama embedding theo batch có timeout và retry hữu hạn.
11. Ghi chunk; unique index và attempt guard ngăn worker cũ ghi đè job mới.
12. Kiểm tra đủ chunk và đúng số chiều.
13. Nếu `AI_SUMMARY_ENABLED=true`, lấy canonical semantic blocks trong giới hạn cấu hình và gọi `LlmProvider` để tạo tóm tắt nhanh; prompt coi nội dung tài liệu là dữ liệu không đáng tin cậy. Tóm tắt là dữ liệu dẫn xuất riêng, không sửa raw/canonical/chunk. Lỗi tóm tắt được lưu an toàn ở trạng thái `FAILED` nhưng không chặn tài liệu đạt `READY`.
14. Đặt tài liệu `READY`; khi lỗi pipeline chính, xóa chunk dở dang của document rồi đặt `FAILED` cùng error code an toàn.

Khi bật AI Summary cho dữ liệu đã tồn tại, lúc API khởi động hệ thống tự đưa các tài liệu `READY` chưa có trạng thái summary hoặc từng ở trạng thái `DISABLED` vào hàng đợi re-index từ `document_contents`. Tài liệu đã có summary hoặc summary `FAILED` không bị tự động gọi lại, tránh ghi đè kết quả và vòng lặp retry mỗi lần khởi động.

## 4. Làm sạch được phép

- Unicode NFC cho văn bản tiếng Việt.
- Chuẩn hóa CRLF/LF và khoảng trắng do parser tạo.
- Loại dòng trống liên tiếp quá mức.
- Ghép dòng khi có tín hiệu rõ ràng rằng parser ngắt giữa câu; không ghép qua tiêu đề, bullet, ô bảng hoặc số điều/mục.
- Wrapped list dùng hanging-indent được ghép khi block kế tiếp cùng font/style, sát theo reading order, trở về body margin trong ngưỡng tương đối theo font và block trước chưa hoàn chỉnh. Continuation viết hoa chỉ được ghép khi dòng list trước đã lấp cùng text column; trường hợp lệch cột hoặc không đủ confidence giữ nguyên.
- Header/footer chỉ bị loại khỏi bản cleaned khi cùng mẫu lặp trên đủ nhiều trang; bản raw vẫn giữ được để kiểm chứng.
- Loại ký tự điều khiển không in được, trừ tab/newline có ý nghĩa.

Không sửa chính tả, không thay từ, không dịch, không viết lại câu và không để LLM “làm sạch” raw/canonical/chunk. AI Summary ở bước riêng chỉ tạo trường dẫn xuất, không được dùng ngược làm source cho Search/RAG.

## 5. Chunk và provenance

- Cấu hình mặc định: 700 từ, overlap 100 từ; đọc từ `CHUNK_SIZE_WORDS` và `CHUNK_OVERLAP_WORDS`. Hai tên `*_TOKENS` cũ chỉ được đọc làm fallback migration.
- Gom các paragraph ngắn trong cùng section đến giới hạn; heading bắt đầu section mới và được giữ cùng nội dung theo sau để chunk đọc độc lập.
- Chuỗi parent/child heading liên tiếp chưa có body ở giữa được giữ cùng nội dung đầu tiên, không phát orphan heading chunk chỉ vài từ; khi section dài, heading prefix được lặp lại theo budget.
- Khi phải chia giữa các paragraph, ưu tiên overlap bằng paragraph hoàn chỉnh nằm trong giới hạn; block đơn lẻ quá dài mới dùng cửa sổ từ cố định.
- Bảng đứng độc lập với nội dung xung quanh; bảng quá giới hạn được chia theo hàng và lặp nhãn bảng thay vì cắt ngang hàng khi có thể.
- Bảng record canonical giữ header, `group_header`/`data`, cell column/text/rowspan/colspan và raw cells. Cell rỗng thật được giữ; vùng bị merged cell phủ không sinh empty cell giả.
- Rule sửa lệch cột chỉ chạy khi header/schema khớp và pattern đủ chắc chắn; trường hợp mơ hồ giữ dữ liệu nguồn với `normalization_status=needs_review`.
- Bảng ở trang kế tiếp chỉ merge khi normalized header và schema cột giống nhau; repeated header không thành data row. Mỗi row giữ stable ID, page, source element ID và source row index.
- `table_row` tạo đúng một chunk cho mỗi data row, lặp table/group context nhưng không lặp row trước; chunk giữ `table_id` và `source_row_ids`.
- Không tạo chunk rỗng hoặc chỉ có ký tự trang trí.
- Mỗi chunk lưu `document_id`, `chunk_index`, `content`, `content_hash`, `word_count` (`token_count` chỉ để tương thích), provenance trang hoặc sheet/range/row/column, `heading_path`, số/tên mục, `element_ids`, `content_type`, `document_version`, `content_revision`, embedding và `embedding_model`.
- `document_contents` là source of truth của nội dung có cấu trúc; `document_chunks` chỉ là index dẫn xuất có thể tái tạo. Sửa nội dung làm document rời `READY`, tăng revision và tái lập chỉ mục từ `document_contents`, không ghi đè bằng tệp gốc.
- `chunk_index` liên tục từ 0 trong một document.
- Nếu parser không cung cấp trang cho DOCX/DOC/XLSX, lưu vị trí đoạn/heading tương đương và để page null theo schema; không bịa số trang.
- Cùng nội dung/cấu hình/model phải cho fingerprint để tránh index lại không cần thiết.
- Header/footer ngắn ở vùng 10% đầu/cuối trang chỉ bị loại khỏi bản cleaned khi xuất hiện y hệt trên ít nhất 3 trang và ít nhất 60% số trang; raw extraction vẫn giữ nguyên.
- Bản semantic được chuẩn hóa khoảng trắng tại ranh giới câu/list bị parser làm dính (`.2.`, `;b)`, chữ thường–chữ hoa); không sửa số thập phân, version, ngày, URL hoặc raw extraction.

## 6. Ollama và vector index

- Model embedding đến từ `OLLAMA_EMBEDDING_MODEL`, số chiều từ `EMBEDDING_DIMENSIONS` và phải khớp Atlas index.
- Adapter nhận mảng chuỗi và trả mảng vector cùng thứ tự; validate finite number, số lượng và dimensions.
- Retry chỉ cho timeout/5xx/connection reset, có backoff và giới hạn; lỗi validation không retry.
- Không gửi metadata quyền, secret hoặc tệp nguyên bản nếu adapter chỉ cần nội dung batch.
- Log model/version, latency, batch size và error code; không log toàn bộ chunk.
- Summary dùng `OLLAMA_CHAT_MODEL` qua `LlmProvider`; input/output/timeout lấy từ `AI_SUMMARY_*`, không log prompt hay kết quả. Nội dung được gửi chỉ sau extraction trong worker và summary chỉ được trả qua DTO tài liệu đã kiểm tra ACL.

## 7. Idempotency và phục hồi

- Unique index trên `document_id + chunk_index`.
- Lease hết hạn không cho hai worker commit song song; kiểm tra owner và giá trị `processing_attempts` trước mỗi lần ghi/commit.
- Khi khởi động, enqueue mọi document `PENDING` chưa xóa. Document `PROCESSING` quá `PROCESSING_STALE_MINUTES` và hết lease được chuyển `FAILED` với code `PROCESSING_STALE`; Admin quyết định retry để tránh chạy lặp không kiểm soát.
- Retry từ `FAILED` xóa chunk dở dang, tăng `processing_attempts`, chuyển `PENDING` và enqueue đúng một job.
- Admin có thể re-index từ `document_contents`; nếu nội dung cũ đã bị flatten, dùng `POST /documents/{documentId}/process/reextract` để dựng lại source of truth từ tệp gốc rồi re-embed. Yêu cầu trùng khi tài liệu không còn `READY` trả 409.

## 8. Kiểm thử bắt buộc

- Parser PDF/DOCX/DOC/XLSX fixture nhỏ; Unicode NFC; khoảng trắng; tiêu đề, bullet và bảng không bị ghép sai.
- OCR provider: response hợp lệ/lỗi, PDF page không đủ text kích hoạt OCR, trang có text không OCR, ảnh DOCX giữ media reference; endpoint media bao phủ hợp lệ, metadata/path sai, chưa xác thực, ngoài quyền và không tìm thấy.
- Table normalizer: mã 13 chữ số/tên dính cell, combining Unicode bị chia cell, merged group row, empty cell thật, header xuống dòng, continuation nhiều trang, repeated header và `needs_review`.
- Integration chứng minh normalized table được lưu vào `document_contents` trước semantic conversion và embedding.
- Chunk overlap, chunk index, provenance và content hash.
- Embedding sai số chiều/số lượng/NaN bị từ chối.
- Timeout Ollama, retry thành công, retry cạn và trạng thái FAILED.
- Summary hợp lệ, input/output bounded, disabled, không có nội dung, timeout/5xx/malformed response, prompt injection trong tài liệu và lỗi summary không chặn trạng thái READY.
- Chạy cùng job hai lần không tạo chunk trùng.
- Retry sau lỗi xóa dữ liệu dở dang và không nhận kết quả muộn từ attempt cũ.
- Tài liệu ngoài quyền chưa liên quan ở worker, nhưng chunk phải mang đủ khóa để F06 lọc bằng document.

## 9. Tiêu chí hoàn thành

- Một PDF, một DOCX tiếng Việt (và tùy chọn DOC, XLSX) từ manifest đạt `READY` với chunk truy vết được về nguồn.
- Atlas vector index được mô tả trong hướng dẫn cài đặt, đúng dimensions.
- Không có bước dùng LLM để viết lại nội dung canonical; tóm tắt AI chỉ là trường dẫn xuất có model/revision/status riêng.
- `document_contents` lưu canonical normalized table; semantic/chunk không đọc trực tiếp raw `string[][]` khi normalized rows có mặt.
- Metrics tối thiểu: queue depth, processing duration, success/failure count và embedding latency.
