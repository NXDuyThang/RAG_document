# UI/UX — Không gian tài liệu NKS

Ngày áp dụng: 2026-10-17. Phạm vi: giao diện chung, không đổi nghiệp vụ.

## Cơ sở thiết kế

Áp dụng [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), cài bằng skill-installer vào thư mục skills cá nhân. Đã đọc SKILL.md/pro-rules.md, truy vấn `enterprise knowledge dashboard dark --design-system` và `navigation accessibility --stack nextjs`.

Kết quả phù hợp: Minimalism & Swiss Style cho enterprise/dashboard, navy và xanh, tương phản cao, chuyển động nhẹ. Phần landing/conversion trong kết quả không phù hợp luồng nội bộ nên không áp dụng. Chỉ dùng hướng dẫn Link tương thích Next.js 14 hiện tại.

## Quyết định áp dụng

- Nền #0c1422, sidebar #0f1a2b, surface #152236, chữ chính #f1f5f9, chữ phụ #a5b5c9; nút xanh dương #2563eb với chữ trắng và focus #60a5fa.
- Font Inter nếu có, sau đó Segoe UI/system sans-serif; không tải font ngoài hoặc thêm dependency.
- Sidebar desktop 256px, thu còn 224px ở màn hình vừa. Dưới 760px dùng menu mở/đóng với aria-expanded/aria-controls.
- Header hiện khu vực, trang hiện tại và tài khoản. Tiêu đề chính h1, số lượng tách badge. Link hiện hành có aria-current; skip link và viền focus hỗ trợ bàn phím.
- Thẻ hiện tối đa hai dòng tiêu đề và giữ title đầy đủ. Nút icon trong shell tối thiểu 44px; bảng rộng cuộn trong container.
- Chuyển màu 160ms, tắt chuyển động theo prefers-reduced-motion. Trang chủ/đăng nhập cùng palette; không thay giao diện nội dung public.

## Cấu trúc và vận hành

WorkspaceLayout dùng chung cho AdminLayout/UserLayout. CSS nạp theo thứ tự styles.css, workspace.css (control chuyển từ layout cũ), workspace-theme.css (token/thiết kế mới). Shell cũ của Hồ sơ/Hỏi đáp chỉ áp dụng khi không có class workspace.

Không đổi API, schema, ACL hoặc gọi dịch vụ AI. Skill cá nhân không phải dependency runtime và không cần trên host deployment. Đăng xuất và xử lý phiên hết hạn giữ hành vi cũ.

## Bổ sung Sáng/Tối — 2026-10-17

- Preference gồm system/light/dark, mặc định system. Lưu chỉ lựa chọn explicit, không gắn với tài khoản. Bootstrap trước paint và suppressHydrationWarning chỉ tại html vì thuộc tính theme được áp dụng phía browser trước hydration.
- Light: canvas #f3f6fa, surface/sidebar #ffffff, raised #e8eff6, chữ #17283d, chữ phụ #4f6178, accent/action #2563eb. Dark tiếp tục bảng màu trên. Theo chỉnh sửa mới nhất, điều khiển là button chỉ có icon SVG mặt trời/mặt trăng, aria-label/aria-pressed và tooltip, hỗ trợ bàn phím, vùng bấm 44px. Chỉ hiển thị trên trang chủ và workspace Admin/User; bỏ khỏi login/public share. Bấm chuyển trực tiếp Sáng/Tối; mặc định theo thiết bị khi chưa có lựa chọn.
- Đồng bộ OS qua matchMedia change khi system và đồng bộ tab qua storage event; component dọn listeners khi unmount. Storage bị chặn có fallback, không ghi token hoặc dữ liệu tài liệu.
- Truy vấn skill `dark light accessible pairs` trả kết quả lệch sang ARIA; đã truy vấn lại `color contrast --domain ux`, nhận quy tắc tương phản chữ tối thiểu 4.5:1 và không chỉ dùng màu để biểu đạt trạng thái. Áp dụng vào palette và các panel chính.
- Áp dụng trang chủ/đăng nhập, Admin/User, UI trang chia sẻ công khai; giấy tài liệu có cấu trúc và PDF giữ màu nguồn. CSS mới riêng color-theme.css; không dùng filter đảo màu lên hình ảnh hoặc tài liệu.
- Kiểm tra tính toán palette: chữ chính light 14.92:1, chữ phụ trên trắng 6.34:1 và trên raised 5.47:1; chữ trắng trên nút chính 5.47:1. CSS parse PASS; các tỷ lệ này không thay thế nghiệm thu toàn bộ màn hình.

## Giới hạn nghiệm thu Sáng/Tối

Browser runtime không có browser khả dụng nên chưa nghiệm thu hình ảnh. Cần kiểm tra 375/768/1024/1440px, zoom 200%, bàn phím, menu mobile, danh sách rỗng/lỗi/loading, bảng dài, modal, Hồ sơ, Hỏi đáp và chi tiết tài liệu trước khi nghiệm thu trực quan.
