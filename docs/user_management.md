# Module: Người dùng, phòng ban và quyền truy cập

Tài liệu tổng quan này ánh xạ tới `docs/features/F01-auth.md` và `docs/features/F02-access-control.md`. Hai feature được triển khai và review riêng.

## Mục tiêu

- Tài khoản nội bộ do Admin quản lý.
- Xác thực JWT và thu hồi token khi tài khoản bị khóa.
- Phân vai trò `ADMIN`/`USER`, gán phòng ban và kiểm soát tài liệu theo access level.

## Luồng chính

1. F00 tạo nền tảng và error contract.
2. F01 tạo Admin seed, login, `/auth/me`, quản lý tài khoản và middleware vai trò.
3. F02 tạo phòng ban/danh mục và `DocumentAccessService` dùng chung.

## Quy tắc bắt buộc

- Không có đăng ký công khai.
- USER phải thuộc một phòng ban đang hoạt động.
- Khóa tài khoản làm token cũ không còn hợp lệ.
- Quyền tài liệu không được cài lại khác nhau trong từng module.

Chi tiết API, validation, test và tiêu chí nghiệm thu nằm trong hai đặc tả feature tương ứng.
