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
- Xem danh sách, chi tiết và bản trình bày PDF bằng PDF.js; PDF dùng tệp gốc, DOC/DOCX/XLS/XLSX dùng PDF rendition do LibreOffice headless tạo sau khi kiểm tra quyền. Tệp gốc vẫn có thể tải xuống, cập nhật metadata, xóa và xử lý lại.
- Admin chỉnh sửa bản văn bản có cấu trúc dùng cho trình xem web theo kiểu soạn thảo trực tiếp (đoạn, tiêu đề, danh sách, bảng và định dạng cơ bản); thao tác này không sửa tệp gốc và không phải workflow soạn thảo/phê duyệt.
- Trạng thái xử lý: `PENDING`, `PROCESSING`, `READY`, `FAILED`.

### 1.3 Liên kết tài liệu cấp 1

- Admin tạo/xóa quan hệ `REFERENCES`, `ATTACHMENT`, `REPLACES`, `RELATED` tới một tài liệu nội bộ hoặc một URL tài liệu công khai trên Internet.
- Quan hệ áp dụng cho toàn tài liệu, không chứa anchor tới trang, đoạn hoặc câu.
- User chỉ thấy tài liệu nội bộ liên quan khi có quyền với tài liệu đích; relation URL ngoài không làm lộ metadata của tài liệu nội bộ khác.

### 1.4 Xử lý và tìm kiếm

- Trích xuất văn bản và giữ trang/tiêu đề/vị trí nguồn khi có thể.
- OCR cơ bản bằng model ảnh Ollama cho trang PDF không có đủ text và ảnh nhúng DOCX; ảnh chỉ được tải qua API đã kiểm tra quyền tài liệu.
- Chuẩn hóa Unicode và khoảng trắng ở mức tối thiểu; không viết lại nội dung.
- Chia đoạn có overlap; tạo embedding bằng Ollama.
- Lưu chunk và embedding trong MongoDB Atlas; dùng Atlas Vector Search.
- Tìm kiếm từ khóa, ngữ nghĩa và kết hợp; lọc theo metadata và quyền.
- Sau xử lý, tạo AI Summary ngắn từ canonical semantic content như dữ liệu dẫn xuất; lỗi summary không chặn tài liệu đạt `READY`.

### 1.5 RAG

- Cấu hình Top K, giới hạn ngữ cảnh và timeout bằng biến môi trường.
- Ollama chỉ nhận các chunk đã qua kiểm tra quyền.
- Câu trả lời có trích dẫn tên tài liệu, mã, phiên bản và trang/vị trí khi có.
- Nếu không đủ nguồn, hệ thống trả thông báo không đủ thông tin thay vì suy đoán.

### 1.6 Theo dõi

- Lưu lịch sử câu hỏi, câu trả lời, chunk được dùng, trích dẫn và thời gian xử lý.
- Vote hữu ích/chưa chính xác; lý do bắt buộc khi đánh giá chưa chính xác.
- Admin xem số tài liệu theo trạng thái, lượt hỏi và phản hồi cơ bản.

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
