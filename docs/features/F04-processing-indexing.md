# F04 — Trích xuất, chia đoạn và lập chỉ mục

## Ảnh Word giữ nguyên, PDF scan vẫn OCR — 2026-12-13

Theo yêu cầu mới nhất, ảnh nhúng DOCX chỉ giữ media_ref/MIME/vị trí/caption và ocr_applied=false/text rỗng; không gọi OCR cho ảnh, không đưa chữ trong ảnh vào raw text/blocks/embedding/RAG. Chữ gốc, bảng và bố cục Word vẫn trích xuất như trước. PdfTextExtractor tiếp tục dùng OCR provider hiện có cho trang scan/thiếu lớp text theo OCR_ENABLED/OCR_MIN_TEXT_CHARACTERS/OCR_MAX_PAGES; không tắt OCR toàn hệ thống. Parser DOCX phiên bản2.4.0-images-only. SemanticConverter bỏ image có media_ref docx- khi reindex canonical cũ, giữ OCR text pdf-page- của PDF scan. Không tự sửa DB hoặc chạy lại tài liệu thật. DOCX chỉ ảnh không có chữ không có nội dung để tạo chunks và tiếp tục nhận NO_TEXT theo trạng thái hiện có, không tự tạo chữ giả để READY.

### TXT/MD vượt context embedding — ADR-053, 2026-12-05

Đoạn ít từ nhưng dài theo ký tự/token không còn làm cả TXT/MD fail ở45%. OllamaEmbeddingProvider phát lỗi typed khi HTTP400 báo input vượt context. EmbeddingChunker chỉ isolate/chia các input bị từ chối, giữ ký tự/nguồn/hash, không truncate; ProcessingService cập nhật chunk_index/count và checkpoint theo batch đã refine. Một Unicode code point vẫn bị từ chối trả EMBEDDING_INPUT_TOO_LONG; lỗi dịch vụ khác trả EMBEDDING_PROVIDER_FAILED, vector sai giữ mã kiểm tra cũ. Giữ parser/UTF-8, checksum, lease, current-version, READY/ACL và schema canonical/chunks. PDF/Word/Excel giữ chiến lược chia cũ.

### Cập nhật ADR-049 — 2026-12-03

Định dạng hỗ trợ: PDF/DOC/DOCX/XLS/XLSX/TXT/MD. TXT/MD bắt buộc UTF-8 hợp lệ, có nội dung, không có control binary hoặc header PDF giả đuôi; hỗ trợ upload đầu và thay phiên bản, giữ size limit/ACL/checksum/CAS/hàng đợi duyệt hiện có. PlainTextExtractor tạo canonical và chunk/embedding, giữ newline trong đoạn; Markdown không chạy HTML/URL. Nội dung PDF/Word đọc phân trang từ nguồn/rendition, quan hệ đã cấp quyền xuất hiện trong tab và trên chữ khớp; bản sửa tay/lỗi rendition giữ bản canonical. Bỏ tab Bản gốc, giữ download. XLS/XLSX không đổi renderer.

Theo ADR-038/040, OCR tùy chọn dùng `OCR_PROVIDER=ollama|gemini|tesseract`. Ollama/Gemini chọn model từ `OLLAMA_OCR_MODEL` hoặc `GEMINI_OCR_MODEL`; Tesseract chạy CPU bằng CLI với `TESSERACT_EXECUTABLE`, `TESSERACT_LANGUAGES` (mặc định vie+eng), data path, PSM, threads và output budget. Không tự đổi provider khi lỗi. Embedding và Summary chạy qua Ollama theo ADR-035. Mẫu local dùng nomic v2 (768 chiều, context 512 token), chunk 120 từ/overlap 20. Reindex canonical content thay vector Gemini cũ, không cần OCR lại. Không thay parser, ACL hoặc state machine.

## 1. Mục tiêu

### Tối ưu OCR CPU/GPU theo yêu cầu tiếp theo — 2026-11-10

- PDF OCR dùng pipeline giới hạn `OCR_PREFETCH_PAGES` (mặc định 2): CPU dựng/nén ảnh trang kế tiếp bằng native async encoder trong lúc provider OCR đang nhận dạng trang trước. Chỉ giữ số ảnh theo giới hạn, không render cả tài liệu vào RAM.
- PDF.js hiện có của dự án mở lazy một lần cho các trang scan và đóng sau khi mọi OCR hoàn tất. Không gọi `page.render()` của bản pdf-parse cũ vì ảnh JPEG ở Node có thể lỗi `Image is not defined`. Parser text/layout gốc giữ nguyên; cả raw text, page metadata và provenance giữ đúng thứ tự nguồn dù OCR hoàn thành lệch thứ tự.
- `OllamaOcrProvider` giới hạn inference chung cho mọi caller trong process (`OCR_MAX_CONCURRENT_REQUESTS=1` mặc định), kể cả retry; CPU chuẩn bị ảnh vẫn có thể chạy chồng lên inference. Lỗi render/inference phải làm extraction thất bại, không công bố thiếu trang.
- Cấu hình riêng cho Ollama OCR: `OCR_CONTEXT_LENGTH=0` kế thừa context hiện có, `OCR_NUM_THREADS=0` tự chọn, `OCR_GPU_LAYERS=-1` để Ollama tự offload CPU/GPU, `OCR_KEEP_ALIVE_SECONDS=300`. Có thể đặt GPU layers=0 để chạy CPU. Cả hai provider dùng `OCR_MAX_CONCURRENT_REQUESTS` theo process.
- Local đã cấu hình prefetch 2, inference 1, context 4096, CPU threads 6 trên i5-10500H/GTX 1650 Max-Q 4GB. Không ép full GPU hoặc tăng parallel inference cho 4GB. Kết quả bị provider đánh dấu `done_reason=length` bị từ chối; tài liệu dày cần tăng context phù hợp, không chấp nhận text bị cắt như OCR đầy đủ.
- Bỏ đúng dòng giải thích dài dưới trạng thái ở trang chi tiết Admin theo yêu cầu; giữ thanh tiến độ, nhãn trạng thái và tooltip ý nghĩa phần trăm.

### Bổ sung theo yêu cầu 2026-11-10 — tiến độ, file lớn và bản đọc

- Upload trả sau tiếp nhận/enqueue, không chờ phân tích. Upload byte progress và processing progress tách riêng. DTO Admin có `processing_progress` (stage, percent, completed_units/total_units, updated_at); percent là ước tính theo công đoạn, chỉ 100 khi commit READY. Extraction báo số trang thật; embedding báo số đoạn đã lưu/tổng đoạn. User/public không nhận field vận hành này.
- Mongo `documents` giữ backlog bền vững. Worker sweep lúc startup và định kỳ, độc lập request/JWT/browser; local queue giới hạn `PROCESSING_CONCURRENCY`, mặc định 1. Không thêm dịch vụ queue/dependency mới.
- Worker gia hạn lease mỗi 1/3 thời gian lease và tại các mốc công việc. Ghi số trang được throttle theo nhịp polling (tối đa khoảng 3 giây/lần, ngắn hơn nếu lease ngắn) để không chờ round trip Mongo mỗi trang. Mọi ghi/commit yêu cầu owner, attempt, lease còn hạn và chưa xóa. Stale worker không được ghi đè checkpoint/chunk mới hơn.
- Sau lưu canonical, đánh dấu `processing_checkpoint_attempt`. Embedding tạo batch cấu hình `PROCESSING_EMBEDDING_BATCH_SIZE` (mặc định 32), dedup nội dung giống nhau trong batch và lưu checkpoint chunk ngay từng batch. Production không giữ thêm một mảng toàn bộ ChunkRecord hoặc xóa/ghi lại mọi vector sau mỗi job.
- Khi phục hồi, dùng lại extraction đã checkpoint và vector có content_hash/model/dimensions hợp lệ; phần chưa checkpoint phải chạy lại. Chỉ reuse cùng đợt bị gián đoạn hoặc retry FAILED; reextract/reindex mới xóa marker cũ. PDF table helper có timeout cấu hình và tên tạm UUID, quá timeout dùng layout parser hiện có.
- Cập nhật theo yêu cầu 2026-11-24: tab Nội dung Admin/User của PDF/DOC/DOCX đọc theo trang nguồn, bỏ mục lục/nhãn Mục do UI tạo và đường chia theo heading. Giữ căn lề, chữ nhấn mạnh, cỡ chữ/khoảng cách/thụt dòng từ style đã trích xuất trong giới hạn dễ đọc; PDF một block mỗi dòng không thêm khoảng cách đoạn mặc định. Trang giấy có chiều cao tự nhiên, co theo màn hình; không cố dựng vị trí tuyệt đối của bản gốc. Giữ chữ/thứ tự/provenance, ảnh và bảng đã normalize; không sửa canonical/raw, không gọi LLM làm đẹp. Hiển thị trước 8 trang rồi xem tiếp; tìm kiếm mở đầy đủ hoặc tới trang có source_element_ids tương ứng. XLS/XLSX giữ cách hiển thị và chọn sheet, public không bật chế độ này.

Biến PDF, DOCX, DOC, XLS và XLSX đã tiếp nhận thành các đoạn có thể truy vết, tạo embedding bằng Ollama và lập chỉ mục Atlas Vector Search mà không làm thay đổi ý nghĩa tài liệu.

## 2. Phụ thuộc

F03. Cần MongoDB Atlas, `ProcessingQueue`, `StorageProvider`, `EmbeddingProvider` và model embedding đã cấu hình.

## 3. Pipeline

1. Claim job theo `document_id + processing_attempts`; chỉ nhận document `PENDING`, đặt `PROCESSING` và lease.
2. Đọc tệp từ private storage, xác minh checksum.
3. Trích xuất cấu trúc trước khi lấy semantic text: PDF theo dòng/layout/font; DOCX/DOC theo thứ tự block; XLS/XLSX theo sheet/range/row/cell, không qua CSV trung gian.
   - Khi `OCR_ENABLED=true`, trang PDF có ít hơn `OCR_MIN_TEXT_CHARACTERS` ký tự được render và gửi tới provider đã chọn. `OCR_MAX_PAGES` giới hạn số trang OCR trong một job. OCR chỉ chép lại nguyên văn, không tóm tắt/dịch/viết lại.
   - Ảnh nhúng DOCX được giữ thành element `image` theo block Mammoth, có opaque `media_ref`; OCR text của ảnh tham gia semantic conversion. Nội dung ảnh không nhúng base64 vào MongoDB và chỉ được đọc từ tệp gốc qua endpoint có ACL.
   - DOCX chạy OCR một lần trên mỗi ảnh đủ điều kiện và cập nhật phần trăm trích xuất từ tiến độ ảnh. Lỗi riêng một ảnh giữ ảnh gốc với `ocr_applied=false`, rồi xử lý ảnh tiếp theo. Nếu Gemini hết quota, sai cấu hình hoặc không khả dụng sau lần thử giới hạn, tác vụ dừng gọi OCR thêm trong tài liệu đó. Nếu còn chữ lập chỉ mục được, pipeline dùng nội dung đọc được và ghi mã lỗi/số ảnh bỏ qua trong log. Nếu không còn chữ sau lỗi OCR, tác vụ thất bại với mã OCR an toàn và cho phép chạy lại từ tệp gốc.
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
13. Commit tài liệu `READY` ngay sau khi lập chỉ mục xong; đặt `ai_summary_status=PENDING` nếu bật tóm tắt, ngược lại `DISABLED`. Không gọi LLM trong pipeline chính. Lỗi pipeline chính vẫn xóa chunk dở dang và đặt tài liệu `FAILED`.
14. `DocumentSummaryService` chạy trên hàng đợi riêng (một job trong mỗi process), lấy canonical semantic blocks giới hạn bởi cấu hình và gọi `LlmProvider`. Prompt coi nội dung tài liệu là dữ liệu không đáng tin cậy. Summary chỉ là dữ liệu dẫn xuất; thất bại không ảnh hưởng khả năng đọc/Search/RAG của tài liệu READY. DTO và polling hiện có hỗ trợ READY cùng summary PENDING; không thêm endpoint.

Khi bật AI Summary cho dữ liệu đã tồn tại, lúc API khởi động chỉ đặt summary PENDING cho tài liệu READY thiếu trạng thái hoặc DISABLED. Không re-index, xóa chunk, fingerprint hoặc đưa tài liệu rời READY. Summary READY/FAILED không tự gọi lại. Backlog summary nằm trong MongoDB; sweep cùng nhịp processing, claim atomically với lease riêng và số lần thử giới hạn `PROCESSING_MAX_RECOVERIES + 1`. Gia hạn lease trong lúc sinh, ghi kết quả chỉ khi document vẫn READY/chưa xóa, đúng owner, attempt và content revision. Lease hết hạn được nhận lại; hết lượt phục hồi đặt summary FAILED. Sửa/xử lý lại tài liệu làm kết quả worker cũ mất hiệu lực.

Đo bằng `document_processing_timing` (READING/EXTRACTING/NORMALIZING/CHUNKING/EMBEDDING), `document_pdf_tables_timing` và `document_summary_completed.duration_ms`, không log nội dung/prompt. PDF khởi chạy helper bảng cùng lúc PDF.js mở/đọc trang đầu, nhưng chờ helper trước khi áp bbox bảng; không bỏ bước bảng hoặc đổi thứ tự nguồn. Tổng extraction vẫn gồm OCR; chưa có benchmark đầy đủ trên tài liệu người dùng để xác nhận mức tăng tốc.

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
- Khi khởi động và mỗi `PROCESSING_SWEEP_INTERVAL_MS`, enqueue mọi document `PENDING` chưa xóa. `PROCESSING` hết lease được chuyển `PENDING` với resume marker, tăng recovery count; đạt `PROCESSING_MAX_RECOVERIES` thì `FAILED/PROCESSING_RECOVERY_EXHAUSTED` để Admin quyết định retry. Worker sống gia hạn lease nên file lâu hơn JWT hoặc một lease ban đầu vẫn chạy tiếp. Không tự retry lỗi parser/provider bình thường.
- Retry từ `FAILED` chuyển `PENDING`, reset recovery count và enqueue đúng một job; claim tăng `processing_attempts`. Dùng lại canonical checkpoint hợp lệ nếu có, không ghi đè nội dung Admin sửa bằng tệp gốc. Lỗi bình thường vẫn dọn chunk attempt thất bại; checkpoint vector chỉ giữ khi worker bị gián đoạn.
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
