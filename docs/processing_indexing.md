# Module: Trích xuất, chia đoạn và lập chỉ mục

Tài liệu tổng quan này ánh xạ tới `docs/features/F04-processing-indexing.md`.

## Mục tiêu

Biến PDF text-based hoặc DOCX thành các chunk có nguồn, embedding và trạng thái nhất quán để search/RAG sử dụng.

## Luồng

`PENDING → PROCESSING → READY` hoặc `FAILED`.

Worker trích xuất văn bản, chuẩn hóa tối thiểu, chia đoạn, gọi `EmbeddingProvider` và lưu chunk vào MongoDB Atlas. Tệp gốc không bị sửa.

## Ràng buộc

- Không sửa chính tả, tóm tắt hoặc diễn đạt lại.
- Giữ page/heading/source location khi parser cung cấp được.
- Dùng cùng embedding model cho tài liệu và câu hỏi.
- Retry không tạo chunk trùng.
- Chỉ READY được dùng cho semantic search và RAG.
- Không OCR nâng cao trong Demo 1.

Chi tiết và test nằm trong F04.
