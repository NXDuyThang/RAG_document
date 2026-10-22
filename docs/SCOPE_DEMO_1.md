# Phạm vi Demo 1

## 1. Trong phạm vi

### 1.1 Tài khoản và quyền

- Admin tạo, cập nhật, khóa và mở khóa tài khoản.
- Đăng nhập bằng username/password và xác thực API bằng JWT.
- Vai trò `ADMIN`, `USER`; người dùng thuộc một phòng ban.
- Tài liệu có phạm vi `PUBLIC`, `DEPARTMENT` hoặc `RESTRICTED`.

### 1.2 Quản lý tài liệu

- Nhận PDF có lớp văn bản hoặc trang scan, DOCX, DOC, XLS và XLSX.
- Kiểm tra quyền tải lên, phần mở rộng, MIME, dung lượng và metadata bắt buộc.
- Lưu tệp gốc trong vùng không public; lưu checksum, phiên bản và trạng thái.
- Theo F03.2 và kế hoạch public/share được yêu cầu ngày 2026-10-06, tài khoản có quyền đọc có thể phát hành URL public read-only cho document READY; creator quản lý link của mình, Admin quản lý mọi link. Grant xem/tải bản gốc và nghe/tải Audio tách riêng. Relation target chỉ trả metadata khi target có share public còn hiệu lực; target private được làm mờ. Không đổi nghĩa access level PUBLIC nội bộ.
- Theo xác nhận mới ngày 2026-10-06, mỗi tài liệu có Audio Version do ADMIN tạo/tạo lại/xóa bằng Piper trên máy chủ hoặc ElevenLabs theo giọng được chọn. Lưu playlist âm thanh vào private storage và metadata/revision/status trong MongoDB; USER nghe ACL, public chỉ nghe bản READY hiện tại theo grant. Play chỉ phát file đã lưu. Theo ADR-030, tạo lại giữ các bản cũ cho đến khi Admin xóa; nội bộ chọn nghe lịch sử, public phát bản READY mới nhất hợp lệ. Không thêm role Manager, huấn luyện giọng hoặc Audio tóm tắt. Chi tiết ở `docs/features/F03-document-audio.md`, ADR-029.
- Xem danh sách, chi tiết và bản trình bày PDF bằng PDF.js; PDF dùng tệp gốc, DOC/DOCX/XLS/XLSX dùng PDF rendition do LibreOffice headless tạo sau khi kiểm tra quyền. Tệp gốc vẫn có thể tải xuống, cập nhật metadata, xóa và xử lý lại.
- Admin chỉnh sửa bản văn bản có cấu trúc dùng cho trình xem web theo kiểu soạn thảo trực tiếp (đoạn, tiêu đề, danh sách, bảng và định dạng cơ bản); thao tác này không sửa tệp gốc và không phải workflow soạn thảo/phê duyệt.
- Trạng thái xử lý: `PENDING`, `PROCESSING`, `READY`, `FAILED`.

### 1.3 Liên kết tài liệu cấp 1

- Admin tạo/xóa quan hệ `REFERENCES`, `ATTACHMENT`, `REPLACES`, `RELATED` tới một tài liệu nội bộ hoặc một URL tài liệu công khai trên Internet.
- Quan hệ áp dụng cho toàn tài liệu, không chứa anchor tới trang, đoạn hoặc câu.
- User chỉ thấy tài liệu nội bộ liên quan khi có quyền với tài liệu đích; relation URL ngoài không làm lộ metadata của tài liệu nội bộ khác.

### 1.4 Xử lý và tìm kiếm

- Trích xuất văn bản và giữ trang/tiêu đề/vị trí nguồn khi có thể.
- OCR cơ bản bằng Gemini Vision cho trang PDF không có đủ text và ảnh nhúng DOCX khi bật; ảnh chỉ được tải qua API đã kiểm tra quyền tài liệu.
- Chuẩn hóa Unicode và khoảng trắng ở mức tối thiểu; không viết lại nội dung.
- Chia đoạn có overlap; tạo embedding bằng Gemini qua `EmbeddingProvider`.
- Lưu chunk và embedding trong MongoDB Atlas; dùng Atlas Vector Search.
- Tìm kiếm từ khóa, ngữ nghĩa và kết hợp; lọc theo metadata và quyền.
- Sau xử lý, tạo AI Summary ngắn từ canonical semantic content như dữ liệu dẫn xuất; lỗi summary không chặn tài liệu đạt `READY`.

### 1.5 RAG

- Rà soát ngày 2026-10-10: phân biệt danh mục hệ thống (loại/phòng ban) với metadata tài liệu và nội dung RAG; hỗ trợ tên/mã, filter loại/phòng ban/người đăng/định dạng, phiên bản, câu hỏi hỗn hợp và tham chiếu một tài liệu rõ ràng từ lượt cũ cùng owner/session. `context_chat_id` cho lượt lịch sử được chọn; không gửi toàn bộ hội thoại vào LLM. Toàn bộ nguồn vào answer được kiểm tra lại quyền, kể cả nguồn không được trích dẫn; lịch sử thay answer bằng thông báo khi nguồn mất quyền. Không có hành động quản trị từ chat.
- Đính chính cùng ngày 2026-10-10: hỏi số lượng/danh sách loại tài liệu của hệ thống đọc danh mục categories, kể cả loại chưa có tài liệu; quyền đọc giống API categories (USER ACTIVE, ADMIN toàn bộ). Không phụ thuộc trạng thái READY của documents. Phân biệt với hỏi số tài liệu thuộc một loại.
- Theo yêu cầu ngày 2026-10-10, hỏi đáp ưu tiên dữ liệu quản lý trong database cho loại tài liệu, phòng ban và người đăng; trả trực tiếp, có lọc quyền và kiểm tra lại, trước nhánh RAG nội dung. Hỗ trợ tên/mã tài liệu, filter, liệt kê và đếm; không suy đoán metadata thiếu. Chỉ dùng tài liệu READY trong phạm vi hiện tại.
- Cấu hình Top K, giới hạn ngữ cảnh và timeout bằng biến môi trường.
- Gemini chỉ nhận các chunk đã qua kiểm tra quyền; cả embedding truy vấn và chat generation đều dùng Gemini. Chunk cũ phải được reindex bằng cùng model trước khi truy hồi vector.
- Câu trả lời có trích dẫn tên tài liệu, mã, phiên bản và trang/vị trí khi có.
- Nếu không đủ nguồn, hệ thống trả thông báo không đủ thông tin thay vì suy đoán.
- Chatbox có thể đếm/liệt kê tài liệu `READY` người hỏi được xem từ metadata đã lọc quyền; đây là kết quả danh mục, không phải câu trả lời nội dung RAG. Câu hỏi mẫu trong giao diện là chuỗi tĩnh, không do AI tự gợi ý.

### 1.6 Theo dõi

- Lưu lịch sử câu hỏi, câu trả lời, chunk được dùng, trích dẫn và thời gian xử lý.
- Vote hữu ích/chưa chính xác; lý do bắt buộc khi đánh giá chưa chính xác.
- Admin xem số tài liệu theo trạng thái, lượt hỏi và phản hồi cơ bản.
- Theo yêu cầu ngày 2026-10-22, nâng trang Số liệu thành Dashboard đứng đầu menu quản trị, bổ sung Top 10 tài liệu READY chưa xóa được nhiều tài khoản nội bộ xem nhất từ lịch sử mở hiện có, chọn 7 ngày/30 ngày/1 năm (365 ngày), mặc định 30 ngày; thống kê người đọc khác nhau, không đo tổng lượt mở lặp lại hoặc lượt xem ẩn danh. Đây là thống kê cơ bản, không mở rộng sang phân tích chuyên sâu.

## 2. Ngoài phạm vi

- Đăng ký tài khoản công khai, quên mật khẩu, social login hoặc SSO.
- Liên kết đến điều khoản/câu/đoạn được chọn trong trình xem tài liệu.
- Tự nhận diện văn bản được viện dẫn và tự tạo liên kết chính thức.
- Thu thập, tải về, lập chỉ mục hoặc xác minh tự động nội dung từ URL ngoài.
- OCR nâng cao (tiền xử lý ảnh, deskew, handwriting, confidence theo ký tự), nhận dạng bảng phức tạp hoặc ảnh chất lượng thấp.
- Fine-tuning embedding/LLM hoặc huấn luyện mô hình từ đầu.
- AI tự phân loại danh mục, trích xuất từ khóa, tạo mô tả, gợi ý tài liệu/câu hỏi hoặc tự lưu metadata đề xuất.
- Workflow soạn thảo, phê duyệt và ban hành tài liệu.
- Thông báo thời gian thực, ứng dụng di động và dashboard phân tích nâng cao.

## 3. Dữ liệu demo

- 25 tài liệu công khai từ Hệ thống quản lý văn bản Đại học Hàng hải Việt Nam.
- Tệp `.doc` và `.xlsx` được hệ thống xử lý trực tiếp.
- 4 phòng ban, 6 tài khoản test và tối thiểu 15 quan hệ đã được kiểm chứng.
- Câu hỏi đánh giá chỉ được chuyển sang trạng thái `VERIFIED` sau khi đối chiếu nội dung thực tế.

## 4. Điều kiện nghiệm thu phạm vi

Demo 1 chỉ được xem là hoàn thành khi người không có quyền không thể phát hiện tài liệu qua mọi API, search, relation, RAG và trích dẫn; đồng thời ba luồng demo trong `docs/DEMO_DATASET.md` chạy lại được từ dữ liệu seed.

Vai trò, trạng thái triển khai và ranh giới của từng capability AI được định nghĩa tại `docs/AI_ROLE.md`; tài liệu này không mở rộng các mục ngoài phạm vi nêu trên.

Theo ADR-031 và yêu cầu mới nhất, deployment hiện hành chỉ dùng ElevenLabs cho Audio Version; tắt Piper/VAIS1000 bằng TTS_ENABLED=false. Giữ toàn bộ cơ chế lưu file/lịch sử/nghe/tải/ACL đã triển khai.
