# F02 — Phòng ban, danh mục và quyền tài liệu

## 1. Mục tiêu


Tạo nguồn dữ liệu phòng ban/danh mục và một `DocumentAccessService` duy nhất để mọi API, tìm kiếm và RAG áp dụng cùng quy tắc quyền.

## 2. Phụ thuộc

F01. Dùng `departments`, `categories` và các trường quyền của `documents` trong `DATA_MODEL.md`.

## 3. Phạm vi API

- `GET|POST /departments`, `GET|PATCH /departments/{departmentId}`.
- `GET|POST /categories`, `GET|PATCH /categories/{categoryId}`.
- Chỉ Admin được tạo/cập nhật; User đã xác thực được đọc danh sách active dùng làm bộ lọc.

## 4. Quy tắc quyền chuẩn

| Mức | Admin | User |
|---|---|---|
| `PUBLIC` | Cho phép | Cho phép nếu tài khoản active |
| `DEPARTMENT` | Cho phép | Chỉ khi `user.department_id = document.department_id` |
| `RESTRICTED` | Cho phép | Khi `user._id` thuộc `allowed_user_ids` hoặc `user.department_id` thuộc `allowed_department_ids` |

`DocumentAccessService` phải cung cấp cùng một nguồn logic cho:

- `canReadDocument(user, document)`;
- `assertCanReadDocument(user, document)`;
- `buildReadableDocumentFilter(user)` để chèn ngay vào truy vấn MongoDB;
- `assertCanManageDocument(user, document)` — Demo 1 chỉ Admin quản lý tài liệu;
- `sanitizeRelationTargets` hoặc truy vấn tương đương để không lộ tài liệu liên quan ngoài quyền.

Không viết lại điều kiện quyền riêng lẻ trong controller, search hoặc RAG.

Ngoài ACL trong bảng, `USER` chỉ tiêu thụ tài liệu `READY` và chưa xóa. `ADMIN` được quản trị `PENDING/PROCESSING/FAILED/READY`. Access service/query builder phải nhận đúng ngữ cảnh `CONSUME` hoặc `MANAGE`; không dùng filter quản trị cho endpoint User.

## 5. Quy tắc dữ liệu

- Mã phòng ban và mã danh mục uppercase, trim, unique và không tái sử dụng khi bản ghi đã chuyển `INACTIVE`.
- `parent_id` nếu có phải tồn tại, khác chính nó và không tạo chu trình phòng ban.
- Không deactive phòng ban khi còn User active hoặc tài liệu đang sở hữu, trừ khi đã chuyển dữ liệu.
- Danh mục là taxonomy nghiệp vụ, không phải quyền; đổi danh mục không tự đổi access level.
- User chỉ nhận phòng ban/danh mục `ACTIVE`; Admin có thể xem inactive để quản trị. Không gán mới User/tài liệu vào bản ghi inactive.
- `RESTRICTED` phải có ít nhất một department hoặc user được phép.
- ID trong allowlist phải tồn tại; loại trùng trước khi lưu.
- Tài liệu đã soft-delete không được đọc dù biểu thức quyền đúng.

## 6. Chống rò rỉ

- Với tài liệu không có quyền, endpoint detail/download/relation trả 404 theo chính sách để không xác nhận sự tồn tại.
- List trả tổng số sau khi lọc quyền, không phải tổng hệ thống.
- Autocomplete, facet, category count và relation count cũng phải dựa trên tập được quyền.
- Không lấy toàn bộ ứng viên rồi lọc trong memory; quyền phải nằm trong query database trước retrieval/ranking.

## 7. Kiểm thử bắt buộc

- Truth table cho ba access level, hai role, cùng/khác phòng ban và allowlist user/department.
- Admin CRUD phòng ban/danh mục; User chỉ đọc.
- Trùng mã; tham chiếu không tồn tại; deactive phòng ban đang dùng.
- List/count không lộ tài liệu ngoài quyền.
- Detail, download và relation dùng đúng một access service.
- User bị khóa không được coi là có quyền dù nằm trong allowlist.

## 8. Tiêu chí hoàn thành

- Không còn logic quyền tài liệu phân tán ngoài access service/query builder.
- Query filter có integration test trên MongoDB tương thích production.
- OpenAPI/Data Model được cập nhật nếu implementation buộc phải đổi hợp đồng; không tự đổi trước khi ghi ADR.
- UI không hiển thị thao tác Admin cho User nhưng backend vẫn kiểm tra độc lập.
