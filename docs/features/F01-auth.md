# F01 — Xác thực và quản lý người dùng

## 1. Mục tiêu

Cung cấp đăng nhập JWT và vòng đời tài khoản do Admin quản lý. Hệ thống không có đăng ký công khai.

## 2. Phụ thuộc

F00. Dùng collection `users` và `departments` trong `DATA_MODEL.md`; endpoint theo `API_CONTRACT.yaml`.

## 3. Ca sử dụng

- Người dùng đăng nhập bằng username/password và xem hồ sơ hiện tại.
- Admin liệt kê, tạo, xem, cập nhật và khóa/mở khóa tài khoản.
- Sau khi tài khoản bị khóa, token đã cấp không còn dùng được.
- Mật khẩu ban đầu phải đổi được qua luồng Admin cập nhật hoặc luồng đổi mật khẩu nếu được bổ sung vào hợp đồng sau; Demo 1 không có quên mật khẩu qua email.

## 4. API

- `POST /auth/login`
- `GET /auth/me`
- `GET|POST /users`
- `GET|PATCH /users/{userId}`
- `PATCH /users/{userId}/status`

Không thêm `/register`. Request/response, mã trạng thái và schema phải đúng OpenAPI.

## 5. Quy tắc nghiệp vụ

- Username chuẩn hóa bằng trim và lowercase; unique case-insensitive.
- Password chỉ nhận qua HTTPS ở môi trường triển khai, hash bằng bcrypt; không lưu hoặc log bản rõ.
- JWT access token chứa tối thiểu `sub`, `role`, `token_version`, `iat`, `exp`, `jti`; không chứa password hash.
- Mỗi request có JWT phải tải hoặc kiểm tra snapshot tài khoản để xác nhận `status=ACTIVE` và `token_version` còn đúng.
- Khóa/mở khóa, đổi mật khẩu, đổi role hoặc đổi department tăng `token_version`.
- Không được khóa hoặc hạ role của Admin hoạt động cuối cùng.
- Không trả `password_hash`, `token_version` hoặc dữ liệu secret trong DTO.
- Login sai username và sai password trả cùng một thông báo chung.

## 6. Validation và bảo mật

- Username 3–64 ký tự theo quy tắc trong OpenAPI.
- Password đầu vào 8–128 ký tự; seed/demo vẫn phải dùng biến môi trường.
- Tên hiển thị và email được trim; email nếu có phải đúng định dạng.
- `department_id` phải tồn tại và đang active với User; Admin có thể không thuộc phòng ban theo schema đã chốt.
- Rate limit login theo `.env.example`; audit `LOGIN_SUCCESS`, `LOGIN_FAILED`, `USER_CREATED`, `USER_STATUS_CHANGED` nhưng không ghi password/token.
- Chỉ Admin truy cập `/users*`; `/auth/me` dành cho mọi người đã xác thực.

## 7. Luồng xử lý đăng nhập

1. Validate request.
2. Tìm user bằng username chuẩn hóa.
3. So sánh hash bằng thao tác có thời gian tương đương ngay cả khi không tìm thấy user.
4. Từ chối nếu không hợp lệ hoặc không `ACTIVE`.
5. Ký JWT bằng secret được validate ở F00.
6. Ghi audit tối thiểu và trả DTO người dùng cùng token.

## 8. Kiểm thử bắt buộc

- Login thành công, sai mật khẩu, user không tồn tại, user bị khóa và vượt rate limit.
- `/auth/me` với token hợp lệ, hết hạn, sai chữ ký và sai `token_version`.
- Admin tạo user; trùng username; department không tồn tại; body có field thừa bị từ chối theo chính sách validation.
- User thường gọi `/users` nhận 403.
- Khóa user làm token cũ bị từ chối ở request kế tiếp.
- Không thể khóa hoặc hạ role của Admin cuối cùng.

## 9. Tiêu chí hoàn thành

- API, model, index và audit đúng tài liệu.
- Test không dùng hash/mật khẩu production và không phụ thuộc thứ tự chạy.
- UI có màn hình login, trạng thái lỗi chung và khu quản trị tài khoản tối thiểu.
- Các quality gate trong `AGENTS.md` đều đạt.
