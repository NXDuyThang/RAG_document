# F06 — Tìm kiếm từ khóa, ngữ nghĩa và kết hợp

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
- Không hiển thị thanh tìm nội dung ở header hoặc kho tài liệu. Trang chi tiết tài liệu `READY` mở mặc định ở `Nội dung trích xuất (AI/Search)` và chỉ tại chế độ này mới hiển thị tìm keyword trong tài liệu đang mở; khi chuyển sang `Bản trình bày có liên kết` thì ẩn hoàn toàn vùng tìm. UI cho chọn `Tương đối` (khớp từng từ) hoặc `Tuyệt đối` (khớp nguyên cụm), tô sáng và điều hướng qua các vị trí khớp; không đưa Semantic/Hybrid vào UI tìm trong tài liệu. `/search` và `/admin/search` cũ chuyển hướng về kho tài liệu. Endpoint Search hiện hữu vẫn giữ contract ba mode cho các consumer backend cho tới khi có quyết định loại bỏ API.
- UI tìm trong tài liệu chạy trên nội dung đã được `GET /documents/{documentId}/text` trả sau kiểm tra quyền, không gửi nội dung hoặc prompt sang Ollama. Form tìm nằm ngang phía trên; trước khi submit hoặc sau khi xóa tìm kiếm, chỉ nội dung có liên kết được hiển thị toàn chiều rộng. Sau khi submit, phần dưới mới chia cột kết quả 45% và nội dung 55%; cột kết quả chỉ hiển thị tổng vị trí, tên tài liệu, tên mục, trang và excerpt, không hiển thị tổng tài liệu. Mỗi kết quả có `Mở rộng/Thu gọn` để xem toàn bộ đoạn nguồn. Màn hình hẹp xếp thành một cột. Chọn kết quả cuộn viewer tới element hoặc trang nguồn và tô literal bằng text/HTML đã escape; thao tác này không tạo relation hay anchor chính thức.
- Nút mở kết quả giữ nguyên màn hình và trạng thái Search, đồng thời mở viewer trong panel bên phải. Trên desktop, danh sách kết quả và viewer chia tỷ lệ 45/55; màn hình hẹp xếp thành một cột. Panel dùng chế độ embedded chỉ render bản văn bản có liên kết, không nhúng sidebar, header, metadata, nút thao tác hoặc relation UI của trang chi tiết. Viewer cuộn tới element nguồn (fallback theo trang) và tô nổi bật chính xác cụm truy vấn literal có trong element. Context mở kết quả chỉ lưu tạm trong `sessionStorage`; URL không chứa câu truy vấn hoặc nội dung tài liệu. Đây là điều hướng tạm thời của Search UI, không tạo relation/anchor chính thức trong dữ liệu tài liệu.
- Kết quả từ trang Admin mở chi tiết tại `/admin/documents/{documentId}`; cả hai luồng dùng chung endpoint và kiểm tra quyền backend.
- Ở chế độ keyword/hybrid, UI tô nổi bật các từ truy vấn khớp theo literal bằng React text node, không render HTML từ nội dung tài liệu.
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
- Tài liệu PENDING/PROCESSING/FAILED/deleted không xuất hiện.
- Query rỗng/quá dài, page/limit sai và ObjectId sai.
- Ollama timeout; embedding sai chiều; tập quyền rỗng không gọi Ollama.
- Contract test response đúng OpenAPI.

## 9. Tiêu chí hoàn thành

- Có test chứng minh quyền được áp trước candidate retrieval.
- Cùng truy vấn và dataset cố định cho thứ hạng ổn định trong sai số đã định.
- SearchResult mở được document tương ứng và quyền được kiểm tra lại ở detail.
- `Candidate K`, `RRF K` và `Top K` đều lấy từ config được validate.
