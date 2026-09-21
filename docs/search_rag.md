# Module: Tìm kiếm, RAG, lịch sử và phản hồi

Tài liệu tổng quan này ánh xạ tới F06, F07 và F08; mỗi feature phải triển khai riêng.

## F06 — Tìm kiếm

- Keyword, semantic và hybrid search.
- Lọc metadata, trạng thái READY và quyền trước xếp hạng.
- Trả title, document code, excerpt, score và nguồn có thể mở.

## F07 — RAG

- Candidate K và Top K cấu hình được, không hard-code Top 5.
- Ollama qua adapter; prompt chỉ sử dụng context đã lọc quyền.
- Trả citation gồm document, version, page/location và excerpt.
- Không đủ context thì `NO_CONTEXT`; không suy đoán.

## F08 — Lịch sử và phản hồi

- Lưu câu hỏi, câu trả lời, retrieved chunks, citations, model/config và latency.
- Mỗi tài khoản, kể cả Admin, chỉ xem lịch sử của chính mình; lượt xem của Admin có audit.
- Một feedback hiện hành cho mỗi user/chat.

Ví dụ câu hỏi demo phải bám dữ liệu đã nạp, như quy trình tuyển sinh, kỷ luật sinh viên hoặc tổ chức hội thảo; không dùng ví dụ pháp luật không có trong corpus.
