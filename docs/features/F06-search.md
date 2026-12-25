# F06 — Tìm kiếm từ khóa, ngữ nghĩa và kết hợp

Theo ADR-035 (2026-11-08), query/document embedding đều qua Ollama với `OLLAMA_EMBEDDING_MODEL` và `EMBEDDING_DIMENSIONS`. Không dùng Gemini runtime. Vector khác model bị loại; cần reindex tài liệu Gemini từ canonical content và kiểm tra Atlas index trước acceptance. Keyword vẫn dùng được độc lập; không tự thay đổi điểm ngưỡng đã cấu hình.

## 1. Mục tiêu

Trả tài liệu/đoạn phù hợp với truy vấn theo ba chế độ, với quyền và trạng thái được lọc trước khi tạo tập ứng viên.

## 2. Phụ thuộc

F04 và quyền F02. Endpoint công khai của module là `GET /search` theo OpenAPI.

## 3. Khái niệm K

- Candidate K là số đoạn rộng hơn lấy từ từng bộ máy để so sánh, mặc định 30 keyword và 30 vector qua cấu hình.
- Top K là số đoạn tốt nhất sau khi hợp nhất/xếp hạng; RAG mặc định lấy 6 qua `RAG_TOP_K`.
- Không có con người hoặc LLM tự động “đọc rồi chọn” từng lần. Trong Demo 1, thuật toán tìm kiếm chấm điểm và Reciprocal Rank Fusion (RRF) hợp nhất thứ hạng.
- Không hard-code 5 hoặc 10 trong service/controller.

## 4. Chuẩn bị tập được phép

1. Xác thực user active.
2. Dùng `buildReadableDocumentFilter(user)` và `status=READY`, `deleted_at` không tồn tại.
3. Áp filter department/category/file type mà request yêu cầu; filter không được mở rộng quyền.
4. Lấy tập `authorized_document_ids` cho Demo 1 và đưa tập đó vào cả keyword query lẫn `$vectorSearch` pre-filter trên `document_id`.
5. Nếu tập rỗng, trả danh sách rỗng mà không gọi embedding.

Cách lấy ID trước phù hợp corpus Demo. Nếu mở rộng tới hàng trăm nghìn tài liệu, phải có ADR về denormalize access metadata/index, không được bỏ pre-filter để tối ưu.

## 5. Ba chế độ

### KEYWORD

- Tìm trên `document_code`, `title`, `description` và nội dung chunk.
- Với nhánh từ khóa, mã tài liệu khớp nguyên mã hoặc chứa chuỗi nhập, không phân biệt hoa thường. Kết quả metadata ưu tiên khớp nguyên mã rồi khớp một phần, mỗi tài liệu có tối đa một kết quả metadata. Bộ lọc và phân trang áp dụng cùng các kết quả nội dung.
- Quản lý tài liệu và Chia sẻ nội bộ dùng `GET /documents?search_by=title_or_code` để tìm theo tên hoặc mã.
- Truy vấn được bao trọn bằng dấu ngoặc kép là tìm cụm literal tuyệt đối sau khi chuẩn hóa Unicode/khoảng trắng: `"Sông Đà"` chỉ khớp nguyên cụm. Quy tắc tuyệt đối được ưu tiên ở mọi mode và không trộn vector candidate trong SEMANTIC/HYBRID. Truy vấn không có ngoặc kép như `Sông Đà` giữ cách tìm tương đối của mode đã chọn.
- Giữ raw keyword rank, excerpt quanh vùng khớp và provenance.
- Escape/sanitize cú pháp truy vấn; không ghép chuỗi thành Mongo expression tùy ý.
- Metadata document và nội dung chunk có thể chạy thành hai truy vấn đều mang access filter rồi hợp nhất ở mức document cho Search UI. Chỉ kết quả chunk thật được dùng làm context RAG; không biến title/description thành “đoạn nguồn” giả.

### SEMANTIC

- Tạo embedding câu hỏi qua `EmbeddingProvider`.
- `$vectorSearch` chỉ trên chunk thuộc `authorized_document_ids`.
- Validate model/dimensions khớp index và trả raw vector score phục vụ quan sát.

### HYBRID

- Chạy hai tập ứng viên độc lập sau cùng filter quyền.
- Với mỗi chunk, tính `rrf_score = 1/(SEARCH_RRF_K + keyword_rank) + 1/(SEARCH_RRF_K + vector_rank)`; hạng bắt đầu từ 1, nhánh không có kết quả đóng góp 0.
- Sắp giảm dần theo RRF, rồi tie-break theo tín hiệu tốt nhất và ID ổn định.
- Search UI giữ nhiều chunk phù hợp của cùng tài liệu theo thứ hạng để người dùng xem được nhiều vị trí liên quan; retrieval nội bộ cho RAG có thể loại chunk gần như trùng.

## 6. Response và phân trang

- Mỗi kết quả có `match_type`; match chunk có `chunk_id`, `chunk_index`, document ID/code/title/version, excerpt, score, page/source location, `heading_path`, số/tên mục, loại nội dung, element IDs, `table_id`/`source_row_ids` khi là table row và content revision. Match metadata phải để `chunk_id/chunk_index/table_id=null`, không giả metadata thành chunk.
- Truy vấn chứa mã chữ-số có nhánh literal an toàn bên cạnh Mongo text search để `D22` có thể tìm chunk chứa mã dài hơn như `D22KTPM01`. Một SearchResult vẫn đại diện cho một chunk; `occurrence_count` cho biết số lần trong chunk và `meta.total_occurrences` đếm toàn bộ lần xuất hiện trong các chunk được phép, độc lập Candidate K.
- Excerpt được tạo phía server, giới hạn độ dài, ưu tiên trọn câu/mệnh đề và không cắt đôi từ khi phải thu gọn; nội dung được escape khi render và không làm mất dấu tiếng Việt.
- `meta.total` và `meta.total_matches` là tổng số đoạn/metadata match sau filter quyền và xếp hạng; `meta.total_documents` là số tài liệu duy nhất có match. Một tài liệu có thể đóng góp nhiều kết quả.
- Ô tìm tại Kho tài liệu dùng `GET /search?mode=KEYWORD` khi có truy vấn, tìm đồng thời `document_code`/`title`/`description` và nội dung chunk. Kết quả hiển thị tên tài liệu, nguồn match, mục/trang nếu có và excerpt; khi xóa truy vấn, UI trở lại `GET /documents` với sort danh sách bình thường. Trong lúc tìm, thứ tự là độ liên quan của Search API nên không áp sort tên/ngày lên match.
- Bộ lọc phòng ban, danh mục và nhóm định dạng tiếp tục thu hẹp Search. `file_types` hỗ trợ nhóm tương đương với OR trong nhóm (`DOC|DOCX`, `XLS|XLSX`) và AND với các chiều khác; `file_type` đơn được giữ cho client cũ nhưng không được gửi đồng thời.
- Trang chi tiết tài liệu `READY` vẫn có tìm keyword trong tài liệu đang mở tại chế độ `Nội dung trích xuất (AI/Search)`; khi chuyển sang `Bản trình bày có liên kết` thì ẩn vùng tìm. UI chi tiết cho chọn `Tương đối` hoặc `Tuyệt đối`; không đưa Semantic/Hybrid vào UI. `/search` và `/admin/search` cũ tiếp tục chuyển hướng về kho tài liệu vì Search nhiều tài liệu đã tích hợp trực tiếp tại đó.
- UI tìm trong tài liệu chạy trên nội dung đã được `GET /documents/{documentId}/text` trả sau kiểm tra quyền, không gửi nội dung hoặc prompt sang Ollama. Form tìm nằm ngang phía trên; trước khi submit hoặc sau khi xóa tìm kiếm, chỉ nội dung có liên kết được hiển thị toàn chiều rộng. Sau khi submit, phần dưới mới chia cột kết quả 45% và nội dung 55%; cột kết quả chỉ hiển thị tổng vị trí, tên tài liệu, tên mục, trang và excerpt, không hiển thị tổng tài liệu. Mỗi kết quả có `Mở rộng/Thu gọn` để xem toàn bộ đoạn nguồn. Màn hình hẹp xếp thành một cột. Chọn kết quả cuộn viewer tới element hoặc trang nguồn và tô literal bằng text/HTML đã escape; thao tác này không tạo relation hay anchor chính thức.
- Chọn một kết quả ở Kho tài liệu mở `/documents/{documentId}`; endpoint detail kiểm tra quyền lại. Search không tạo relation/anchor chính thức, không đưa nội dung tài liệu vào URL và excerpt được render bằng React text node, không dùng HTML từ tài liệu.
- Page/limit validate theo OpenAPI; sort xác định để không nhảy kết quả ngẫu nhiên.
- Không trả embedding, storage key, ACL hoặc chunk đầy đủ.

## 7. Lỗi phụ thuộc và quan sát

- KEYWORD vẫn hoạt động khi Ollama down.
- SEMANTIC/HYBRID trả 503 chuẩn nếu embedding provider không dùng được; không âm thầm đổi mode trừ khi response nói rõ và hợp đồng đã được cập nhật.
- Ghi mode, latency, số authorized IDs, candidate count và kết quả count; không log toàn câu hỏi nếu chính sách dữ liệu không cho phép.
- Rate limit theo người dùng/IP phù hợp `SECURITY_RULES.md`.

## 8. Kiểm thử bắt buộc

- Kết quả keyword, semantic và hybrid trên fixture xác định.
- Công thức/tie-break RRF và loại trùng chunk.
- User khác phòng ban không có chunk/tên/count/excerpt bị lộ ở bất kỳ mode nào.
- Filter request chỉ thu hẹp tập quyền.
- Keyword từ Kho tài liệu tìm được cả metadata và nội dung chunk; nhóm định dạng tương đương dùng OR trong nhóm nhưng không mở rộng ACL.
- Tài liệu PENDING/PROCESSING/FAILED/deleted không xuất hiện.
- Query rỗng/quá dài, page/limit sai và ObjectId sai.
- Ollama timeout; embedding sai chiều; tập quyền rỗng không gọi Ollama.
- Contract test response đúng OpenAPI.

## 9. Tiêu chí hoàn thành

- Có test chứng minh quyền được áp trước candidate retrieval.
- Cùng truy vấn và dataset cố định cho thứ hạng ổn định trong sai số đã định.
- SearchResult mở được document tương ứng và quyền được kiểm tra lại ở detail.
- `Candidate K`, `RRF K` và `Top K` đều lấy từ config được validate.
