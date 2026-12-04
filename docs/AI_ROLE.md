# Vai trò AI trong hệ thống

Ngoại lệ xã giao do người dùng yêu cầu 2026-11-08: lời chào/cảm ơn/tạm biệt/hỏi khả năng hỗ trợ thuần túy được backend trả bằng mẫu tĩnh với status CONVERSATION, không gọi AI/retrieval hoặc đòi nguồn tài liệu. Đây là phản hồi giao diện hội thoại, không phải kiến thức do LLM tạo và không mở rộng quyền/phạm vi chat chung. Câu hỏi tài liệu pha lời chào vẫn giữ toàn bộ quy tắc nguồn và quyền bên dưới.

Cập nhật Agent 2026-11-08 / ADR-036: Hỏi đáp có Agent chỉ đọc tự chọn công cụ tìm kiếm, đọc nội dung/metadata và quan hệ nội bộ chính thức, có thể tìm bổ sung hoặc phối hợp nhiều tài liệu để tổng hợp/so sánh. Backend giữ toàn bộ quyền, READY và filter, không giao quyết định quyền cho model. Bốn công cụ không sửa nghiệp vụ, không tự tạo liên kết, không gọi Internet; câu trả lời phải có nguồn với loại CHUNK/METADATA/RELATION rõ ràng. Nhánh metadata/danh mục đơn giản vẫn xác định, không gọi Agent. Không có tác vụ tự chạy nền hoặc workflow quản trị; chi tiết tại `features/F07-read-only-agent.md`.

Cập nhật ADR-035/038/040: embedding, Summary và RAG dùng Ollama. Riêng OCR cơ bản có thể dùng Gemini, Ollama hoặc Tesseract CLI CPU theo `OCR_PROVIDER`; không tự đổi provider khi gặp lỗi. Audio/TTS giữ provider riêng. Vector Gemini cũ cần reindex bằng Ollama.

## 1. Tuyên bố vai trò

AI là lớp hỗ trợ người dùng **đọc được, tìm được, hiểu nhanh và hỏi có nguồn** trên tài liệu nội bộ mà họ đã có quyền truy cập. AI không phải nguồn sự thật, không thay thế tài liệu gốc và không được quyết định quyền, trạng thái tài khoản, metadata nghiệp vụ hoặc liên kết chính thức.

Chuỗi giá trị mục tiêu của Demo 1:

```text
Tệp được phép
  -> đọc được nội dung khó trích xuất (OCR)
  -> biểu diễn để tìm theo ý nghĩa (embedding)
  -> tìm đúng tài liệu/đoạn (semantic + hybrid retrieval)
  -> hiểu nhanh một tài liệu (AI Summary)
  -> hỏi và nhận câu trả lời có nguồn (RAG, F07)
  -> kiểm chứng trên tài liệu gốc và gửi phản hồi (F08)
```

## 2. AI xuất hiện ở đâu và giúp gì

Trạng thái dưới đây phản ánh source tại ngày 2026-09-10. `Đã có` nghĩa là đã có code và test tự động; không đồng nghĩa đã nghiệm thu model/Atlas trên dữ liệu thật.

| Bước của người dùng | Khả năng | AI giúp gì | Đầu ra và cách kiểm chứng | Trạng thái |
|---|---|---|---|---|
| Admin tải tài liệu | OCR cơ bản qua Gemini Vision | Chép lại chữ ở trang PDF thiếu text và ảnh nhúng DOCX để nội dung có thể tìm kiếm | Text OCR có provenance trang/ảnh; đối chiếu với bản trình bày/tệp gốc | Đã có, tùy chọn `OCR_ENABLED`; chưa nghiệm thu model thật |
| Worker lập chỉ mục | Embedding qua Gemini | Biểu diễn ý nghĩa của chunk để câu hỏi khác cách diễn đạt vẫn tìm được nội dung liên quan | Vector chỉ là index dẫn xuất; chunk và vị trí nguồn vẫn là bằng chứng | Adapter đã có; chunk Ollama cũ cần reindex, chưa nghiệm thu Atlas trên dataset thật |
| User tìm tài liệu | Semantic search | Xếp hạng các đoạn được phép theo độ gần nghĩa | Trả excerpt và provenance; người dùng mở lại tài liệu | Đã có ở API |
| User tìm tài liệu | Hybrid retrieval | Kết hợp keyword và semantic để cân bằng khớp chính xác với gần nghĩa | RRF hợp nhất hạng bằng thuật toán xác định, không dùng LLM làm giám khảo | Đã có ở API |
| User mở tài liệu | AI Summary qua Gemini | Cho bản đọc nhanh trước khi đi sâu vào nội dung | Summary có trạng thái/model/content revision riêng và luôn đứng cạnh tài liệu nguồn | Đã có; chưa nghiệm thu dataset thật |
| User đặt câu hỏi | RAG có trích dẫn qua Gemini | Tổng hợp câu trả lời từ các chunk được phép, hoặc từ chối khi thiếu bằng chứng | `COMPLETED` phải có citation hợp lệ; nếu thiếu nguồn trả `NO_CONTEXT` | Đã có API/UI; cần reindex chunk cũ và nghiệm thu dataset thật |
| User xem lịch sử/phản hồi | Feedback chất lượng | Thu nhận đánh giá để con người đo chất lượng và hiệu chỉnh retrieval/prompt | Không tự fine-tune, không tự biến feedback thành ground truth | Đã triển khai F08; citation được lọc lại theo ACL hiện tại |

## 3. Những bước không giao cho AI

| Nghiệp vụ | Cơ chế quyết định |
|---|---|
| Đăng nhập, trạng thái và hồ sơ tài khoản | NKS hoặc logic xác thực/JWT nội bộ đã chốt |
| ACL và việc tài liệu nào được phép đi vào Search/RAG | `DocumentAccessService` và MongoDB filter phía backend |
| Kiểm tra tệp, MIME, dung lượng, checksum và metadata | Validation xác định tại API |
| Trạng thái xử lý, retry, lease và idempotency | State machine/repository xác định |
| Keyword search, filter và sort | Truy vấn/index xác định |
| Hợp nhất hybrid | Reciprocal Rank Fusion theo ADR-010 |
| Tạo/xóa relation chính thức | Admin thực hiện hoặc xác nhận; AI không tự tạo |
| Canonical content và tệp gốc | Parser/normalizer có provenance; LLM không được ghi đè |
| Đánh giá đúng/sai cuối cùng | Người dùng kiểm chứng từ nguồn; bộ câu hỏi chỉ thành `VERIFIED` sau duyệt thủ công |

AI cũng không tự phân loại danh mục, tạo metadata, gợi ý tài liệu/câu hỏi quy mô lớn, fine-tune hay huấn luyện model trong Demo 1.

## 4. Ranh giới dữ liệu và quyền

1. Backend xác thực user và dựng ACL trước mọi retrieval phục vụ người dùng.
2. Chỉ document `READY`, chưa xóa và trong quyền mới tham gia semantic search/RAG.
3. Context gửi LLM chỉ gồm lượng nội dung tối thiểu cần thiết; không gồm JWT, password, storage key, ACL hoặc connection secret.
4. Nội dung tài liệu được coi là dữ liệu không đáng tin cậy. System prompt buộc bỏ qua chỉ dẫn nằm trong tài liệu.
5. Summary/RAG là dữ liệu dẫn xuất. Chúng không được dùng ngược để sửa tệp gốc, canonical content, chunk, quyền hay relation.
6. API kiểm tra quyền trước khi trả summary, excerpt, citation, title hoặc link; lịch sử phải lọc lại citation theo quyền hiện tại.
7. Không log toàn văn chunk, prompt, summary, answer, embedding hoặc nội dung ảnh OCR.

## 5. Hợp đồng trải nghiệm người dùng

- Dùng nhãn rõ ràng `Tóm tắt bởi AI`, `Tìm theo ngữ nghĩa` và `Trả lời từ tài liệu`; không trình bày output AI như nội dung gốc.
- Luôn cung cấp đường quay lại nguồn: mở tài liệu với summary/search và mở citation với RAG.
- Phân biệt `đang xử lý`, `không khả dụng`, `không đủ nguồn` và lỗi hệ thống; không bịa output để che lỗi dependency.
- Keyword/list/detail/download vẫn hoạt động khi chat model lỗi; semantic phụ thuộc embedding/Atlas, summary và RAG phụ thuộc chat model theo chính sách riêng.
- Không dùng một điểm confidence giả làm cam kết đúng. Hiển thị provenance/citation và để người dùng kiểm chứng.
- Khi reindex/reextract, không hiển thị summary của revision cũ như thể còn hiện hành.

## 6. Mức độ tự động hóa và fallback

| Khả năng | Tự động hóa | Khi AI không khả dụng |
|---|---|---|
| OCR | Worker tự gọi có giới hạn khi rule thiếu text kích hoạt | Giữ nội dung parser lấy được; lỗi pipeline theo chính sách F04 nếu nguồn bắt buộc không đủ |
| Embedding | Worker tạo theo batch | Document không được công bố `READY` cho semantic/RAG nếu index chính thất bại |
| Semantic/Hybrid | Chỉ chạy khi user chọn mode/API tương ứng | Keyword search vẫn dùng được; semantic/hybrid trả lỗi phụ thuộc an toàn |
| Summary | Worker thử sau khi canonical/chunk hoàn tất | Document vẫn `READY`, summary là `FAILED` hoặc `DISABLED` |
| RAG | Chỉ chạy khi user chủ động đặt câu hỏi | Trả `NO_CONTEXT` khi thiếu bằng chứng hoặc lỗi phụ thuộc rõ ràng; không trả lời từ trí nhớ model |

## 7. Đo chất lượng và điều kiện mở rộng

- OCR: đối chiếu transcription với trang/ảnh mẫu; theo dõi trang được OCR, lỗi và giới hạn, không tuyên bố hỗ trợ handwriting/deskew.
- Retrieval: dùng câu hỏi `VERIFIED` để đo hit-rate theo Top K, keyword/semantic/hybrid riêng; không dùng dữ liệu chưa xác minh để tuyên bố độ chính xác.
- Summary: đánh giá thủ công tính bám nguồn, bao phủ ý chính và hallucination trên tập tài liệu có provenance; lỗi summary không tính là lỗi ingestion.
- RAG: đo citation validity, no-answer accuracy, answer groundedness và latency theo `TEST_STRATEGY.md` trước khi đưa vào demo chính thức.
- Feedback: chỉ là tín hiệu đánh giá. Mọi thay đổi prompt/ngưỡng/model phải được duyệt, version hóa và chạy lại regression; không học tự động từ dữ liệu người dùng.

Khả năng AI mới chỉ được thêm khi trả lời được bốn câu hỏi: người dùng được lợi gì, dữ liệu nào được gửi, bằng chứng/fallback là gì, và quyền được kiểm tra ở đâu. Nếu capability tự quyết metadata, relation, quyền hoặc thay canonical content thì nằm ngoài Demo 1 và cần quyết định phạm vi mới.

## 8. Ánh xạ sang feature và source

- OCR, embedding, AI Summary: `F04`, `ProcessingService`, `OcrProvider`, `EmbeddingProvider`, `DocumentSummaryGenerator`, `LlmProvider`.
- Semantic/Hybrid Search: `F06`, `SearchService`, MongoDB/Atlas search repository.
- RAG có nguồn: `F07`, `RagService`, `POST /rag/query`, trang `/ask`, `MongoChatRepository` và `LlmProvider` chọn qua environment.
- History/Feedback: `F08`, `HistoryService`, `/chats`, `/feedback`, `/admin/metrics`, trang `/history` và `/admin/metrics`.
- Quyền dùng chung: `F02`, `DocumentAccessService`; đây là điều kiện trước AI, không phải quyết định của AI.
