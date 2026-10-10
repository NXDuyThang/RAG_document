# F08 — Lịch sử, phản hồi và số liệu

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

Count tài liệu bỏ bản ghi soft-delete. Endpoint chỉ Admin, có giới hạn khoảng thời gian nếu OpenAPI được mở rộng sau; Demo 1 không xây dashboard phân tích chuyên sâu.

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
- Metrics không làm lộ nội dung câu hỏi/tài liệu.
- Quality gate và test quyền đều đạt.
