# Kế hoạch UI/UX Lucian cho AI Knowledge Hub

**Đã triển khai hạng mục đầu tiên: cải tiến Tìm và lọc trong Kho tài liệu trên điện thoại.** Hướng nhìn là nền phẳng, nhãn rõ, ít chuyển động, dùng bảng màu sáng/tối của NKS. Mẫu Lucian được chọn theo việc người dùng cần làm ở từng màn hình.

## Vấn đề quan sát được

- **Kho tài liệu.** Ở 375 px, tìm kiếm, sắp xếp và các nút lọc chiếm một khối lớn trước kết quả. Nút Bộ lọc mở thêm trường ngay trong trang. Khi tìm kiếm rỗng, thông báo nằm ở vùng kết quả còn thao tác Xóa bộ lọc nằm trong thanh lọc. Ảnh kho (`tmp/lucian-ui-audit/documents-375.png`) · Ảnh khi tìm kiếm rỗng (`tmp/lucian-ui-audit/tim-kiem-rong-375.png`)
- **Đọc tài liệu.** User và Admin dùng cùng thanh chế độ đọc. Hai đường dẫn chia sẻ dùng một giao diện riêng với tập hành động tùy quyền. Tab nội bộ đã hoạt động với phím mũi tên, nên ưu tiên làm rõ tab đang chọn và gợi ý cuộn ngang trên màn hình hẹp.
- **Hỏi đáp.** Ô nhập đã tự tăng chiều cao. Trên điện thoại, tiêu đề, nút lịch sử và nhóm câu hỏi gợi ý chiếm phần đáng kể của màn hình đầu. Hướng cải tiến là làm gọn phần phía trên và giúp người dùng nhận biết khi câu hỏi đang được gửi hoặc câu trả lời đang đến. Ảnh hiện tại (`tmp/lucian-ui-audit/ask-375.png`)
- **Vận hành.** Dashboard đã có số liệu tổng quan và khoảng thống kê. Phần có ích hơn để làm trước là chuyển trạng thái tải tệp, xử lý và duyệt tài liệu, cùng phản hồi khi một thao tác thất bại. Ảnh Dashboard hiện tại (`tmp/lucian-ui-audit/admin-metrics-1440.png`)

## Mẫu tương tác để xem

| Ưu tiên | Mẫu Lucian | Cách áp dụng cho NKS |
| --- | --- | --- |
| 1 | [#305 Filter drawer with live result count](https://lucianlabs.dev/uxui-prompt/#305) | Đưa bộ lọc nâng cao vào bảng mở từ cạnh dưới trên điện thoại. Dùng số điều kiện đang chọn và nút **Áp dụng**. Hiện tổng kết quả khi có phản hồi API tương ứng. |
| 1 | [#092 Empty search that loosens filters](https://lucianlabs.dev/uxui-prompt/#092) | Đặt **Bỏ bộ lọc** và **Sửa từ khóa** ngay cạnh thông báo rỗng. Bỏ lọc giữ từ khóa, rồi tải lại kết quả theo quyền đang có. |
| 2 | [#048 Swipe-linked underline tabs](https://lucianlabs.dev/uxui-prompt/#048) | Dùng gạch chân và tự cuộn để tab đang chọn luôn thấy được. Cuộn hoặc vuốt **hàng tab**. Vùng đọc PDF, bảng và văn bản giữ thao tác riêng. |
| 3 | [#452 AI prompt box](https://lucianlabs.dev/uxui-prompt/#452) | Tinh gọn ô hỏi và nút gửi, giữ câu hỏi nhiều dòng, tệp, trích dẫn và nguồn. Hiển thị trạng thái theo phản hồi đang có của ứng dụng. |
| 4 | [#083 Queue bar turning into progress](https://lucianlabs.dev/uxui-prompt/#083) | Phân biệt đang chờ, đang truyền tệp, máy chủ đang xử lý và hoàn tất. Hiện phần trăm ở bước hệ thống có số liệu. |
| 5 | [#254 Share dialog with link access](https://lucianlabs.dev/uxui-prompt/#254) | Đưa phạm vi liên kết, hạn dùng và quyền xem/tải hiện có lên đầu hộp thoại. Chọn chia sẻ ra ngoài là hành động rõ ràng của người có quyền. |
| 6 | [#072 Collapsing inline alerts](https://lucianlabs.dev/uxui-prompt/#072) | Thống nhất thông báo rỗng, lỗi tải và lỗi thao tác ở Tài khoản, Phòng ban, Danh mục, Nhật ký và chia sẻ. Lỗi biểu mẫu đặt cạnh trường liên quan. |
| Sau cùng | [#403 Email sign-in form](https://lucianlabs.dev/uxui-prompt/#403) | Tham khảo khoảng cách, nhãn và bố cục lỗi. Tiếp tục hỗ trợ tên đăng nhập hoặc email, tài khoản đã lưu và nút hiện mật khẩu. |

## Bản phác thảo hạng mục đầu tiên

```text
Kho tài liệu
[ Tên hoặc nội dung tài liệu          ] [ Tìm ]
[ Bộ lọc (2) ]  [ Sắp xếp ]  [ Lưới / Danh sách ]

Danh mục: Quy trình   ·   Loại tệp: PDF

Không tìm thấy tài liệu phù hợp
[ Bỏ bộ lọc ]  [ Sửa từ khóa ]
```

Khi bấm **Bộ lọc** trên điện thoại, bảng mở từ dưới và hiển thị các trường hiện có theo vai trò. **Hủy** đóng bảng và giữ lựa chọn đã áp dụng. **Áp dụng** cập nhật danh sách, đưa phân trang về trang 1 và trả tiêu điểm về nút Bộ lọc. **Bỏ bộ lọc** giữ từ khóa để người dùng tiếp tục tìm. Desktop dùng chung logic lọc với bố cục biểu mẫu hiện tại. Kho User tiếp tục tìm theo tên và nội dung, Kho Admin tiếp tục dùng phạm vi tìm theo tên hiện có.

Nghiệm thu hạng mục này bằng các ca có kết quả, không có kết quả, tải lỗi, hủy/ap dụng, bỏ lọc giữ từ khóa, chuyển lưới/danh sách, điều hướng bàn phím, Escape, zoom 200%, giảm chuyển động và hai giao diện màu. Kiểm tra các ca chưa đăng nhập, vai trò User/Admin và tài liệu ngoài quyền. Chạy lint, typecheck, unit, integration và build khi triển khai.

Mỗi lượt tiếp theo triển khai một nhóm theo thứ tự trong bảng. Trang chủ, điều hướng nhanh trên điện thoại, Hồ sơ, Dashboard, viewer PDF và trình phát âm thanh tiếp tục dùng bố cục hiện có trong kế hoạch này. Các mẫu được tích hợp theo component React/Next.js và CSS theme của NKS. Phạm vi đề xuất là frontend và dùng các API, mô hình quyền, nghiệp vụ chia sẻ và xử lý tài liệu hiện có.

## Phạm vi rà soát

| Nhóm | Đường dẫn |
| --- | --- |
| Trang vào | `/`, `/login`, `/profile` |
| Kho và tài liệu | `/documents`, `/documents/[documentId]`, `/admin/documents`, `/admin/documents/[documentId]` |
| Gửi và duyệt | `/documents/submissions`, `/admin/documents/submissions` |
| Hỏi đáp | `/ask`, `/admin/ask` |
| Chia sẻ | `/shares`, `/admin/shares`, `/s/[shareToken]`, `/public/documents/[shareToken]` |
| Vận hành | `/admin/metrics`, `/admin/users`, `/admin/users/[userId]`, `/admin/departments`, `/admin/categories`, `/admin/audit-logs` |
| Chuyển hướng | `/search` → `/documents`, `/admin/search` → `/admin/documents`, `/history` → `/ask`, `/admin/history` → `/admin/ask` |

Chrome local mở cả 25 đường dẫn bằng API mô phỏng ở 1.440 px sáng và 375 px tối. Trong 50 lượt đo, chiều rộng trang nằm trong viewport và bốn chuyển hướng đi đúng đích. Trang công khai cũng hiển thị trạng thái không thể mở với liên kết mô phỏng đã hết hạn. Đây là kiểm tra hiển thị và điều hướng trên bản local. Nghiệm thu production, tài khoản thật và dữ liệu PDF, âm thanh, Ollama thật cần một lượt kiểm tra riêng. Ảnh và kết quả trong thư mục tạm được lưu tại máy kiểm tra. Một số ảnh hiện chỉ báo Next.js dev ở góc màn hình.

Bốn ca tương tác ở 375 px đạt gồm tìm kiếm rỗng rồi xóa bộ lọc, chuyển tab tài liệu bằng phím mũi tên, ô Hỏi đáp tự tăng chiều cao và nút hiện/ẩn mật khẩu.

Kết quả theo từng đường dẫn (`tmp/lucian-ui-audit/ket-qua-trinh-duyet.json`) · Kết quả tương tác (`tmp/lucian-ui-audit/tuong-tac.json`) · [Thư viện Lucian UX/UI](https://lucianlabs.dev/uxui-prompt/)
