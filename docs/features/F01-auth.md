# F01 — Xác thực và quản lý người dùng

## Đăng nhập và thời gian không hoạt động

- Form đăng nhập dùng Lucian #403 cho ô nhập, nút hiển thị mật khẩu và trạng thái chờ/xác thực sai. Tài khoản đã ghi nhớ vẫn dùng luồng chọn tài khoản trên cùng form.
- Web tự đăng xuất sau 5 phút kể từ thao tác gần nhất bằng chuột, bàn phím, cuộn hoặc chạm. Lưu mốc theo tab để tải lại trang không kéo dài phiên. Request nền không được tính là hoạt động. Luồng hết phiên giữ đường dẫn quay lại và nháp hỏi đáp theo quy tắc F07.
- `POST /auth/session/activity` ghi nhận thao tác gần nhất bằng JWT của phiên. Khi JWT gần hết hạn, API trả JWT mới cho cùng phiên và Web dùng JWT mới cho các yêu cầu tiếp theo. API từ chối phiên đã bất hoạt 5 phút dù JWT vẫn còn hạn. Phiên lưu trong MongoDB để các tiến trình API kiểm tra cùng hạn. `JWT_ACCESS_TTL` đặt hạn của từng JWT và áp dụng tối thiểu 6 phút để có khoảng cấp lại trước hạn bất hoạt.

### Cập nhật giao diện — 2026-12-05

Ẩn toàn bộ thẻ căn cước trong Hồ sơ NKS (USER/ADMIN), gồm ảnh và thông tin chỉ đọc; bỏ nhận các trường CCCD vào state hồ sơ frontend. Không xóa dữ liệu MongoDB/NKS hoặc thay hợp đồng/phân quyền backend. Nút Tạo tài khoản hàng loạt chuyển vào pageActions ở bên phải tiêu đề Tài khoản, mobile xuống hàng trong main, giữ modal native/ESC/focus và API tạo batch hiện có.

## Tạo hàng loạt và hồ sơ chỉ đọc CCCD — ADR-051, 2026-12-04

Admin → Tài khoản → Tạo tài khoản hàng loạt. Dán3–4cột username,display_name,password,email(optional) từ Excel, không header/ô Tab hoặc newline nội bộ. Chọn role chung USER/ADMIN; USER cần phòng ban ACTIVE. Tối đa50 tài khoản. JSON invalid bất kỳ bị400 trước khi lưu; request hợp lệ trả200 với CREATED/CONFLICT/INVALID/FAILED từng dòng, created_count/failed_count. Các dòng thành công bị xóa khỏi vùng nhập, dòng lỗi giữ để sửa; đóng form xóa toàn bộ credential nhập. Không local/sessionStorage, không auto retry.

Backend dùng Mongo users.create/unique username,email và bcrypt như tạo lẻ, auth_source LOCAL/ACTIVE/token_version0/created_by Admin. Không tạo/sync account NKS. 401/403 chặn account thiếu/hết quyền; recheck trong batch sau hash và trước trả, có thể đã lưu phần đầu khi quyền bị thu hồi hoặc mất kết nối. Chưa có transaction/rollback toàn batch; kiểm tra danh sách trước gửi lại khi không nhận kết quả. Rate limit10batch/15phút/tài khoản. Audit lỗi sau commit không làm mất acknowledgement của user đã tạo, event an toàn cho vận hành.

CCCD: gỡ entry/form/update handler phía profile UI; giữ xem số/ngày/nơi cấp/ảnh hiện tại. Các chức năng avatar/thông tin cá nhân/mật khẩu và API NKS hiện có không thay đổi. Kiểm thử không tạo tài khoản doanh nghiệp hoặc cập nhật CCCD thật.

## 1. Mục tiêu

Cung cấp đăng nhập JWT và vòng đời tài khoản do Admin quản lý. Hệ thống không có đăng ký công khai.

## 2. Phụ thuộc

F00. Dùng collection `users` và `departments` trong `DATA_MODEL.md`; endpoint theo `API_CONTRACT.yaml`.

## 3. Ca sử dụng

- Khách truy cập `/` xem trang giới thiệu public trước khi đăng nhập; hệ thống chỉ mở form xác thực khi người dùng chọn đăng nhập tại `/login`.
- Khi trình duyệt có tài khoản đã ghi nhớ, `/login` hiện avatar và tên tài khoản gần nhất trên nút Chuyển tài khoản, ẩn ô identifier và email. Menu Lucian #037 cho phép chọn, xóa tài khoản đã lưu hoặc mở lại ô username/email qua “Dùng tài khoản khác”. Có thể điều hướng bằng phím mũi tên và đóng bằng Escape. Đổi tài khoản xóa mật khẩu đang nhập. Tài khoản đã lưu vẫn xác thực bằng mật khẩu. localStorage chỉ lưu thông tin ghi nhớ tài khoản.
- Thông báo hết phiên, sai thông tin đăng nhập và phản hồi chậm dùng Lucian #072, xuất hiện ngay trên form. Đóng thông báo đưa tiêu điểm về ô cần thao tác.
- Khi một route nội bộ yêu cầu xác thực nhưng chưa có phiên, Web chuyển tới `/login?returnTo=...`; đăng nhập thành công quay lại đúng route nội bộ hợp lệ. Không chấp nhận URL ngoài hệ thống, route không thuộc allowlist hoặc route Admin đối với User thường.
- Hai lối vào mặc định từ trang chủ là `/documents` và `/ask`. User mở các đường dẫn đó. Admin mở `/admin/documents` và `/admin/ask` tương ứng, kể cả khi đã có phiên. Các liên kết chi tiết và chế độ xem chỉ định bằng query giữ nguyên đường dẫn đích.
- Với `ADMIN_AUTH_DRIVER=local`, người dùng đăng nhập bằng username/password nội bộ và xem hồ sơ hiện tại.
- Với `ADMIN_AUTH_DRIVER=nks`, mọi đăng nhập luôn kiểm tra username/email và password hash trong MongoDB trước. Chỉ khi cặp credential nội bộ không khớp mới fallback qua API NKS. Tài khoản chưa có record được tạo idempotent sau khi NKS xác thực thành công: identifier thuộc `NKS_ADMIN_IDENTIFIER` hoặc `NKS_ADMIN_IDENTIFIERS` nhận role `ADMIN`; identifier ngoài allowlist mặc định nhận role `USER` và phòng ban active có tên `NKS_DEFAULT_USER_DEPARTMENT_NAME` (vận hành hiện tại: Tài chính).
- Sau login NKS trả `access_token`, backend gọi `POST /api/nks/user` bằng token đó để lấy hồ sơ hiện hành theo contract tham chiếu trong `bansaoprofile`. Token NKS không được trả cho frontend, lưu MongoDB hoặc ghi log. NKS từ chối login/profile thì không phát JWT nội bộ; NKS chấp nhận thì bản ghi local được đồng bộ `auth_source=NKS`, `status=ACTIVE` và tên hiển thị.
- Admin không được khóa/mở riêng bản ghi `auth_source=NKS`; API trả `409` và UI hiển thị `NKS quản lý`. Điều này loại bỏ trạng thái khóa/mở local có thể mâu thuẫn với khả năng đăng nhập tại nguồn. Việc đồng bộ xảy ra tại ranh giới đăng nhập; chưa có contract quản trị account hàng loạt từ NKS.
- Admin liệt kê, tạo, xem, cập nhật và khóa/mở khóa tài khoản LOCAL.
- Người dùng NKS xem/làm mới hồ sơ, cập nhật thông tin cá nhân, avatar, CCCD và đổi mật khẩu qua backend. Trang hồ sơ hiển thị số/ngày/nơi cấp cùng ảnh hai mặt CCCD khi NKS cung cấp; editor Canvas chỉ áp dụng cho avatar, còn CCCD dùng chọn ảnh gốc thông thường. Frontend chỉ giữ JWT nội bộ. Access token NKS được quản lý riêng trong bộ nhớ backend.
- Sau khi tài khoản LOCAL bị khóa, token đã cấp không còn dùng được.
- Mật khẩu ban đầu phải đổi được qua luồng Admin cập nhật hoặc luồng đổi mật khẩu nếu được bổ sung vào hợp đồng sau; Demo 1 không có quên mật khẩu qua email.

## 4. API

- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/session/activity`
- `POST /auth/session/logout`
- `GET|PATCH /auth/profile`
- `PATCH /auth/profile/password`
- `PATCH /auth/profile/avatar`
- `PATCH /auth/profile/cccd`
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
- Login response có `account_profile` đã lọc gồm display name/avatar và các trường profile cơ bản nếu NKS cung cấp, nhưng không trả số/ảnh CCCD. `GET /auth/profile` đã xác thực mới trả `id_number`, `id_date`, `id_place`, `cccd_front_url`, `cccd_back_url`; driver NKS ưu tiên `User Info`, fallback `data`/login response và chỉ nhận URL ảnh HTTP(S). URL media tương đối được ghép bằng `NKS_ACCOUNT_MEDIA_BASE_URL`. Driver local dùng tên MongoDB và avatar null. Header mở trang `/profile`; tài khoản NKS có thể làm mới và cập nhật hồ sơ tại đây.
- UX đổi mật khẩu hỗ trợ sinh mật khẩu mạnh bằng Web Crypto, tạo lại và copy theo thao tác người dùng; mật khẩu không được lưu trong browser storage. Mật khẩu hiện tại được trim hai đầu, còn mọi khoảng trắng trong mật khẩu mới/xác nhận được loại trước khi validate và gửi NKS.
- Các endpoint `/auth/profile*` chỉ nhận JWT hợp lệ của record `auth_source=NKS` và phiên NKS còn tồn tại ở backend. Token NKS không được đưa vào DTO, log hoặc MongoDB. Nếu phiên riêng của NKS không còn, trang hồ sơ nhận `409 NKS_SESSION_EXPIRED`. Phiên nội bộ vẫn sử dụng hạn bất hoạt riêng.
- Avatar/ảnh CCCD chỉ nhận data URI JPEG, PNG hoặc WebP; từng ảnh bị giới hạn chính xác theo decoded bytes bằng `NKS_PROFILE_IMAGE_MAX_BYTES`. Đổi mật khẩu thành công xóa phiên NKS, tăng `token_version` và thu hồi JWT hiện tại.
- Editor avatar xuất JPEG vuông 512 px. Hai mặt CCCD gửi Data URI ảnh gốc JPEG/PNG/WebP, vẫn chịu giới hạn backend và phải gửi đủ hai mặt theo contract NKS. CCCD và metadata CCCD không được lưu trong `sessionStorage`; browser chỉ giữ display name/avatar phục vụ header.
- Login sai username và sai password trả cùng một thông báo chung.

## 6. Validation và bảo mật

- Login identifier nhận username hoặc email, dài 3–254 ký tự và không chứa khoảng trắng. Username dùng khi tạo/quản lý tài khoản vẫn theo quy tắc 3–64 ký tự.
- Web giới hạn thời gian chờ request đăng nhập; khi proxy/API không phản hồi, form phải mở khóa nút và hiển thị cảnh báo timeout có thể nhận biết bằng trình đọc màn hình. Chuỗi không có `@` vẫn có thể là username hợp lệ và không bị frontend loại riêng chỉ vì không phải email.
- Password đăng nhập nhận 1–128 ký tự để tương thích credential NKS; password tạo/cập nhật tài khoản nội bộ và seed/demo vẫn phải dài 8–128 ký tự.
- Tên hiển thị và email được trim; email nếu có phải đúng định dạng.
- `department_id` phải tồn tại và đang active với User; Admin có thể không thuộc phòng ban theo schema đã chốt.
- Rate limit login theo `.env.example`; audit `LOGIN_SUCCESS`, `LOGIN_FAILED`, `USER_CREATED`, `USER_STATUS_CHANGED` và các cập nhật hồ sơ NKS nhưng không ghi password/token/nội dung ảnh.
- Chỉ Admin truy cập `/users*`; `/auth/me` dành cho mọi người đã xác thực.
- `NKS_DEFAULT_USER_DEPARTMENT_NAME` chỉ được dùng khi provision User NKS mới và khi `npm run sync:nks-admins` hạ Admin ngoài allowlist thành `USER`; tài khoản đã tồn tại đăng nhập mà không phụ thuộc biến này. API vẫn có thể khởi động và phục vụ tài khoản cũ khi biến trống. Nếu tạo tài khoản mới mà không tìm thấy phòng ban active theo cấu hình, đăng nhập không tạo record. Tài khoản NKS mới nhận hash ngẫu nhiên không dùng làm credential và không lưu mật khẩu NKS.

## 7. Luồng xử lý đăng nhập

1. Validate request.
2. Tìm user bằng username chuẩn hóa.
3. Luôn so sánh bcrypt trong MongoDB trước, kể cả identifier Admin được ánh xạ hoặc record `auth_source=NKS`; khi không tìm thấy user vẫn chạy dummy hash để giảm rò rỉ timing. Driver `nks` chỉ gọi API ngoài sau khi credential MongoDB không khớp. Tài khoản mới chỉ được provision sau khi NKS xác thực thành công; allowlist quyết định role `ADMIN`, ngoài allowlist mặc định là `USER` thuộc phòng ban cấu hình.
4. Nếu NKS xác thực và trả profile hợp lệ, đồng bộ record thành `auth_source=NKS`, `status=ACTIVE`; nếu không, từ chối. Với LOCAL, từ chối khi status không `ACTIVE`.
5. Ký JWT bằng secret được validate ở F00.
6. Ghi audit tối thiểu và trả DTO người dùng cùng token.

## 8. Kiểm thử bắt buộc

- Login thành công, sai mật khẩu, user không tồn tại, user bị khóa và vượt rate limit.
- Driver NKS: đúng URL/multipart login, gọi profile bằng access token, ưu tiên `User Info`, identifier allowlist được provision Admin, identifier khác được provision User thuộc phòng ban mặc định, thiếu phòng ban mặc định, credential/profile bị từ chối và không fallback local, User đăng nhập bằng bcrypt hoặc NKS, dependency lỗi/timeout.
- `/auth/me` với token hợp lệ, hết hạn, sai chữ ký và sai `token_version`.
- Admin tạo user; trùng username; department không tồn tại; body có field thừa bị từ chối theo chính sách validation.
- User thường gọi `/users` nhận 403.
- Khóa user làm token cũ bị từ chối ở request kế tiếp.
- Không thể khóa hoặc hạ role của Admin cuối cùng.
- NKS có thể phục hồi record local bị khóa khi đăng nhập nguồn thành công; sau đó API khóa/mở local trả `409`.
- Hồ sơ NKS: đọc/cập nhật hợp lệ, dữ liệu strict sai, chưa xác thực, tài khoản LOCAL bị conflict, NKS từ chối hoặc dependency lỗi; avatar/CCCD sai MIME hoặc quá giới hạn bị từ chối.
- Mapping CCCD bao phủ URL tuyệt đối/tương đối và loại URL scheme không phải HTTP(S); geometry editor avatar bao phủ rotate, cover, clamp drag và output ratio.
- Đổi mật khẩu NKS kiểm tra confirmation, chuẩn hóa khoảng trắng, thu hồi JWT và bắt buộc đăng nhập lại; generator kiểm tra độ dài, đủ nhóm ký tự và không có whitespace.

## 9. Tiêu chí hoàn thành

- API, model, index và audit đúng tài liệu.
- Test không dùng hash/mật khẩu production và không phụ thuộc thứ tự chạy.
- UI có landing page public tại `/`, màn hình login và trạng thái lỗi chung tại `/login`; khu quản trị cho phép liệt kê, tạo, xem chi tiết, chỉnh sửa và khóa/mở khóa tài khoản LOCAL. Tài khoản NKS chỉ hiển thị trạng thái do nguồn quản lý.
- Các quality gate trong `AGENTS.md` đều đạt.
