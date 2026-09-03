# F01 — Xác thực và quản lý người dùng

## 1. Mục tiêu

Cung cấp đăng nhập JWT và vòng đời tài khoản do Admin quản lý. Hệ thống không có đăng ký công khai.

## 2. Phụ thuộc

F00. Dùng collection `users` và `departments` trong `DATA_MODEL.md`; endpoint theo `API_CONTRACT.yaml`.

## 3. Ca sử dụng

- Với `ADMIN_AUTH_DRIVER=local`, người dùng đăng nhập bằng username/password nội bộ và xem hồ sơ hiện tại.
- Với `ADMIN_AUTH_DRIVER=nks`, identifier trong `NKS_ADMIN_IDENTIFIER` và `NKS_ADMIN_IDENTIFIERS` được ánh xạ tới tài khoản MongoDB đang `ACTIVE` và có role `ADMIN`, rồi bắt buộc xác thực qua API NKS. Tài khoản `ACTIVE` khác đăng nhập bằng bcrypt hoặc, nếu mật khẩu local không khớp, qua API NKS bằng username/email tương ứng với record MongoDB; hệ thống phát JWT nội bộ cho mọi luồng.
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
- Password chỉ nhận qua HTTPS ở môi trường triển khai và không lưu hoặc log bản rõ. Driver `local` so sánh bcrypt; driver `nks` gửi multipart form-data theo hợp đồng NKS tới endpoint cấu hình. Tại thời điểm kiểm tra 2026-09-03, endpoint hoạt động là `https://account.nks.vn/api/nks/user/login`; đường dẫn `/api/user/login` trong DOCX trả 404.
- JWT access token chứa tối thiểu `sub`, `role`, `token_version`, `iat`, `exp`, `jti`; không chứa password hash.
- Mỗi request có JWT phải tải hoặc kiểm tra snapshot tài khoản để xác nhận `status=ACTIVE` và `token_version` còn đúng.
- Khóa/mở khóa, đổi mật khẩu, đổi role hoặc đổi department tăng `token_version`.
- Không được khóa hoặc hạ role của Admin hoạt động cuối cùng.
- Không trả `password_hash`, `token_version` hoặc dữ liệu secret trong DTO.
- Login response có `account_profile.display_name/avatar_url`; driver NKS lấy từ response upstream, chỉ nhận avatar HTTP(S), còn driver local dùng tên MongoDB và avatar null.
- Login sai username và sai password trả cùng một thông báo chung.

## 6. Validation và bảo mật

- Login identifier nhận username hoặc email, dài 3–254 ký tự và không chứa khoảng trắng. Username dùng khi tạo/quản lý tài khoản vẫn theo quy tắc 3–64 ký tự.
- Password đăng nhập nhận 1–128 ký tự để tương thích credential NKS; password tạo/cập nhật tài khoản nội bộ và seed/demo vẫn phải dài 8–128 ký tự.
- Tên hiển thị và email được trim; email nếu có phải đúng định dạng.
- `department_id` phải tồn tại và đang active với User; Admin có thể không thuộc phòng ban theo schema đã chốt.
- Rate limit login theo `.env.example`; audit `LOGIN_SUCCESS`, `LOGIN_FAILED`, `USER_CREATED`, `USER_STATUS_CHANGED` nhưng không ghi password/token.
- Chỉ Admin truy cập `/users*`; `/auth/me` dành cho mọi người đã xác thực.
- `npm run sync:nks-admins` đồng bộ idempotent các identifier Admin NKS bổ sung vào MongoDB; tài khoản mới nhận hash ngẫu nhiên không dùng làm credential và không lưu mật khẩu NKS.

## 7. Luồng xử lý đăng nhập

1. Validate request.
2. Tìm user bằng username chuẩn hóa.
3. Driver `local` so sánh hash bằng thao tác có thời gian tương đương ngay cả khi không tìm thấy user. Driver `nks` bắt buộc gọi API ngoài cho identifier Admin allowlist; tài khoản `ACTIVE` khác so sánh bcrypt trước rồi thử NKS nếu không khớp. Tài khoản không tồn tại hoặc bị khóa không được gửi credential ra ngoài. Identifier Admin đã ánh xạ không được fallback sang mật khẩu local khi NKS từ chối.
4. Từ chối nếu không hợp lệ hoặc không `ACTIVE`.
5. Ký JWT bằng secret được validate ở F00.
6. Ghi audit tối thiểu và trả DTO người dùng cùng token.

## 8. Kiểm thử bắt buộc

- Login thành công, sai mật khẩu, user không tồn tại, user bị khóa và vượt rate limit.
- Driver NKS: đúng URL và multipart fields, response phải có `access_token`, Admin hợp lệ, credential bị từ chối và không fallback local, User đăng nhập bằng bcrypt hoặc NKS, dependency lỗi/timeout.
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
