# F08 — Lịch sử, phản hồi và số liệu

## Đánh giá trên Dashboard — 2026-12-15

Dashboard hiển thị số lượt đánh giá hữu ích và chưa hữu ích dưới dạng thống kê tổng hợp. Đã gỡ danh sách “Phản hồi chưa chính xác”, bộ lọc lý do và thao tác đánh dấu đã xem khỏi Dashboard. Các API quản lý phản hồi và dữ liệu đánh giá đang lưu giữ nguyên.

Yêu cầu mới nhất 2026-12-03 (ADR-048): Admin có thể gửi/cập nhật đánh giá cho lượt hỏi của chính mình như User. Bỏ chặn role tổng quát, giữ kiểm tra chat.user_id và trả404 cho người khác. Giao diện cả hai vai trò có feedback ở lịch sử và ngay sau câu trả lời mới, gồm Hữu ích/Chưa chính xác/reason/comment và trạng thái đang lưu. Không mở quyền đánh giá thay người khác, không đổi collection/API body hoặc dùng feedback làm dữ liệu huấn luyện.

Ngày 2026-11-24, thanh lịch sử Hỏi đáp hiển thị một mục cho mỗi `session_id` của tài khoản hiện tại. GET `/chat-sessions` gom các lượt còn TTL trước phân trang và dùng câu hỏi đầu tiên còn lưu làm tiêu đề. Hỏi tiếp cập nhật số lượt và thời gian của mục đó. Khi mở lại, giao diện tải các lượt cùng phiên qua GET `/chats?session_id=...`, hiển thị theo thứ tự thời gian và cho tải thêm các lượt cũ. Gửi tiếp giữ transcript đang mở. Hỏi mới tạo phiên mới từ lần gửi đầu tiên. Client cấp session ID trước POST để lỗi/thử lại không tự tách phiên. Mỗi lượt vẫn lưu riêng cho context, kiểm tra nguồn và feedback.

## 1. Mục tiêu

Cho người dùng xem lại lượt hỏi của mình, đánh giá câu trả lời và cung cấp số liệu tối thiểu cho Admin mà không biến lịch sử thành cách vượt quyền tài liệu.

## 2. Phụ thuộc

F07. Dùng collections `chats`, `feedback`, `audit_logs` và API `/chats`, `/feedback`, `/admin/metrics`.

## 3. Lịch sử chat

- `GET /chats`: mỗi tài khoản, kể cả Admin, chỉ thấy record `user_id` của chính mình. Tham số `user_id` luôn trả 403.
- `GET /chats/{chatId}`: chỉ owner được xem; lượt của người khác trả 404 theo chính sách chống lộ.
- Lịch sử cá nhân nằm trực tiếp trong workspace Hỏi đáp: Admin mở `/admin/ask`, User mở `/ask`. `/admin/history` và `/history` chỉ redirect để giữ tương thích bookmark cũ. Hai vai trò dùng cùng giao diện danh sách/chi tiết, nhưng Admin không có nút gửi feedback thay người dùng. Citation của Admin mở trang quản trị tài liệu. Lượt xem lịch sử của Admin được audit.
- Session chỉ dùng nhóm lượt hỏi; Demo 1 không tự gửi toàn bộ lịch sử vào LLM.
- Lưu question, answer/status, retrieved chunk IDs, citation snapshot, model/config fingerprint, latency và timestamp.
- Không lưu JWT, prompt system, storage path hoặc embedding.

Khi đọc lịch sử, backend lọc lại citations theo quyền hiện tại. Sau rà soát ngày 2026-10-10, nếu bất kỳ nguồn của câu trả lời mất quyền hoặc không còn READY, response giữ câu hỏi của owner nhưng thay answer bằng thông báo không còn khả dụng, đồng thời ẩn citation/excerpt/tài liệu ngoài quyền. `answer_document_ids` của lượt mới bao gồm cả nguồn không được mô hình trích dẫn; lượt cũ tái dựng nguồn từ citations và retrieved_chunk_ids bằng projection document_id, không đọc nội dung chunk. Không tái dựng đủ nguồn thì ẩn answer. UI ghi nguồn không còn khả dụng. Không gửi answer lịch sử trở lại LLM để suy đoán quyền hoặc nội dung.

## 4. Phản hồi

- `POST /feedback` tạo hoặc cập nhật một feedback hiện hành cho cặp `user_id + chat_id`.
- User chỉ phản hồi chat của mình; Admin không phản hồi thay User.
- Rating: `HELPFUL` hoặc `NOT_HELPFUL`.
- Với `NOT_HELPFUL`, yêu cầu reason; `OTHER` nên có comment sau trim.
- Comment tối đa theo OpenAPI, được escape khi render và không dùng trực tiếp làm prompt huấn luyện.
- Upsert phải chống race bằng unique index.

## 5. Số liệu Admin

`GET /admin/metrics` tối thiểu trả:

- số tài liệu theo trạng thái;
- tổng user;
- tổng truy vấn;
- số feedback helpful/not helpful.

Theo yêu cầu ngày 2026-10-22, trang Số liệu đổi tên Dashboard và đứng đầu menu quản trị; giữ URL `/admin/metrics` để tương thích. Dashboard có tổng tài liệu, tài liệu READY, tài khoản, lượt hỏi, phản hồi và hai biểu đồ trạng thái/đánh giá.

API bổ sung `document_readership`: khoảng thời gian chọn bằng query `days=7|30|365`, mặc định 30 ngày, tính lùi từ thời điểm server; 1 năm là 365 ngày gần nhất. Trả số tài khoản đọc khác nhau, số tài liệu được đọc và Top 10 tài liệu theo số tài khoản xem khác nhau. Query khác allowlist, lặp tham số hoặc thêm field lạ bị từ chối 400. Dữ liệu lấy từ `recently_opened_documents`, chỉ join tài liệu hiện READY và chưa soft-delete trước khi thống kê/xếp hạng; tài liệu thiếu hoặc đã xóa không tham gia. Tính một người một lần mỗi tài liệu, kể cả mở lại; tổng người đọc toàn hệ thống khử trùng lặp giữa các tài liệu. Đồng hạng sắp lần mở gần nhất giảm dần, sau đó document ID tăng dần. Tổng tài liệu/tài khoản/hỏi đáp/phản hồi và hai biểu đồ không lọc theo khoảng thời gian này.

Dropdown 7 ngày/30 ngày/1 năm và nút chữ Làm mới nằm cạnh nhau ở góc phải tiêu đề bảng tài liệu được xem nhiều nhất. Khi đang tải, nút hiển thị Đang tải… và bị vô hiệu. Chọn khoảng tự tải lại; nút làm mới giữ khoảng hiện tại. Hủy request cũ khi đổi khoảng và không hiển thị số liệu khác khoảng dưới nhãn mới. Bộ chọn/nút vẫn xuất hiện khi chưa có dữ liệu hoặc lỗi để thử lại; vùng bấm 44px, nhãn truy cập bàn phím và bố cục thích ứng điện thoại.

Mỗi hàng chỉ gồm document ID, title, document_code nullable, file_type, viewer_count và last_opened_at ISO. Không trả danh tính người đọc, ACL, nội dung, storage key hoặc lịch sử từng người. Endpoint vẫn chỉ Admin; không có thống kê trong workspace User/public. Chưa đo tổng lượt mở lặp lại hoặc lượt xem ẩn danh qua link chia sẻ, UI ghi rõ đây là người xem nội bộ khác nhau. Không thêm collection/snapshot hoặc hệ thống phân tích chuyên sâu. Khi chưa có dữ liệu, trả mảng rỗng và các tổng bằng 0; UI có trạng thái tải/lỗi/thử lại, làm mới và bảng cuộn ngang trên màn hình nhỏ.

## 6. Quyền riêng tư và lưu giữ

- Lịch sử là dữ liệu cá nhân; chỉ chủ sở hữu được đọc, kể cả khi tài khoản khác là Admin.
- Log Admin xem lịch sử của chính mình phải có actor, target, thời gian, request ID.
- Chính sách retention phải cấu hình/ghi trong HANDOFF trước production; Demo không đồng nghĩa lưu vô hạn.
- Không dùng feedback để fine-tune tự động. Mọi tập đánh giá trích xuất từ feedback phải khử định danh và duyệt thủ công.

## 7. Kiểm thử bắt buộc

- User list/detail lịch sử của mình; không đọc của người khác.
- Admin chỉ đọc được lịch sử của chính mình, không đọc được của User khác; audit sinh đúng.
- Citation bị ẩn sau khi quyền document bị thu hồi.
- Feedback create/update, duplicate concurrency, chat không tồn tại, chat người khác và validation reason/comment.
- Metrics role User nhận 403; count bỏ deleted và phản ánh trạng thái fixture.
- Phân trang ổn định theo `created_at + _id`.

## 8. Tiêu chí hoàn thành

- UI có danh sách lịch sử, chi tiết citation còn quyền và hai lựa chọn đánh giá.
- Không có API xóa lịch sử trong Demo 1 nếu OpenAPI chưa định nghĩa; nhu cầu này phải thành feature/ADR mới.
- Metrics không làm lộ nội dung câu hỏi/tài liệu hoặc danh tính người đọc; chỉ trả metadata tài liệu cho Admin cùng số người xem tổng hợp.
- Quality gate và test quyền đều đạt.
## Đánh giá trực tiếp trong câu trả lời — 2026-12-06

Mỗi bubble assistant có toolbar thích/không thích ngay dưới nội dung và nguồn, gồm cả lượt mới và lịch sử USER/ADMIN. Bỏ nút Đánh giá câu trả lời và khối đánh giá chung ở cuối hội thoại. Thích gửi HELPFUL ngay; không thích mở form reason/comment gọn trong chính bubble, OTHER bắt buộc ghi chú. Hủy/Escape đóng form; trạng thái đang gửi/đã lưu/lỗi nằm cùng câu trả lời. Icon có label/title/aria-pressed, form có label/aria-controls, vùng chạm44px và theme tokens.

State feedback và khóa gửi trùng riêng theo chat_id, không setSelected/context/session của parent khi đánh giá. POST /feedback, owner checks, upsert và validation backend giữ nguyên; không API/model/dependency mới. Không cho đánh giá placeholder FAILED hoặc lịch sử đã che vì nguồn mất quyền. Trạng thái icon là kết quả lưu trong phiên hiển thị; API lịch sử hiện chưa trả đánh giá cá nhân để phục hồi icon sau reload (dữ liệu feedback vẫn lưu backend như cũ).
