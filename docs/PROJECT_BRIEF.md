# Project Brief

## 1. Tên dự án

Hệ thống quản lý và tra cứu tài liệu nội bộ doanh nghiệp dựa trên RAG.

## 2. Bài toán

Doanh nghiệp thường lưu quy định, quy trình, hướng dẫn, biểu mẫu và chính sách ở nhiều nơi. Người dùng khó tìm đúng tài liệu, đúng phiên bản và đúng phạm vi được phép xem. Hệ thống cần tập trung hóa tài liệu, hỗ trợ liên kết giữa các tài liệu theo cách tổ chức tương tự thư viện pháp luật, đồng thời cung cấp tìm kiếm và hỏi đáp RAG có nguồn kiểm chứng.

## 3. Mục tiêu Demo 1

- Quản lý tài khoản nội bộ, phòng ban, danh mục và quyền tài liệu.
- Tải lên PDF có lớp văn bản hoặc DOCX; giữ nguyên tệp gốc.
- Trích xuất, chuẩn hóa tối thiểu, chia đoạn, tạo embedding và lập chỉ mục.
- Tìm kiếm từ khóa, ngữ nghĩa và kết hợp.
- Tạo liên kết thủ công ở cấp toàn tài liệu và mở tài liệu liên quan.
- Hỏi đáp RAG bằng Ollama, chỉ dựa trên nội dung được phép và có trích dẫn.
- Lưu lịch sử, phản hồi và số liệu quản trị tối thiểu.

## 4. Người dùng

- `ADMIN`: quản lý người dùng, phòng ban, danh mục, tài liệu, quyền, quan hệ và theo dõi xử lý.
- `USER`: tìm kiếm, xem, tải tài liệu được phép; xem tài liệu liên quan; hỏi đáp RAG; xem lịch sử và gửi phản hồi.

## 5. Đầu vào và đầu ra

### Đầu vào

- Tài khoản, phòng ban và danh mục do Admin tạo.
- PDF có lớp văn bản hoặc DOCX cùng mã, tiêu đề, mô tả, phòng ban, danh mục, phiên bản và phạm vi truy cập.
- Quan hệ toàn tài liệu do Admin tạo/xác nhận.
- Từ khóa, bộ lọc tìm kiếm hoặc câu hỏi của User.
- Cấu hình MongoDB Atlas, Ollama, storage và tham số retrieval qua môi trường.

### Đầu ra

- Tài liệu được lưu riêng cùng metadata, checksum và trạng thái xử lý.
- Chunk/embedding có vị trí nguồn để kiểm chứng.
- Danh sách và kết quả search chỉ trong quyền.
- Danh sách tài liệu liên quan có thể mở.
- Câu trả lời RAG hoặc `NO_CONTEXT`, kèm citation hợp lệ.
- Lịch sử, feedback, audit và số liệu quản trị tối thiểu.

## 6. Nguyên tắc sản phẩm

- Backend là điểm kiểm soát trung tâm cho xác thực, validation, quyền và nghiệp vụ.
- Tệp gốc không bị sửa trong quá trình xử lý.
- Tài liệu không đủ quyền không được xuất hiện ở bất kỳ giai đoạn nào của search/RAG.
- Câu trả lời RAG không thay thế tài liệu nguồn và phải cho phép người dùng kiểm chứng.
- AI chỉ hỗ trợ khai thác dữ liệu; không tự phê duyệt nội dung hoặc quan hệ tài liệu.
- Vai trò AI xuyên suốt hành trình, trạng thái triển khai và fallback được chốt tại `AI_ROLE.md`; mọi capability mới phải giữ tài liệu nguồn và quyết định có kiểm soát của backend/con người làm nguồn sự thật.

## 7. Tiêu chí thành công

- Hoàn thành ba kịch bản demo trong `docs/DEMO_DATASET.md`.
- Không có rò rỉ tài liệu qua danh sách, search, relation, chunk, RAG hoặc trích dẫn.
- Có thể nạp lại dữ liệu demo bằng script mà không tạo bản ghi trùng.
- Một AI mới có thể tiếp tục từ `docs/CURRENT_STATE.md` mà không cần đọc toàn bộ repository.
