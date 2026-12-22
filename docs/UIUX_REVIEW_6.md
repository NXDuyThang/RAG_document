# QA giao diện lần 6

Đối chiếu 45 mã trong sheet **Checklist Lan 6** của `AI_Knowledge_Hub_BaoCao_UIUX_2026-12-23_Lan6.xlsx`. Workbook ghi nhận 35 mục đạt, 5 mục chưa đạt và 5 mục chưa kiểm tra. Theo phạm vi đã cập nhật, mã 28 không thuộc bản sửa này.

## Thay đổi và tiêu chí kiểm tra

| Mã | Thay đổi hoặc ca kiểm thử | Tệp chính |
| --- | --- | --- |
| 45 | Ô nhập flex rộng tối đa 840 px, co theo vùng chat, tự cao lên đến 144 px. Giữ nút đính kèm và gửi 44 px. Kiểm tra rỗng, nhiều dòng, cuộn khi vượt giới hạn, xóa về trạng thái rỗng và hội thoại 10/50 lượt. | `QuestionAnswerView.tsx`, `hub.css` |
| 21 | Hai cột metadata cho mã, dung lượng, quyền và trạng thái. Bỏ khoảng trống trước metadata, kẹp tiêu đề hai dòng. Hàng có tiến trình hoặc lỗi có thể cao hơn để giữ nguyên thông tin. | `hub.css`, `review.css` |
| 11 | Bỏ khung bao và dùng danh sách bốn câu gợi ý. Luồng gợi ý theo tài liệu giữ lời nhắc chỉnh sửa trước khi gửi. | `feature-pages.css`, `QuestionPrompts.tsx`, `QuestionPrompts.module.css` |
| 31 | Chuẩn hóa tiêu đề, X, Hủy và hành động chính ở các hộp thao tác. Hộp chia sẻ nội bộ có X và nút Sao chép. Modal dùng chung cơ chế Tab, Escape và trả focus. Menu nổi và cửa sổ thông báo giữ cách đóng riêng của popover. | `WorkspaceFormDialog.tsx`, `hub.css` và các màn hình sử dụng |
| 28 | Ngoài phạm vi theo yêu cầu cập nhật. Không thay luồng Office preview hay fallback. | |
| 08 | Kiểm tra hủy, trạng thái đang lưu, đổi tên, lỗi xóa và thử lại trên hội thoại QA. | `QuestionAnswerView.tsx` |
| 24 | Đo chữ CTA ở các trạng thái mặc định, hover, nhấn và focus bằng style tính toán trong Chrome. | |
| 25 | Đo tương phản mẫu tiêu đề thẻ, ô tìm, chữ gợi ý và ba mức quyền ở cả hai theme. | |
| 42 | Kiểm tra hủy, lỗi và thành công khi thu hồi liên kết QA. Kiểm tra User không có thao tác thu hồi và dùng bộ integration test chia sẻ để đối chiếu quyền backend. | `confirmAction.tsx`, `publicDocumentShare.test.ts` |
| 44 | Hội thoại 10/50 lượt và đường dẫn trích dẫn dùng fixture. Kiểm tra xóa vĩnh viễn dùng test repository, route và tệp tạm biệt lập. Đối chiếu phạm vi trong phần kết quả. | `documentWorkflows.test.ts` |

## Môi trường

Chrome trên bản build local với API mô phỏng, Admin/User, sáng/tối và 390×844, 1366×768, 1536×639, 1920×1080. Kiểm tra thêm ở 375×812 và bật chế độ giảm chuyển động trong ma trận. Ca xóa vĩnh viễn dùng bản ghi và tệp QA tạm, kiểm tra quyền, gửi lại và xác nhận tệp đối chứng còn nguyên. Không có thao tác xóa dữ liệu Linode.

Script kiểm thử trình duyệt và bằng chứng nằm ở `tmp/ui-review-6-browser.cjs` và `tmp/ui-review-6/tmp/ui-review-6-evidence/` trong workspace làm việc. JSON lưu số đo từng cấu hình, ảnh PNG lưu màn hình lưới và ô nhập tại 390×844 và 1366×768.

## Kết quả

| Mã | Trạng thái và bằng chứng |
| --- | --- |
| 45 | Đạt trong Chrome QA. Ô nhập rộng 708 px ở 1366/1536/1920, 234 px ở 390 và 219 px ở 375. Chiều cao 44 px khi rỗng, 92 px ở ba dòng và 144 px khi cần cuộn. Composer nằm trong viewport với hội thoại 10 và 50 lượt. |
| 21 | Đạt với thẻ READY mẫu. Cao 180–196 px, tiêu đề tối đa hai dòng, nút 44×44 px. Fixture có đủ ba mức quyền, bốn loại tệp, ngày hiệu lực và ngày hết hạn. |
| 11 | Đạt. Chrome đo khung ngoài trong suốt, viền 0 px và đủ bốn nút gợi ý trên mọi cấu hình. |
| 31 | Đạt cho các hộp thoại trong ma trận. Upload Admin có footer dạng hàng với nút cao 44 px. Form User, thời hạn, chia sẻ, thùng rác, bộ lọc mobile và hộp thoại hội thoại đã được mở thực tế. Đã kiểm Tab, Escape, trả focus và phản hồi sao chép. Chưa kiểm trạng thái riêng của mọi hộp phiên bản, quan hệ và tài khoản trong ma trận. |
| 28 | Ngoài phạm vi. |
| 08 | Đạt với fixture. Đã hủy đổi tên, thấy nút Lưu vô hiệu trong lúc chờ, đổi tên thành công, thấy lỗi 500 khi xóa và thử lại thành công. |
| 24 | Đạt trong mẫu. CTA đăng nhập có tương phản thấp nhất 5,17:1 qua mặc định, hover, nhấn và focus. Các mẫu focus có viền bàn phím. |
| 25 | Đạt trong mẫu. Tỷ lệ thấp nhất của nhóm tiêu đề thẻ, ô tìm, nhãn gợi ý và badge quyền là 6,37:1. |
| 42 | Đạt với fixture. Admin hủy mà không gửi yêu cầu, thấy lỗi khi API trả 500 rồi thu hồi thành công. User không có nút thu hồi. Bộ test HTTP chia sẻ chạy với dependency kiểm thử, không dùng liên kết thật. |
| 44 | Kiểm tra một phần. Đã kiểm hội thoại 10/50 lượt, liên kết trích dẫn theo vai trò, 500 rồi thử lại, thùng rác và dọn tệp QA. Chưa đánh giá WCAG toàn diện hoặc chạy luồng dữ liệu thật đầu cuối. |

Tổng cộng **120/120 phép kiểm tra trình duyệt** đạt ở 20 cấu hình. Lint, typecheck, **1.511 unit test**, **755 integration test** và build đạt. Đã dừng Chrome cùng web QA và xác nhận cổng 32766 được giải phóng.

## Nhóm tệp

- Hỏi đáp và lưới tài liệu ở `apps/web/src/app/{feature-pages,hub,review}.css` và `apps/web/src/components/{QuestionAnswerView,QuestionPrompts}.tsx`, `QuestionPrompts.module.css`.
- Dialog dùng chung ở `apps/web/src/components/{WorkspaceFormDialog,confirmAction,DocumentSubmissions,DocumentValidity,DocumentShareDialog,DocumentFileVersions,DocumentFiltersPanel,DocumentWorkflows,UserCreateDialog}.tsx` và các trang đăng nhập, tài liệu, danh mục, phòng ban và tài khoản Admin.
- Các mục kiểm tra hồi quy tập trung vào đăng nhập, lịch sử nổi, thùng rác, quyền, thời hạn và dark mode. Kết quả workbook của 35 mục đã đạt ở lần trước vẫn là nguồn tham chiếu cho các ca ngoài ma trận kiểm tra này.
