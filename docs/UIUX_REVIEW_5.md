# Nghiệm thu UI/UX lần 5

Đối chiếu sáu sheet của `AI_Knowledge_Hub_BaoCao_UIUX_2026-12-22_Lan5.xlsx` trên nhánh `fix/ui-review-5`. Workbook có 44 mã gồm 24 chưa đạt, 17 đã đạt và 3 chưa kiểm tra tại thời điểm audit. Kết quả dưới đây áp dụng cho môi trường QA cục bộ.

Có 35/44 mã được xác nhận trong phạm vi ghi ở bảng, gồm 19/24 mã từng chưa đạt và cả 5 mã P1 từng chưa đạt. Chín mã còn bằng chứng một phần.

## Môi trường và bằng chứng

- Chrome với User và Admin, sáng và tối, ở 390×844, 1366×768, 1536×639, 1920×1080. Lượt kế thừa có thêm viewport 683 px để quan sát reflow, kèm bốn mẫu đăng nhập xác nhận visual viewport scale 2 qua Chrome DevTools. Đây là phép thử cục bộ cho trang đăng nhập. `final.json` có 458 bản ghi, không ghi nhận trang tràn ngang. Phần lớn nghiệp vụ trình duyệt dùng API mô phỏng để kiểm soát dữ liệu và trạng thái lỗi.
- Ảnh và log phiên trước nằm trong `C:\Users\gamec\Downloads\AIHub-QA-Lan5`. `final.json` ghi số đo và trạng thái. `controls.json` ghi lượt Tab Admin và các nhóm form. Ca upload User trong `controls.json` dùng selector `button[type=submit]` trong khi nút Gửi duyệt dựa vào loại mặc định của nút trong form.
- Kết quả chạy lại ở `tmp/ui-review-5-evidence`, gồm `targeted-browser.json` với 56/56 phép kiểm tra đạt trên ma trận Chrome, `layout-browser.json` cho số đo chiều rộng và hộp chia sẻ, `trash-browser.json` cho hộp thùng rác. Script cục bộ `tmp/ui-review-5-browser.cjs` chạy Chrome và web loopback với API mô phỏng. Các cổng QA đã được kiểm tra sau khi dừng.
- RAG đã được phiên trước thử bằng Ollama với tài liệu LH-02 cô lập, có ảnh `RAG.png`. Bản DOCX LH-02 đã dựng được PDF bằng LibreOffice và được dùng làm fixture trình duyệt. Cần kiểm chứng thêm đường dẫn lưu trữ và chuyển đổi của môi trường triển khai.
- Xóa vĩnh viễn chỉ thử trên fixture. Hai test repository kiểm tra chặn job âm thanh, lỗi dọn dẹp và thử lại, dọn bản gốc, bản cũ, âm thanh và dữ liệu phụ thuộc. Một ca dùng hai tệp tạm thật trên đĩa và xác nhận đọc được tệp bên cạnh sau khi xóa. Integration test kiểm tra 401, 403, dữ liệu sai, tài liệu không tồn tại, thời điểm đã thay đổi, thành công và gửi lại. Lớp MongoDB Atlas và kho tệp môi trường triển khai chưa được chạy trong QA này.

## Kết quả theo mã

| Mã | Kết quả cục bộ | Thay đổi và bằng chứng |
| --- | --- | --- |
| 01 | Đạt | Bố cục đăng nhập mới, logo chồng sách và liên kết Trang chủ. Xem `login` trong final.json và ảnh login ở 390/1366. |
| 02 | Đạt trong Chrome QA | Label nằm trên ô khi bỏ trống, nhập, đổi hiện/ẩn, xác thực và báo sai mật khẩu. Tab chuyển tới đúng trường. Chưa thử password manager trên thiết bị thật. |
| 03 | Đạt | Form đăng nhập ở 390 px không tràn, nút chính cao 48 px. |
| 04 | Đạt | Ca account chooser và chuyển hướng sau đăng nhập cho cả hai vai trò. Xem `account` và `success`. |
| 05 | Đạt | Trợ giúp mở trong hộp thoại; chiều cao card giữ nguyên ở 390 và 1366. Xem `help`. |
| 06 | Đạt với fixture | Menu nổi có biểu tượng cho Ghim, Đổi tên và Xóa, tọa độ nút không đổi sau khi mở. Xem ảnh `chat*.png` và lượt chạy lại. |
| 07 | Đạt với fixture | Menu có `menuitem`, Xóa có màu và icon riêng. Enter mở, mũi tên di chuyển focus và Escape trả focus về nút trong ma trận Chrome. |
| 08 | Đạt với fixture | Đổi tên và xóa dùng hộp thoại chung. Đã thử hủy đổi tên, đổi tên thành công và xóa lại sau phản hồi 500 với hội thoại giả. |
| 09 | Đạt | Khung Hỏi đáp rộng 936 px tại 1366×768 khi sidebar chính thu gọn và lịch sử ở độ rộng mặc định, tăng từ 788 px ở lượt đo trước. Đạt ngưỡng 850 px cho cả hai vai trò và hai theme. Xem `layout-browser.json`. |
| 10 | Đạt với fixture | Drawer mở/đóng được; composer trong viewport với hội thoại 10 và 50 lượt, trang không tràn ngang. |
| 11 | Đạt | Bốn gợi ý nhẹ hơn, bỏ khung bao thừa. Ảnh `darknew.png` và `lightnew.png`. |
| 12 | Đạt với fixture | Chỉ Admin có nút Xóa vĩnh viễn và hộp xác nhận tên. `delete`, `blocked`, `removed` trong final.json, cùng unit và integration test. |
| 13 | Đạt với fixture | Với 20 tài liệu giả, hộp giữ nguyên chiều cao từ lúc tải đến khi có dữ liệu. Cuộn danh sách đến cuối vẫn thấy nút Đóng ở đầu hộp. Xem `trash-browser.json`. |
| 14 | Đạt với fixture | Chrome tìm thấy dialog theo tên Thùng rác. Tab giữ nguyên phạm vi bàn phím của dialog, Escape đóng và focus về nút mở. |
| 15 | Đạt với fixture | Với tám thông báo ngắn, thấy trọn năm thông báo ngay khi mở ở cả 16 cấu hình. Khung nằm trong viewport. |
| 16 | Đạt trong ca hiển thị | Panel nằm trong viewport, Escape đóng và trả focus về nút Thông báo. |
| 17 | Một phần | Nhóm thao tác làm mới dùng cùng icon nét vòng và tên Làm mới. Có ca bấm làm mới Dashboard và nhật ký. Chưa đo độ dịch chuyển nút và loading ở mọi màn hình. |
| 18 | Một phần | KPI và thao tác tải lại có dữ liệu QA. Chưa đối chiếu số liệu thật qua lỗi mạng và retry. |
| 19 | Đạt với fixture | Hai hàng đầu xếp hạng nằm trong vùng y=634–768 ở 1366×768. Xem `metrics`. |
| 20 | Đạt | Grid Admin/User sáng và tối ở các viewport QA không làm tràn trang. Xem `grid`. |
| 21 | Một phần | Badge và metadata được chia nhóm, tiêu đề hai dòng. Có ảnh grid; chiều cao với dữ liệu dài thay đổi theo cấu hình và chưa có tiêu chí đo riêng cho từng kiểu hàng. |
| 22 | Đạt | Ba quyền có nhãn và biểu tượng riêng, cỡ 12 px. Tương phản sáu cặp sáng/tối từ 6,37:1 đến 10,44:1. Xem `badge` trong final.json. |
| 23 | Đạt trong mẫu kiểm tra | Nhãn loại tệp vẫn đọc được trên thẻ, hai cặp DOCX sáng/tối lần lượt 7,15:1 và 6,38:1. |
| 24 | Một phần | Màu chữ CTA mặc định đạt 5,17:1. Chưa đo toàn bộ focus/hover/pressed. |
| 25 | Đạt trong mẫu kiểm tra | Màu chữ thường và ô tìm kiếm dùng token theo theme. Viền control mẫu với nền đạt 3,71:1 sáng, 5,23:1 tối. |
| 26 | Đạt | Thành phần hiệu lực dùng xanh ngữ nghĩa tối với tương phản 9,94:1, cỡ 12 px. |
| 27 | Đạt | Cảnh báo thử lại dùng #A5B5C9 trên #152236, đạt 7,65:1. Có ảnh cảnh báo và trạng thái sau thử lại. |
| 28 | Một phần | PDF dựng từ LH-02 tải được trong fixture, bản xem của User bắt đầu ở y=625 trên màn hình 390×844. Chưa kiểm chứng frontend qua dịch vụ chuyển DOCX và kho tệp của môi trường triển khai. |
| 29 | Đạt với fixture | Hộp User rộng 536 px ở desktop. Ca một liên kết đo vùng nội dung 418/418 px ở desktop, nút Sao chép nằm trong khung và tùy chọn công khai bị vô hiệu. Xem `layout-browser.json`. |
| 30 | Đạt với fixture | Ca Copy có xác nhận và ca mở liên kết thành công; tùy chọn public của User bị vô hiệu. |
| 31 | Một phần | Hộp chia sẻ, ngày hết hạn, xác nhận và thùng rác dùng màu và kiểu dùng chung. Chưa kiểm đủ mọi popup, toast và trạng thái của ứng dụng. |
| 32 | Đạt trong ca hiển thị | Hộp sửa thời hạn 348 px ở 390, không tràn. Không lưu thay đổi dữ liệu trong ca này. |
| 33 | Đạt với fixture | Hộp cao 576 px ở 1366×768 khi đóng thời hạn, dưới ngưỡng 600 px. Lượt Tab Admin ở hai theme không thấy focus ra nền hoặc bị footer che. Xem `keyboard` trong controls.json. |
| 34 | Đạt với fixture | Nút Gửi duyệt bị vô hiệu khi thiếu trường. Kiểm tra 15 lần Tab và Escape trong mỗi cấu hình User. |
| 35 | Đạt với fixture | Sau điều chỉnh cuối, hàng mẫu cao 85 px ở 1366×768 trong hai theme, đạt ngưỡng 80–100 px. Phản hồi có thể mở đầy đủ. Xem `sent` và `expand` trong `controls.json`. |
| 36 | Một phần | Chia sẻ nội bộ có loại tệp, quyền, thao tác Copy và kiểu mobile. Đã thử liên kết fixture. Chưa kiểm riêng mọi bộ lọc theo danh mục/phòng ban. |
| 37 | Đạt với fixture | Lọc Phòng ban trả một hàng khớp, hộp tạo focus vào input và nút lưu bị vô hiệu khi thiếu trường. Xem `filter`, `departmentModal`. |
| 38 | Đạt với fixture | Xem Danh mục và mở hộp tạo ở sáng/tối, bảng và nút vừa viewport. Xem `category`, `categoryModal`. |
| 39 | Đạt trong mẫu kiểm tra | Ô tìm ở 1366 rộng 271 px, vượt ngưỡng 260 px. Xem `users`. |
| 40 | Một phần | Có ca mở trang duyệt và trạng thái rỗng, chưa gửi và duyệt tài liệu thật theo chuỗi đầu cuối. |
| 41 | Đạt trong ca hiển thị | Mở nhật ký và bấm Làm mới ở sáng/tối, bảng của trang không gây tràn ngang. |
| 42 | Đạt với fixture | Danh sách có dữ liệu và dùng hộp thu hồi; xác nhận thu hồi trả kết quả giao diện. Xem `revoke`, `revoked`. |
| 43 | Đạt trong mẫu kiểm tra | Trang chủ hiển thị bình thường ở 1366; xem `home` trong final.json. |
| 44 | Một phần | Có QA cục bộ gồm ma trận màn hình, bàn phím, reflow đăng nhập 200%, hội thoại dài, RAG và xóa tệp QA. Còn thiếu kiểm chứng WCAG toàn diện, bàn phím ảo trên thiết bị thật và một số luồng với backend triển khai. |

## Tệp và kiểm thử

- Đăng nhập và màu dùng chung ở `apps/web/src/app/login/{page.tsx,LoginAccountSwitcher.tsx,login.css}`, `apps/web/src/app/{layout.tsx,hub.css}`.
- Điều hướng, hỏi đáp, thông báo và popup ở `WorkspaceLayout.tsx`, `WorkspaceFormDialog.tsx`, `QuestionAnswerView.tsx`, `QuestionPrompts.tsx`, `NotificationCenter.tsx`, `AnimatedIcon.tsx`, `confirmAction.tsx`, `DocumentReloadButton.tsx`, `DocumentValidity.tsx`, `DocumentWorkflows.tsx`, `DocumentSubmissions.tsx`, `DocumentShareDialog.tsx`, `ShareManagementView.tsx`, `SourceDocumentReader.tsx`, `DocumentContentSearch.tsx`, `DocumentAudioPlayer.tsx`, `AuditLogList.tsx` và `AccessBadge.tsx` dưới `apps/web/src/components/`.
- Cập nhật các trang kho và chi tiết tài liệu cho cả hai vai trò, trang chia sẻ cùng các trang quản trị danh mục, phòng ban, số liệu, danh sách và chi tiết tài khoản.
- Backend ở `app.ts`, `documentWorkflowRoutes.ts`, `documentWorkflows.ts`, `documentRepository.ts`. Kiểm thử bổ sung ở `tests/unit/documentWorkflows.test.ts` và `tests/integration/documentWorkflows.test.ts` dưới `apps/api/`. Hợp đồng và vận hành ghi trong `API_CONTRACT.yaml`, `DATA_MODEL.md`, `F03-document-management.md` và `HANDOFF.md`.
- `npm run lint`, `npm run typecheck`, `npm run test` (1.526), `npm run test:integration` (781) và `npm run build` đều đạt. Lượt kiểm tra cuối chạy hai bộ test ngoài sandbox vì ca dừng cây tiến trình Windows thất bại trong sandbox và Supertest cần mở loopback. Build có cảnh báo Next.js về bản React hiện tại.
