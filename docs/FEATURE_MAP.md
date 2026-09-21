# Feature Map

## Trạng thái hợp lệ

`NOT_STARTED`, `SPEC_READY`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`, `BLOCKED`.

| Mã | Feature | Phụ thuộc | Trạng thái | Tài liệu |
|---|---|---|---|---|
| F00 | Nền tảng dự án | Không | SPEC_READY | `features/F00-foundation.md` |
| F01 | Xác thực và quản lý người dùng | F00 | SPEC_READY | `features/F01-auth.md` |
| F02 | Phòng ban, danh mục và quyền | F01 | DONE | `features/F02-access-control.md` |
| F03 | Quản lý vòng đời tài liệu | F01, F02 | DONE | `features/F03-document-management.md` |
| F03.2 | Public document read-only | F03, F04 | DONE | `features/F03-public-document-share.md` |
| F05 | Liên kết tài liệu cấp 1 | F03 | SPEC_READY | `features/F05-document-relations.md` |
| F04 | Trích xuất, chia đoạn và lập chỉ mục | F03 | BLOCKED | `features/F04-processing-indexing.md` |
| F06 | Tìm kiếm từ khóa/ngữ nghĩa/kết hợp | F04 | SPEC_READY | `features/F06-search.md` |
| F07 | RAG, trích dẫn và Ollama | F06 | SPEC_READY | `features/F07-rag-ollama.md` |
| F08 | Lịch sử, phản hồi và số liệu | F07 | IN_REVIEW | `features/F08-history-feedback.md` |
| F09 | Dữ liệu, seed và kịch bản demo | F03–F08 | SPEC_READY | `features/F09-demo-data.md` |

`AI_ROLE.md` là chính sách sản phẩm xuyên F02/F04/F06/F07/F08, không phải feature runtime độc lập và không thay đổi dependency hoặc trạng thái trong bảng.

## Nguyên tắc chia nhỏ

- Feature dự kiến sửa quá khoảng 8–12 file hoặc gồm nhiều API độc lập phải chia sub-feature.
- Sub-feature dùng mã như `F03.1`, `F03.2`; không thay đổi tiêu chí tổng của feature.
- Không chuyển `DONE` nếu thiếu test quyền hoặc chưa cập nhật tài liệu bàn giao.
