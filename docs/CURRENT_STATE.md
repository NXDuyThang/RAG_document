# Current State

## Tìm theo mã tài liệu

Ô tìm tại Kho tài liệu, Quản lý tài liệu và Chia sẻ nội bộ nhận mã đầy đủ hoặc một phần mã, không phân biệt hoa thường. Kho tài liệu ưu tiên kết quả trùng nguyên mã. Bộ lọc và quyền xem được áp dụng trước khi trả kết quả.

## Tìm tài liệu để chia sẻ nội bộ

Trang Chia sẻ nội bộ tìm theo tên hoặc mã tài liệu trong danh sách `READY` mà người dùng được xem. Kho dữ liệu khớp một phần mã không phân biệt hoa thường và nhận tên tiếng Việt có hoặc không dấu, kể cả tên lưu ở dạng Unicode tổ hợp. Mode tìm tên mặc định của API danh sách giữ hành vi cũ. Việc tìm kiếm và đếm kết quả dùng chung điều kiện quyền truy cập.

## Bản đọc PDF có bảng nhiều dòng và sơ đồ

Bản đọc dùng tọa độ của PDF gốc để phục hồi ô nhiều dòng khi dữ liệu cũ chỉ còn một cột. Phép phục hồi chỉ áp dụng khi khớp nội dung hàng và vị trí tiêu đề. Bản đọc nhận diện ranh giới của bảng danh bạ trong lưới liền kề. Với vùng sơ đồ nhận diện được, trình xem cắt vùng tương ứng từ ảnh trang PDF để giữ hướng mũi tên. Các thay đổi áp dụng khi dựng Bản đọc. Tệp gốc, các phiên bản lưu trữ và dữ liệu lập chỉ mục tiếp tục được dùng cho tải tệp, trích dẫn và RAG.

QA Chrome dùng bản sao dữ liệu Lam Hải và ảnh trang gốc, kiểm tra 6 PDF theo hai vai trò, hai giao diện và hai kích thước màn hình. LH-04 hiển thị 5 hàng × 3 cột, LH-05 hiển thị 7 × 3 và LH-21 hiển thị 8 × 3. LH-01, LH-11 và LH-17 lần lượt giữ các bảng 5 × 3, 12 × 4 và 9 × 4. 9 DOCX và 11 XLSX đã qua kiểm tra đọc cấu trúc. Kiểm thử tự động bổ sung ca ô nhiều dòng, hai cấu trúc liền nhau và kiểm tra lại quyền cùng phiên bản khi kho tệp lỗi.

## UI/UX lần 6

Ô nhập Hỏi đáp chiếm chiều rộng vùng chat đến 840 px và tự tăng chiều cao theo nội dung. Trang hội thoại mới hiển thị bốn câu gợi ý dạng danh sách. Lưới tài liệu giảm khoảng cách giữa các hàng thông tin và giữ vùng chạm 44 px. Các hộp thao tác dùng chung tiêu đề, nút đóng, thứ tự nút và xử lý bàn phím.

[Báo cáo QA lần 6](UIUX_REVIEW_6.md) ghi kết quả theo mã và phạm vi kiểm thử.

## UI/UX lần 5

Bản UI/UX lần 5 có form đăng nhập mới, menu nổi của lịch sử hỏi đáp, badge phân biệt quyền với trạng thái, cùng các điều chỉnh cho bản đọc, biểu mẫu, thông báo và màn hình quản trị. Admin có thể xóa vĩnh viễn tài liệu từ thùng rác sau khi xác nhận. API dùng thời điểm đưa vào thùng rác để kiểm tra thao tác, chặn tài liệu và âm thanh đang xử lý, đồng thời giữ thông tin dọn dẹp để thử lại khi lỗi.

[Báo cáo QA lần 5](UIUX_REVIEW_5.md) ghi kết quả theo mã từ workbook và môi trường đã dùng để kiểm thử.

## Gia hạn phiên theo hoạt động

Khi người dùng đang thao tác, API gia hạn mốc bất hoạt và cấp JWT mới trước khi JWT hiện tại hết hạn. Mốc bất hoạt vẫn là 5 phút. `JWT_ACCESS_TTL` là thời hạn của từng JWT trong phiên. MongoDB giữ hạn bất hoạt qua các tiến trình API. Nút **Đăng xuất** thu hồi phiên hiện tại và Web vẫn giữ nháp hỏi đáp trong luồng hết phiên như trước.

Lint, typecheck, production build, 1.505 unit test và 753 integration test đã đạt. Chrome với API mô phỏng xác nhận phiên hoạt động vượt hạn JWT ban đầu, dùng JWT mới khi hỏi đáp, tự hết phiên sau 5 phút bất hoạt và gửi thu hồi khi người dùng bấm **Đăng xuất**.

## Chỉnh sửa chia sẻ đang hoạt động trong Admin

Trang **Quản lý chia sẻ** có nút **Chỉnh sửa** trên các hàng **Đang hoạt động**. Admin có thể cập nhật quyền tải bản gốc, quyền âm thanh và thời hạn trong hộp thoại dùng lại cấu hình đã lưu. Cập nhật giữ URL, giữ mốc hết hạn khi không sửa thời hạn và yêu cầu xác nhận công khai. Backend cập nhật đúng ID liên kết, từ chối liên kết đã hết hiệu lực hoặc bị thay thế trong lúc chỉnh sửa.

Lint, typecheck, production build, 1.501 unit test và 751 integration test đã đạt. Chrome với API mô phỏng kiểm tra nút theo trạng thái, đổi quyền, giữ URL và thời hạn, từ chối chỉnh sửa liên kết đã thay thế, trả tiêu điểm khi đóng và hộp thoại ở chiều rộng 375 px.

## Tiếp tục hội thoại trong tab Hỏi đáp tài liệu

Tab Hỏi đáp dùng tối đa 10 lượt và 12.000 ký tự để hiểu câu hỏi tiếp nối trong tài liệu đang mở. Trình duyệt lưu mã phiên theo tài khoản và tài liệu, rồi tải lại lịch sử từ API khi mở lại tab. Nút **Hỏi mới** bắt đầu phiên mới. Hỏi đáp chung có giới hạn riêng.

Lint, typecheck, production build, 1.501 unit test và 746 integration test đã đạt. Chrome với API mô phỏng kiểm tra tải lại trang, đổi mục, mở tab mới, thử lại khi tải lịch sử lỗi, tách phiên giữa hai tài liệu và hai tài khoản, và **Hỏi mới**.

## Thông tin bắt buộc khi tải tài liệu

Tên, mã, danh mục và phòng ban phụ trách là bắt buộc khi tải trực tiếp, gửi mới hoặc gửi lại để duyệt. Cả form và API chặn tên hoặc mã chỉ gồm khoảng trắng. Hộp thoại mở với phòng ban đang hoạt động của User hoặc phòng Tài chính cho Admin. Có thể đổi phòng ban trước khi gửi. Nếu phòng mặc định không khả dụng, hộp thoại để trống để chọn.

Chrome với API mô phỏng xác nhận cả hai vai trò có thể đổi phòng ban và gửi lựa chọn mới. Lint, typecheck, 1.496 unit test và build đạt. Bản kiểm tra tách riêng gồm commit nền và thay đổi upload đạt 745 integration test. Lần chạy trên workspace có một ca Hỏi đáp ngoài phạm vi thay đổi này không đạt.

## Hỏi đáp theo phạm vi tài liệu nội bộ

Chatbot nhận diện cả lượt hỏi để xử lý lời chào, tra cứu, hỏi tiếp, làm rõ và từ chối yêu cầu ngoài phạm vi. Lượt hỏi tiếp dùng lịch sử cùng tài khoản và phiên để diễn giải, rồi truy xuất bằng chứng theo quyền hiện tại. Chatbot từ chối tạo mã, mã giả, script và lệnh thực thi. Chính sách dùng chung cho RAG trực tiếp, Agent chỉ đọc và tệp đính kèm. SSE gửi tiến độ và kết quả đã kiểm tra. Giao diện hiển thị số nguồn theo tài liệu và báo riêng khi dịch vụ tạm thời không tra cứu được.

Lint, typecheck, production build, 1.495 unit test và bộ integration 742 ca đã đạt. Suite hội thoại chạy lại đạt 42 ca, gồm hai ca bổ sung kiểm tra nguồn mâu thuẫn và câu hỏi trùng từ khóa nhưng thiếu chứng cứ. Các ca RAG dùng provider và truy xuất giả lập. Chưa đánh giá chất lượng trả lời trên OpenAI hoặc Ollama thật.

## Đăng nhập, phiên hoạt động và câu hỏi gợi ý

Nút Chuyển tài khoản dùng Lucian #037, hiển thị avatar và tên đang chọn. Menu hỗ trợ chọn hoặc xóa tài khoản đã ghi nhớ, mở lại ô tên đăng nhập và thao tác bằng bàn phím. Thông báo hết phiên, sai thông tin đăng nhập và phản hồi chậm dùng Lucian #072. Đóng thông báo đưa tiêu điểm về ô cần thao tác.

Đã kiểm tra bản build trên Chrome ở giao diện sáng 375 px và tối 1.440 px với API mô phỏng, gồm chọn và xóa tài khoản, điều hướng bằng phím mũi tên, đóng bằng Escape hoặc bấm ra ngoài, báo lỗi, hết thời gian chờ và thử đăng nhập lại. Lint, typecheck, 1.499 unit test, 733 integration test và production build đạt.

Trang đăng nhập dùng các ô nhãn nổi, nút hiện mật khẩu và trạng thái gửi của Lucian #403. Nút câu hỏi gợi ý giữ màu chữ rõ khi rê chuột hoặc nhận tiêu điểm bàn phím trong cả giao diện sáng và tối.

Web tự đăng xuất sau 5 phút không hoạt động. Khi hết phiên, nháp câu hỏi có thể khôi phục sau khi đăng nhập lại đúng tài khoản. Xem mục **Gia hạn phiên theo hoạt động** về cách JWT được cấp lại hiện nay.

Lint, typecheck, 1.499 unit test, 733 integration test và production build đã đạt. Chrome với API mô phỏng kiểm tra đăng nhập, hiển thị mật khẩu bằng bàn phím, giao diện 375 px, chế độ giảm chuyển động, câu hỏi sáng/tối và luồng vượt 15 phút khi có hoạt động rồi hết phiên sau 5 phút bất hoạt.

## Hiệu ứng phản hồi, đánh dấu và thông báo

Nút đánh giá hữu ích dùng trái tim Lucian #022 và chạy hiệu ứng sau khi lưu thành công. Nút đánh dấu tài liệu dùng dải ruy băng #012 trên kho dạng lưới, danh sách, kệ cá nhân và trang chi tiết. Chuông #074 mở danh sách ngay dưới nút và rung khi số thông báo chưa đọc tăng. Nhấn lại chuông, nhấn Escape hoặc bấm ra ngoài để đóng.

Ba thành phần lấy trạng thái từ API hiện có và hỗ trợ chế độ giảm chuyển động.

Đã kiểm tra Chrome ở 320, 375 và 1.440 px với API mô phỏng, gồm phản hồi và đánh dấu thất bại rồi thử lại, gửi lại cùng đánh giá, đóng thông báo bằng bàn phím và đánh dấu đã đọc. Lint, typecheck, 1.499 unit test, 732 integration test và production build đã đạt.

## Tìm và lọc trong Kho tài liệu

Kho User và Admin dùng bộ lọc nâng cao mở ở mép dưới trên màn hình rộng tối đa 760 px. Hủy hoặc Escape giữ nguyên lựa chọn trước khi mở. Áp dụng đưa danh sách về trang đầu và trả tiêu điểm về nút Bộ lọc. Các điều kiện đã áp dụng có thể bỏ từng mục ngay dưới thanh tìm kiếm.

Khi kết quả rỗng, người dùng có thể sửa từ khóa hoặc bỏ toàn bộ điều kiện lọc nâng cao mà vẫn giữ từ khóa và cách sắp xếp. Số kết quả trong bảng lọc phản ánh lần tìm kiếm đã áp dụng. Giao diện dùng mẫu Lucian #305 và #092, với API và phạm vi tìm kiếm User/Admin hiện có. Đây là hạng mục đầu tiên trong [kế hoạch UI/UX Lucian](UI_UX_LUCIAN_PLAN.md).

Lint, typecheck, 1.499 unit test, 732 integration test và production build đã đạt. Chromium kiểm tra bản build với API mô phỏng ở 320, 375 và 1.440 px, gồm mở/hủy/áp dụng bộ lọc, trả tiêu điểm, bỏ lọc giữ từ khóa, điều hướng khi chưa đăng nhập và thử lại sau lỗi tìm kiếm.

## Hỏi đáp bằng ngôn ngữ tự nhiên

Ô hỏi đáp nhận câu hỏi dài hơn 3.000 ký tự, giữ cả câu trong nháp và cho phép hỏi lại ngay sau khi lượt trước hoàn tất. Yêu cầu tóm tắt lại cùng nguồn được xử lý thành lượt mới. Model nhận lời người dùng cùng câu hỏi đã diễn giải để chọn độ chi tiết và cách diễn đạt. Phản hồi có thể trả lời từng phần theo bằng chứng và nêu rõ phần chưa có nguồn. Quyền truy cập, trạng thái READY, phạm vi tài liệu đang mở, trích dẫn và ngân sách vận hành vẫn áp dụng.

## Hiển thị bộ tài liệu Lam Hải

Bản đọc trên web của `LH-01`–`LH-26` bỏ khối giới thiệu gồm tiêu đề lặp, số trang nguồn và lời giải thích dàn trang khỏi đầu nội dung. Tiêu đề được in đậm, tiêu đề mục gạch chân nhẹ, ghi chú in nghiêng và bảng dữ liệu có hàng tiêu đề rõ hơn. Giữ tên sheet, khả năng đổi sheet, tìm kiếm trong nội dung và mã đối chiếu về trang nguồn cho cả User và Admin.

Đã kiểm tra bằng Chrome với dữ liệu mẫu PDF, DOCX và XLSX ở 375 px và 1.440 px, gồm cuộn bảng, đổi sheet, tô từ khóa và một tài liệu ngoài dải mã Lam Hải. Lint, typecheck, 1.495 unit test, 742 integration test và build đạt.

## Chia sẻ từ kho tài liệu và thêm tài khoản

Tài liệu READY có nút chia sẻ ở thẻ, dòng và kệ cá nhân. Hộp thoại dùng quyền chia sẻ hiện có. Nút đánh dấu hiển thị biểu tượng với màu trạng thái và giữ chỉ báo khi dùng bàn phím.

Chia sẻ, đánh dấu và tải xuống hoặc chuyển vào thùng rác dùng cùng kích thước và nằm ngang trên thẻ lẫn dòng tài liệu. Nền tương tác lấy màu của giao diện sáng/tối. Các liên kết trình bày như nút được bỏ gạch chân. Đã kiểm tra nhóm nút trên Chromium ở 320 px và 1.280 px với hai vai trò và hai giao diện màu.

Trang Tài khoản mở một hộp thoại cho thêm từng tài khoản hoặc thêm hàng loạt. Nhập CSV/TSV UTF-8 được xác thực và xem trước ở trình duyệt, rồi gửi dữ liệu qua API hiện có. Tệp nhập giới hạn 100 KiB và tối đa 50 tài khoản mỗi lần.

Lint, typecheck, 1.499 unit test, 729 integration test và production build đã đạt. Kiểm tra trình duyệt với API mô phỏng bao gồm nút chia sẻ ở lưới và danh sách, quyền chia sẻ của User/Admin, tạo tài khoản đơn, nhập CSV và giữ dòng bị trùng.

## Giao diện điện thoại và bảo vệ HTTP

Workspace điện thoại có thanh truy cập nhanh, menu cho các trang còn lại, tiêu đề gọn và vùng bấm phù hợp thao tác chạm. Trang hỏi đáp ưu tiên khung hội thoại và cho mở lịch sử theo yêu cầu. Desktop giữ thanh điều hướng bên trái.

API kiểm soát tốc độ theo IP, chỉ tin proxy loopback trong production, giới hạn origin và JSON trước khi xử lý. Web đặt security headers, giới hạn body đăng nhập và chuyển tiếp thời gian chờ khi bị rate limit. Mẫu Nginx bổ sung giới hạn tại reverse proxy. Các gói runtime có bản vá được cập nhật, bao gồm Next.js, MongoDB driver, Multer và SheetJS. Runtime tối thiểu là Node.js 22.

Lint, typecheck, 1.497 unit test, 729 integration test và production build đã đạt. Chromium kiểm tra điều hướng, menu, lịch sử hỏi đáp và chiều rộng ở viewport 320, 390, 760 và 1.280 px với API mô phỏng. `npm audit --omit=dev` báo 0 cảnh báo ở dependency runtime tại thời điểm kiểm tra.

## Phản hồi khi thiếu thông tin hoặc nguồn hỏi đáp

Tab Hỏi đáp của tài liệu dùng tài liệu đang mở làm phạm vi tra cứu. Nếu bộ phân tích đề nghị làm rõ nguồn cho một câu hỏi nội dung, hệ thống thử truy xuất trong phạm vi đó. Yêu cầu chỉ đích danh tài liệu khác nhận hướng dẫn chuyển tài liệu. Kiểm tra quyền đọc và phiên bản vẫn thực hiện trước khi dùng nguồn.

Hỏi đáp chung hỏi tên hoặc mã một lần khi người dùng yêu cầu tóm tắt mà chưa chỉ định nguồn. Nếu thông tin bổ sung chưa khớp đủ tài liệu được phép đọc, hệ thống báo kết quả tra cứu và chỉ đường đến kho. Người dùng có thể gửi mã đã sửa trong cùng hội thoại. Các ca hồi quy gồm tên nguồn do bộ phân tích suy diễn, mã không tồn tại, nguồn ngoài quyền và câu hỏi mới khi đang chờ bổ sung nguồn.

## CI/CD cho Akamai Linode (2026-12-18)

Workflow GitHub Actions kiểm tra pull request và `main` bằng lint, typecheck, unit test, integration test và production build. Job production nhận commit đã kiểm tra qua SSH, chuyển sang release mới và quay về bản trước nếu kiểm tra HTTPS thất bại. Cấu hình VPS và GitHub nằm trong `docs/HANDOFF.md`.

Lượt CI đầu tiên phát hiện bài kiểm tra launcher phụ thuộc vào `.env` của máy phát triển. Bài kiểm tra hiện tự tạo `.env` trong thư mục tạm và chạy launcher thật với cổng API đang bận. Lint, typecheck, 1.496 unit test, 720 integration test và build production với `NEXT_PUBLIC_API_BASE_URL=/api/v1` đã đạt trên Windows.

Đã xác minh khóa SSH CI đăng nhập được bằng tài khoản `ragdeploy` và đã kiểm tra cú pháp workflow và Bash. Chưa xác minh deploy production đầu tiên.

## Tên cột và vị trí dòng trong chỉ mục Excel (2026-12-18)

Bộ chuẩn hóa bảng xác định lại tiêu đề cột khi dòng đầu của trang tính là tiêu đề gộp. Ô còn giữ tọa độ được quy về đúng dòng Excel, kể cả khi có dòng trống. Mỗi đoạn dùng tên cột, tên bảng khi có tiêu đề gộp và số dòng nguồn. Các trang tính có cùng bộ cột được xử lý độc lập.

Đã lập chỉ mục lại 11 bảng tính Lam Hải từ nội dung có cấu trúc đã lưu. Tất cả về trạng thái READY. Trong mẫu 10 câu tự tìm nguồn, số câu đúng đủ tăng từ 6 lên 10 và 9 câu dẫn đủ mã nguồn chuẩn. LH-Q198 còn thiếu trích dẫn LH-08. Lint, typecheck, 1.496 unit test, 720 integration test và build đạt.

Trên 190 câu còn lại, Hit Rate@5 của Keyword, Vector và Hybrid lần lượt là 66,8%, 90,5% và 94,7%. GPT-6 Luna chấm tự động 139 câu đúng đủ, 18 câu đúng một phần và 33 câu sai hoặc chưa trả lời. P95 đo qua API là 4,43 giây với tối đa 3 lượt hỏi đồng thời. Báo cáo và bảng chi tiết nằm ở `tmp/lamhai-ket-qua-190.md` và `tmp/lamhai-chi-tiet-190.csv`. Đã dừng API thử.

## Tự tìm nguồn cho câu hỏi nội dung độc lập (2026-12-18)

Hướng dẫn bộ phân tích RAG chọn truy xuất trong phạm vi được phép cho câu hỏi nội bộ rõ nghĩa khi người dùng chưa chỉ định nguồn. Mã nghiệp vụ được giữ trong câu hỏi để truy xuất. Hỏi làm rõ vẫn áp dụng cho tham chiếu thiếu ngữ cảnh.

Chạy lại 10 câu Lam Hải bằng GPT-6 Luna với quyền Admin. Số câu đúng đủ tăng từ 3 lên 6. Hai câu đúng một phần và hai câu báo thiếu thông tin sau truy xuất. Số câu hỏi lại tên hoặc mã tài liệu giảm từ 7 xuống 0. Báo cáo mẫu nằm tại `tmp/lamhai-so-sanh-truoc-sau.md`. Lint, typecheck, 1.495 unit test, 720 integration test và build đạt. Đã dừng API thử.

## Điều hướng khi chưa đăng nhập (2026-12-17)

Giao diện kiểm tra phiên tại layout gốc trước khi hiển thị trang nội bộ, kể cả khi mở URL trực tiếp. Người chưa đăng nhập được chuyển đến trang đăng nhập với `returnTo` giữ đường dẫn, tham số và phần neo. Trang chuyển hướng cũ đưa người dùng đến trang đích trước khi kiểm tra phiên. Các liên kết chia sẻ công khai vẫn mở được trong phiên khách. Backend tiếp tục xác thực và kiểm tra quyền.

Đã chạy lại 125 ca Chương 4 trên Chrome, gồm 117 ca với API mẫu và 8 ca qua Express chạy thật. Cả 125 ca đạt, gồm 11 ca chuyển hướng từng lỗi. Lint, typecheck, 1.495 unit, 720 integration và production build đạt.

## Dán tệp và ảnh trong Hỏi đáp chung (2026-12-17)

Ô soạn thảo nhận ảnh PNG/JPEG và tệp hỗ trợ qua thao tác dán khi trình duyệt cung cấp byte từ clipboard. Chọn và dán dùng chung danh sách đính kèm, chống thêm bản trùng, báo định dạng không hỗ trợ, và chỉ tải tệp khi gửi câu hỏi. Clipboard có văn bản tiếp tục dùng thao tác dán mặc định.

Lint, typecheck, 1.481 unit, 720 integration và build đạt. Chromium với clipboard giả lập xác nhận dán ảnh, tệp, chữ, xử lý trùng và định dạng không hỗ trợ, giữ bản nháp, gửi đúng một lần và đặt lại khi hỏi mới. Đã đóng trình duyệt, dừng máy chủ thử và xác nhận cổng 3311 trống.

## Model cho hỏi đáp đính kèm (2026-12-17)

Hỏi đáp đính kèm dùng cùng nhà cung cấp sinh câu trả lời, timeout và ngân sách đầu ra với Hỏi đáp chung. Cấu hình local chọn OpenAI GPT-6 Luna. Tài liệu văn bản được trích xuất và giới hạn tại API. PNG và JPEG đi qua Responses API dạng `input_image` với `store: false`. Ollama tiếp tục hỗ trợ cùng định dạng đầu vào khi chọn nhà cung cấp Ollama.

Thử GPT-6 Luna thật với một tệp chữ và một PNG tổng hợp trong cùng lượt, kiểm tra đúng mã, hình dạng, màu và hai tệp nguồn. Lint, typecheck, 1.481 unit, 720 integration và production build đạt.

## Hỏi đáp với tệp đính kèm (2026-12-17)

Trang hỏi đáp chung của User và Admin nhận PDF có lớp chữ, DOCX, TXT, MD, PNG và JPEG. Tệp đang chọn có thể dùng trong lượt tiếp theo. Bộ đọc trích văn bản, giới hạn đoạn gửi đi và gửi dữ liệu ảnh qua Ollama để hỏi về chữ, hình hoặc sơ đồ. Tệp gốc và phản hồi đính kèm không được lưu vào kho, Atlas hay lịch sử, và danh sách tệp đặt lại khi mở hội thoại khác. Xem giới hạn và cách cấu hình tại HANDOFF.

Lint và typecheck đạt. 1.480 unit và 720 integration đạt. Lượt unit đầu có một timeout OCR khi chạy song song, chạy lại đầy đủ đạt. Production build đạt. Trình duyệt kiểm tra chọn tệp, hỏi hai lần và bỏ tệp để quay về kho. Ollama thật đọc được mã RAG402 từ PDF mẫu và nhận diện hình tròn đỏ từ PNG mẫu. Máy chủ thử trên cổng 3311 và Ollama thử trên 11434 đã dừng.

## Hiển thị câu trả lời hỏi đáp (2026-12-15)

QuestionAnswerView hiển thị nội dung câu trả lời trực tiếp trong lượt mới và lịch sử, bỏ nhãn trạng thái và tiêu đề trợ lý lặp lại trong từng ô. Nguồn trích dẫn, thao tác tin nhắn và thông báo lỗi tải vẫn khả dụng. Không đổi hợp đồng API.

Lint, typecheck, 1.480 unit, 715 integration và production build đạt. Trình duyệt kiểm tra chín lượt mới và lịch sử, liên kết nguồn và nút gửi lại với API giả lập. Đã đóng trình duyệt và dừng máy chủ thử trên cổng 3311.

## Trả lời tin nhắn hỏi đáp (2026-12-15)

Thêm nút Trả lời vào câu hỏi và câu trả lời đã có trong QuestionAnswerView. Có đoạn trích trước khi gửi và trên tin nhắn vừa gửi, giữ câu đang soạn, cho bỏ đoạn trích và đặt lại khi đổi phiên. Dùng `context_chat_id` hiện có, giữ session và phạm vi tài liệu. Khi lỗi mạng, gửi lại giữ tham chiếu. Nếu tham chiếu hết hạn, cho gửi lại trong cùng phiên mà không kèm đoạn trích. Đoạn trích hiển thị trong phiên giao diện đang mở, chưa lưu vào bản ghi lịch sử.

Lint, typecheck, 1.480 unit, 715 integration và production build đạt. Các bài kiểm tra sẵn có bao phủ định dạng ID, phiên, chủ sở hữu, hết hạn, quyền và phạm vi tài liệu. Trình duyệt với API giả lập kiểm tra mở lượt cũ, trích câu hỏi và câu trả lời, hủy, lỗi 503 và 404, đổi phiên trên mobile 375 px, và nút Trả lời Admin desktop ở hai giao diện sáng/tối. Đóng trình duyệt và máy chủ thử nghiệm cổng 3311.

## VieNeu thêm giọng và thử Turbo GPU (2026-12-15)

Danh mục local có 11 giọng Nano CPU và 7 giọng Turbo CUDA. Minh Quân Nano vẫn mặc định. Route giữ ID cũ và thêm ID nhóm `vieneu__gpu__`. CPU và GPU chia sẻ FIFO và xử lý mỗi lần một tiến trình. Bản đã lưu tiếp tục phát được. Cài runtime CUDA riêng và model/codec theo revision cố định. Thiết lập ba biến `VIENEU_GPU_*` trong .env local. API dev tự nạp lại cấu hình và health HTTP 200. VPS CPU giữ cấu hình Nano hiện có.

Thử trên GTX 1650 Max-Q 4 GB với cùng ba đoạn tiếng Việt tổng hợp và giọng Mai Anh. Nano CPU 23,05 giây tổng, nạp 3,79 giây, hai đoạn sau 6,52 và 6,00 giây. Turbo GPU 148,68 giây tổng trong lượt đầu, nạp 106,70 giây, hai đoạn sau 9,76 và 9,69 giây. Khi Ollama qwen3.5:4b chạy một request mẫu, Turbo tạo WAV ngắn trong 22,47 giây kể cả nạp; Ollama trả 160 token trong 78,47 giây. Bài thử đồng thời chỉ dùng đoạn ngắn và không đủ để kết luận tốc độ toàn bộ trên VPS. Xác nhận WAV thực qua provider từ cấu hình local với Ái Hân CPU và Trúc Ly GPU.

Lint, typecheck, 1.473 unit, 715 integration và build đạt. Kiểm cuối 144 ca provider/worker/env đạt. OpenAPI và git diff --check đạt. Đóng Ollama thử nghiệm và runner; các cổng thử 11434/63510 trống sau kiểm tra. Ghi hướng dẫn cài ở scripts/vieneu/README.md. Không dùng tài liệu thật cho bài đo và không cần migration.

## Điều hướng từ trang chủ theo vai trò (2026-12-15)

Hai nút Kho tài liệu và Hỏi đáp với AI mở `/admin/documents` và `/admin/ask` cho Admin, `/documents` và `/ask` cho User. Các trang kiểm tra phiên trước khi hiển thị; form đăng nhập lấy một giá trị `returnTo` từ URL hiện hành và dùng vai trò API trả về. Liên kết chi tiết và chế độ xem cá nhân giữ đường dẫn riêng. Bản nháp `/ask` của cùng tài khoản có thể mở lại ở `/admin/ask`.

Thêm bảy ca vào `authNavigation.test.ts` và `sessionRecovery.test.ts`. Chrome với API giả lập xác nhận cả hai nút cho cả hai vai trò, với phiên có sẵn và khi cần đăng nhập, cùng đường dẫn Admin bị từ chối cho User, chế độ Đã đánh dấu và tham số đích trùng. Đã đóng Chrome và máy chủ thử, xác nhận các cổng 54319, 65517 và 49253 trống.

Lint, typecheck, build, 1.480 ca unit và 715 ca integration đều đạt. Hai ca OCR hết giờ trong lượt chạy đồng thời đầu tiên và đạt khi chạy lại bộ unit.

## Giao diện hỏi đáp, chia sẻ và nhật ký (2026-12-15)

Dùng Segoe UI cho bốn nhóm trang, bổ sung icon cho thao tác, trạng thái và điều hướng. Hỏi đáp tách lịch sử khỏi khung hội thoại. Quản lý chia sẻ có tổng số liên kết theo trạng thái và nhóm quyền, thời hạn trong bảng. Nhật ký tách bộ lọc và kết quả. Tài liệu công khai có tiêu đề nổi bật và bố cục riêng cho mô tả, chi tiết, nội dung và liên kết. Chia sẻ nội bộ có bố cục hướng dẫn riêng. API, mô hình dữ liệu và quyền truy cập giữ nguyên.

`npm run lint`, `npm run typecheck`, `npm run test` (1.470 ca), `npm run test:integration` (715 ca) và `npm run build` đều đạt. Chrome với API giả lập kiểm tra bảy đường dẫn ở 360, 768 và 1.440 px trong giao diện sáng/tối, cùng các thao tác lịch sử và gửi câu hỏi, sắp xếp/sao chép/thu hồi chia sẻ, lọc và mở chi tiết nhật ký, đổi tab tài liệu, liên kết hết hạn và quyền tải. Đã dừng Chrome và máy chủ thử, xác nhận cổng 56960 trống.

## Giao diện Dashboard, Kho tài liệu và Duyệt tài liệu của Admin — 2026-12-15

- Dashboard bỏ danh sách “Phản hồi chưa chính xác” và thao tác xem xét từng mục. Biểu đồ tổng hợp số lượt đánh giá hữu ích và chưa hữu ích. Bộ chọn khoảng thời gian nằm trong phần lượt đọc tài liệu.
- Kho tài liệu đưa nút tải lên vào đầu trang và gom các bộ lọc. Duyệt tài liệu đưa lọc trạng thái và làm mới lên cùng thanh công cụ, ưu tiên nút duyệt hoặc từ chối, dùng thẻ cho danh sách bản gửi trên màn hình hẹp. Ba trang dùng `admin-workspace.css`, Segoe UI Variable và bộ icon SVG hiện có.
- Lint, typecheck, build, 1.470 unit test và 715 integration test đều đạt. Ca PDF bị hết thời gian khi unit test chạy cùng bản build đã qua trong lượt chạy riêng.
- Chrome với API giả lập đạt 15 lượt kiểm tra ở 320, 375, 768, 1.280 và 1.366 px. Đã thử giao diện sáng/tối, đổi khoảng thống kê, lọc tài liệu, chuyển lưới/danh sách, mở hộp thoại tải lên bằng bàn phím, xem thùng rác, lọc bản gửi và duyệt tài liệu. Cả ba trang không tràn ngang toàn trang. Chrome và máy chủ thử đã dừng, xác nhận các cổng thử đã được giải phóng.

## Giao diện phòng ban và tài khoản (2026-12-15)

Sắp lại danh sách quản trị với kiểu chữ, biểu tượng và màu trạng thái dùng chung. Phòng ban có số lượng theo trạng thái, tên và mã trên cùng một ô, nút tạo ở cạnh tiêu đề và nút khóa hoặc mở khóa có nhãn theo từng phòng. Tài khoản gom tìm kiếm và bộ lọc, làm rõ vai trò và phân trang. Bảng tài khoản cuộn ngang trong khung riêng trên màn hình nhỏ.

Lint, typecheck, build và 715 integration tests đạt. Lần chạy unit toàn bộ đạt 1.468/1.470. Ca OCR PDF hết thời gian trong lần chạy toàn bộ nhưng đạt khi chạy lại riêng. Ca dừng cây tiến trình Windows trong `devLauncher.test.ts` vẫn lỗi khi chạy lại. Kịch bản Chrome tạm `tmp/directory-review.cjs` dùng API giả lập kiểm tra giao diện sáng và tối ở 320, 768 và 1.280 px, gồm tạo và khóa phòng ban, tìm kiếm, bộ lọc, phân trang và mở form tạo tài khoản. Đã đóng Chrome và máy chủ thử, xác nhận các cổng thử đều trống.

## Hỏi đáp — câu hỏi có sẵn (2026-12-14)

Dùng QuestionPrompts cho Hỏi đáp chung và tài liệu, mỗi câu là một dòng không khung kèm icon và mũi tên. Giữ gửi ngay ở trang chung và điền bản nháp trong tài liệu. Không đổi API. Bản sao `tmp/prompts-1797240255515` đạt lint, typecheck, build, 1.470 unit và 715 integration tests. Chrome với API giả lập đã thử chọn bằng Enter, kiểm tra xuống dòng và vùng bấm ở 360, 390, 1150 và 1280 px. Đã tắt máy chủ và trình duyệt thử, cổng 63940 trống.

## Tab Nội dung — 2026-12-14

Chỉnh document-controls.css, SourceDocumentReader.tsx và hai trang chi tiết Admin/User. Bổ sung Bản đọc khi có văn bản, giữ mặc định Bản gốc theo F03. Chrome với PDF và API giả lập đã chuyển qua lại ở 1280 và 390 px, cỡ chữ thân bài lần lượt 17,92 và 16 px, không tràn ngang. Bản sao `tmp/fonts-1797239725823` đạt lint, typecheck, build, 1.470 unit và 715 integration tests. Đã dừng trình duyệt và máy chủ thử, cổng 56374 trống.

## Giao diện kho tài liệu và phản hồi — 2026-12-14

Gom thao tác theo dõi, đánh dấu, chia sẻ, tải bản gốc và quay lại trên thanh chung. Dãy tab hỗ trợ phím mũi tên, Home, End. Nút bút chì sửa khoảng hiệu lực. Khi có nhiều phiên bản, biểu mẫu tải lên thu gọn để ưu tiên đối chiếu. Sửa lỗi thanh tìm kiếm bị cắt ở tablet và nút lưới/danh sách bị ẩn icon trên điện thoại. Sắp lại thùng rác, duyệt tài liệu và bộ lọc phản hồi. Không thay API hoặc dữ liệu.

Kiểm tra trong `tmp/controls-1797238874809` đạt lint, typecheck, build, 1.470 unit và 715 integration tests. Sau chỉnh sửa cuối cho hai nút lưới/danh sách đã chạy lại lint, typecheck, build và Chrome. Kịch bản tạm review.cjs dùng API giả lập kiểm tra giao diện sáng/tối, bàn phím, theo dõi, sửa ngày, chuyển dạng hiển thị, mở thùng rác, xem chênh lệch và đánh dấu phản hồi. 10 trường hợp giao diện từ 320 đến 1366 px. Không thêm dependency hoặc khởi động dịch vụ thật.

## F03 và F08 — Bốn chức năng còn lại (2026-12-14)

Theo yêu cầu triển khai toàn bộ phần còn lại, bổ sung thùng rác có khôi phục, theo dõi cập nhật qua chuông, so sánh hai tệp phiên bản và quản lý trạng thái xem xét theo lý do phản hồi tiêu cực. Phạm vi, giới hạn và cách vận hành trong F03, F08 và HANDOFF. API DELETE cũ vẫn dọn tệp. Không phục hồi được những bản đã dọn trước đó.

Kiểm tra trong `tmp/workflows-1797238069541` đạt lint, typecheck, build, 114 suite unit với 1.470 test và 32 suite integration với 715 test. Thêm 5 unit và 4 integration. Chrome dùng API giả lập để thử theo dõi, so sánh, khôi phục và đánh dấu đã xem trên mobile. Đã dừng Chrome và máy chủ thử, cổng 65174 và 61669 trống. Đã kiểm tra YAML và tham chiếu OpenAPI. Chưa thử với MongoDB Atlas và storage thật, chưa triển khai lên máy chủ.

## F03 — Rà soát hiển thị tài liệu cho User (2026-12-14)

- Sửa trạng thái lỗi/rỗng, thử tải lại nội dung; tự lấy nội dung khi tài liệu chuyển READY; hủy request khi đổi trang, bỏ phản hồi đến muộn. Lỗi quyền không giữ lại nội dung cũ. Danh sách không còn giữ thẻ cũ khi bộ lọc mới tải lỗi; tải bản gốc không kẹt busy khi mất mạng.
- Shared reader xử lý timeout toàn fetch/body, lỗi ảnh/worker/trang PDF và retry; preview401/403 không hiện fallback cached. Sửa trước/sau PDF ở trang cuối ngắn; giữ highlight/liên kết và bảng/sheet XLSX. Ẩn chữ OCR legacy dưới ảnh Word, giữ text PDF scan. Sửa nền tab/khung liên quan theo theme, ưu tiên nội dung trên mobile và tương phản nút Xóa tìm nội dung.
- Module mới: documentResource.ts và pdfPageNavigation.ts; kiểm thử tương ứng thêm10 và5case, documentPresentation thêm1case policy ảnh. Files chính: User documents list/detail, SourceDocumentReader, PaginatedPdfViewer, StructuredDocumentPresentation, documentPresentation, document-actions.css. Đồng bộ F03/HANDOFF/CODEBASE_MAP. Không đổi API/schema, không dependency mới.
- Đã chạy lint/typecheck PASS; unit112suites/1460tests và integration31suites/710tests PASS tại checkpoint kiểm tra reader. Full build cuối PASS trong tmp/audio-long-build theo user-reader-build-final.log,564sourcefiles không đổi trong build; gồm các thay đổi đồng thời có sẵn trong workspace. Build đầu cuối lượt gặp contracts/dist cũ qua junction, đã build lại contracts và chạy lại full build thành công, không sửa nghiệp vụ ngoài phạm vi. git diff --check PASS.
- Browser kiểm thử API giả lập PDF/DOC/DOCX/XLSX/TXT/MD, desktop/mobile, sáng/tối, lỗi mạng/nội dung/ảnh/quyền, READY transition, PDF trước/sau/highlight/link. Đọc Atlas chỉ READ:11tài liệu PUBLIC+READY có nội dung đã lưu,22lượt desktop/mobile không tràn ngang; không ghi dữ liệu, reprocess hoặc gọi AI trả phí. Không đối chiếu từng trang với tệp gốc, ảnh/original trong fixture thật dùng fallback; không khẳng định toàn bộ tài liệu riêng tư hay độ khớp bản gốc đã nghiệm thu. Nút Xóa light được kiểm riêng qua CSS browser; theme reader đã kiểm trong22lượt.
- Đã đóng browser và dừng toàn bộ server kiểm tra do lượt này mở; cổng3311 trống. Không dừng dịch vụ người dùng, không commit/push/deploy hoặc gọi hook review. Cần build/restart frontend khi triển khai.

## F03 — Hiệu lực tài liệu (2026-12-14)

Admin nhập ngày lúc tải lên và sửa hoặc xóa khoảng ngày ở chi tiết. Danh sách và chi tiết nội bộ tính trạng thái theo lịch Việt Nam. Không đổi ACL, RAG, trạng thái xử lý, bản gốc hoặc quyền chia sẻ. Tài liệu cũ không cần migration.

Kiểm tra trong `tmp/validity-1797235583925` đạt lint, typecheck, build, 1.465 unit và 711 integration tests. Thêm 5 unit về ranh giới ngày và 1 integration về tải lên, sửa, xóa mốc, quyền, dữ liệu sai, gửi lại và tài liệu không tồn tại. Chrome với API giả lập đã lưu ngày trên desktop và xóa trên mobile. Không ghi Atlas thật. Đã dừng trình duyệt và server thử, cổng 57858 trống.

Còn bốn phần theo thứ tự yêu cầu trong SCOPE_DEMO_1. Khi làm thùng rác cần xem lại softDelete và tác vụ cleanup trước khi cho khôi phục.

## F09 — Kiểm tra dữ liệu cục bộ trước khi nạp (2026-12-14)

- Đã thêm `npm run seed:demo -- --validate` và 3 bài kiểm thử cho CSV, tham chiếu, chu trình, tệp và provenance. Không ghi DB, không tải nguồn, không thay đổi trạng thái xác minh. Dữ liệu hiện tại trả mã 1 với 25 tài liệu và 15 quan hệ chưa VERIFIED. 16 câu hỏi chưa xác minh được thống kê riêng.
- Chưa có `--strict`, chưa chạy ma trận quyền trên dữ liệu thật hay nghiệm thu ba luồng demo. Kiểm tra định dạng tệp không thay thế việc mở và đối chiếu thủ công.
- Bản sao riêng `tmp/f09-review-1797234739460` đạt lint, typecheck, build, 1.455 unit và 710 integration tests. Unit chạy lại sau khi tạo .env từ .env.example trong bản sao cho devLauncher. Không sửa .env thật, không thêm dependency hoặc đổi API.

## Lịch sử câu trả lời cho hiểu ngữ cảnh — 2026-12-14

- Theo yêu cầu được xác nhận, bật mặc định answer-history cho planner cả Ollama và OpenAI, độc lập provider generation; RAG_PLANNER_INCLUDE_HISTORY_ANSWERS=false vẫn hỗ trợ tắt. History chỉ gồm answer COMPLETED/CONVERSATION của owner/session/anchor đúng, còn hạn, nguồn đúng scope/quyền/phiên bản; không answer CATALOG/NO_CONTEXT/FAILED. Default RAG_HISTORY_MAX_TURNS giảm6→5, history/state budget vẫn6000. .env thật không đổi; VPS có giá trị6 ghi rõ vẫn giữ6 cho đến khi đổi cấu hình.
- Thêm conversationHistory.ts đóng gói JSON budget, chia answer budget theo số lượt, rút gọn an toàn Unicode/có answer_truncated thay vì bỏ cả lượt dài. Semantic planner dành budget cho state/source bindings, giữ ưu tiên mới nhất và gửi theo thứ tự thời gian; legacy resolver dùng cùng helper. Prompt giải tham chiếu ý thứ hai/bước cuối từ answer trước, phần bị cắt không đủ thì clarify. Không nén lịch sử bằng model call thêm hoặc ghi bản rút gọn vào MongoDB.
- Kiểm lại nguồn đã đổi sau khi đóng gói trước khi gửi planner; legacy có refreshActor và kiểm ACL/provenance lại sát model call. Generation không nhận đoạn lịch sử như evidence: chỉ nhận question đã giải tham chiếu và context mới, giữ citation/permission safeguards. Không endpoint/schema DB/frontend/dependency mới. Khi dùng OpenAI, answer-history hợp lệ cũng được gửi ra ngoài; giữ store:false hiện có, không khẳng định zero retention.
- Files chính: config/env.ts, infrastructure/openai/createPlannerProvider.ts, domain/rag/conversationHistory.ts, SemanticConversationPlanner.ts, conversationContext.ts, RagService.ts, .env.example. Thêm17unit tests về pack/cap/Unicode/newest5/answer point/status/stale/opt-out/config và2HTTP integration về remote hiểu ý2 bằng answer/nguồn bị thu hồi. Cập nhật assertions provider defaults và legacy test dài để phản ánh giữ lượt mới thay vì bỏ lượt. Đồng bộ Scope/ADR-061/F07/Security/Handoff/Codebase Map.
- Kiểm tra cuối PASS: npm run lint không warning; npm run typecheck; npm run test109suites/1441tests; npm run test:integration31suites/710tests; npm run build tại tmp/audio-long-build-465acb9a (552sourcefiles không đổi). OpenAPI YAML/refs và git diff --check đạt. Integration dùng dữ liệu/provider giả định, không gọi OpenAI thật, không đánh giá độ chính xác model thực hoặc cam kết latency trong lượt này.
- Không đọc/ghi Atlas thật, không sửa API key/.env hoặc reindex; không khởi động server/watcher/browser nền, commit/push/deploy hoặc hook review. Cần build/restart backend để nhận default mới/flag và logic prompt; chat gốc trong MongoDB giữ nguyên.

## Ảnh nhúng Word không OCR, PDF scan giữ OCR — 2026-12-13

- Theo yêu cầu và làm rõ mới nhất: DOCX giữ ảnh/vị trí/media_ref/MIME/caption, text rỗng và ocr_applied=false; không truyền OCR provider vào DocxTextExtractor, bỏ queue/nhận dạng ảnh Word. Chữ và bảng gốc vẫn được trích xuất. ParserVersion DOCX2.4.0-images-only. PDF scan/trang thiếu lớp text tiếp tục fallback OCR theo threshold/pages/provider hiện có, không đổi cách phân loại trang PDF. Local OCR_ENABLED=true/OCR_PROVIDER=tesseract được xác nhận, không sửa .env. Không gọi model/engine thật, cài dependency hoặc đổi GPU/cấu hình máy.
- SemanticConverter bỏ text trên image có ref docx- khi reindex/resume canonical cũ, giữ PDF OCR ref pdf-page-. Không tự xóa dữ liệu hoặc reprocess Atlas thật. Với DOCX cũ, cần Admin re-extract từ tệp gốc để raw/canonical cũng không còn OCR ảnh; reindex chỉ loại khỏi chunks mới. DOCX chỉ ảnh không có chữ vẫn nhận NO_TEXT theo pipeline hiện có; chưa thêm trạng thái/chế độ chỉ xem ảnh hoặc tạo text giả để READY.
- Files: apps/api/src/domain/processing/TextExtractor.ts, SemanticConverter.ts, apps/api/src/app.ts; tests/unit/ocrAndDocumentMedia.test.ts cập nhật4case policy và thêm1case legacy-vs-PDF, processingService.test.ts thêm2case reindex/no phantom chunks, processingPrimitives.test.ts cập nhật parser version. PDF OCR fallback regression giữ nguyên và đạt. Đồng bộ .env.example (chỉ comment), Scope/F04/Handoff. Không API/schema/module mới hoặc thay frontend/ACL/media endpoints.
- Kiểm tra cuối PASS: npm run lint không warning; npm run typecheck; npm run test108suites/1424tests; npm run test:integration31suites/708tests; npm run build tại tmp/audio-long-build-1240670b (550sourcefiles không đổi). Targeted3suites/45cases đạt sau cập nhật2assert parserVersion cũ. OpenAPI YAML/refs và git diff --check đạt. Existing media integration bao phủ auth/ACL/missing/invalid và đọc ảnh, không đổi quyền chia sẻ.
- Không khởi động server/watcher/browser nền hoặc tác động dịch vụ người dùng; không commit/push/deploy, không hook review. Cần build/restart backend; Word xử lý mới/trích xuất lại áp dụng policy, PDF scan giữ OCR. Kiểm thử dùng DOCX ZIP/ảnh giả định và OCR/PDF mocks, không khẳng định đo chất lượng hay tốc độ OCR engine thực trong lượt này.

## Nhật ký Admin tìm theo tên — 2026-12-07

- Thay nhập action code bằng select tiếng Việt; Người thực hiện tìm tên hiển thị/tên đăng nhập; Tài liệu / tài khoản liên quan tìm tên/mã tài liệu hoặc tên/tên đăng nhập đối tượng tài khoản. Kết hợp loại đối tượng, kết quả, ngày và reset về trang1. Bảng hiện tên hiện hành/username/mã tài liệu; action/ID/request_id để trong Xem mã. Nhãn select rõ ràng và bỏ margin global khiến filter/actions lệch hàng hoặc quá giãn trên mobile.
- API thêm actor_query/resource_query trimmed1–120, literal contains case-insensitive, kết hợp AND trước count/page; ID filters cũ vẫn tương thích. Mongo lookup projection chỉ tên/username/title/code, nguồn tài liệu đã xóa không lấy tên; không dùng log metadata làm snapshot. Resource type khớp cả log upper/lowercase. Không có filter tên thì lookup sau page; có filter thì lookup trước facet; deadline10s, không index/migration mới. Giữ recheck Admin sau reads/private no-store/DTO allowlist. Tên có dấu cần nhập dấu tương ứng; không cam kết tìm không dấu hoặc khôi phục tên nguồn đã xóa.
- File chính: apps/web/src/components/AuditLogList.tsx, apps/web/src/app/audit-logs.css, apps/api/src/interfaces/http/auditRoutes.ts, apps/api/src/domain/auth/types.ts, apps/api/src/infrastructure/mongodb/authRepositories.ts, packages/contracts/src/index.ts; đồng bộ docs/API_CONTRACT.yaml, DATA_MODEL.md, HANDOFF.md và features/F10-audit-log.md. Không module/dependency/env/schema lưu trữ mới.
- Kiểm thử: auditRepository.test.ts kiểm aggregation/project/labels/default-page/literal regex/count/case loại đối tượng; auditLogs.test.ts thêm7cases tìm tên/code, empty/not-found/literal query, invalid inputs, auth/role và repeated GET không ghi log. Tổng cuối PASS: npm run lint không warning; npm run typecheck; npm run test108suites/1421tests; npm run test:integration31suites/708tests; npm run build tại tmp/audio-long-build-c7bfa3e1 với550sourcefiles không đổi. Một lượt full unit trước bị timeout ca OCR5giây, chạy lại toàn bộ đạt, không sửa hoặc nới timeout OCR. OpenAPI YAML/refs và git diff --check đạt.
- Browser production snapshot + synthetic API: bộ lọc gửi actor_query/resource_query đã trim, action/type đúng và không gửi actor_user_id; reset/empty/403 không giữ rows, Xem mã hoạt động. Desktop1440 sáng/mobile375 tối không tràn trang, table cuộn trong vùng riêng. Ban đầu selector text/cell và nhãn select không khớp; sửa selector, bổ sung aria-label cho select rồi kiểm lại đạt. Chỉnh margin CSS cuối được đối chiếu trực tiếp trong browser và build lại nguồn ổn định. Ảnh tmp/audit-name-desktop.png, audit-name-mobile.png và audit-name-mobile-final.png.
- Đã đóng browser và các server thử3311, xác nhận cổng trống. Không đọc/ghi dữ liệu Atlas thật, không commit/push/deploy/hook review. Cần cập nhật/build/restart API và frontend cùng phiên bản để nhận query/DTO mới; không tự thay dịch vụ đang chạy của người dùng.

## Giữ chủ đề khi chuyển câu trả lời thành bảng — 2026-12-06

- Sửa chuỗi hỏi vách đá sông Đà → “bạn có thể mô tả dài hơn được không” → “tạo bảng giúp mình”: nhận mô tả dài hơn là hỏi tiếp, giữ truy vấn cụ thể/nguồn của lượt COMPLETED đã xác minh, chuyển định dạng bằng query_documents/current thay vì summarize_documents toàn bộ tài liệu. Áp dụng semantic và legacy; grammar hẹp cho bảng/đoạn văn không bắt câu có chủ đề/tên nguồn mới hoặc thao tác ghi. Giữ owner/session/anchor/TTL/ACL/phiên bản và bộ lọc tài liệu đang mở.
- Chuyển bảng ↔ đoạn văn nhiều lần thay chỉ dẫn định dạng, không làm truy vấn lồng dài. Generation nhận chỉ dẫn riêng giữ chủ đề, bảng theo từng ý, citation_keys riêng; không áp mặc định tóm tắt một tài liệu bằng đoạn văn cho yêu cầu này. Kiểm bảng Markdown trong output; sai định dạng thử lại trong hai attempt/deadline hiện có với cùng topic/sources. Không dùng câu trả lời cũ làm bằng chứng, vẫn retrieval từ nguồn hiện hành. Lịch sử giữ câu hỏi gốc và cùng session.
- Sửa elaborationFollowup.ts, SemanticConversationPlanner.ts, conversationContext.ts, RagService.ts; cập nhật feature F07. Thêm23unit cases grammar/chủ đề mới/chuyển liên tiếp/bind nguồn/missing/revoked/stale/scope/legacy và3integration cases (chuỗi4followups với planner bật/tắt, model trả đoạn văn sai phải retry bảng). Mocks kiểm đường đi/chủ đề/prompt/format/citations; không thay thế đánh giá ngữ nghĩa model thực.
- Kiểm tra cuối PASS: npm run lint không warning; npm run typecheck; npm run test108suites/1420tests; npm run test:integration31suites/701tests; npm run build tại tmp/audio-long-build-da18cf81 (550sourcefiles không đổi). OpenAPI YAML/refs và git diff --check đạt. Không endpoint/schema DB/env/dependency/giao diện mới, không gọi model trả phí hoặc ghi Atlas thật.
- Không khởi động server/watcher/browser nền; cổng thử3311 trống. Không commit/push/deploy/hook review. Cần cập nhật/build/restart backend để áp dụng; frontend không có thay đổi trong sub-feature này.

## Hỏi tiếp để giải thích rõ hơn — 2026-12-06

- Sửa câu tiếp nối thuần túy như “bạn hãy nói rõ hơn được không”, “giải thích thêm giúp mình”, “chi tiết hơn”: lấy chủ đề độc lập từ lượt COMPLETED gần nhất đã xác minh provenance/owner/session/expiry/ACL/phiên bản. Giữ bộ lọc tài liệu đang mở, lấy lại chunks hiện hành và trích dẫn mới; không dùng câu trả lời cũ làm bằng chứng. Semantic shortcut không cần thêm lượt model diễn giải; legacy resolver dùng cùng grammar. Không mở rộng shortcut sang yêu cầu có chủ đề mới hoặc thao tác ghi.
- Hỏi tiếp nhiều lần không lồng truy vấn ngày càng dài; giữ câu hỏi gốc trong cùng session. Không có chủ đề phù hợp thì hỏi làm rõ. Nguồn hết quyền/đổi phiên bản không được khôi phục từ lịch sử. Legacy kiểm toàn bộ provenance kể cả khi context chỉ tập trung một tài liệu. Prompt yêu cầu làm rõ phần có bằng chứng và nói rõ giới hạn nếu nguồn không có chi tiết mở rộng, không tự thêm thông tin.
- Thêm26regression unit (grammar/không bắt nhầm chủ đề mới/idempotence/history hợp lệ và không hợp lệ/provenance đủ) và1HTTP integration chuỗi hỏi tiếp hai lần giữ nguồn/session/câu hỏi gốc. Điều chỉnh câu fixture của các test diễn giải bằng model sang câu có chủ đề cụ thể để giữ đúng mục đích kiểm thử khi câu generic đi shortcut mới. Không API, DB schema, dependency, model hoặc cấu hình mới; cập nhật F07/CODEBASE_MAP.
- Kiểm tra cuối PASS: npm run lint không warning; npm run typecheck; npm run test108suites/1397tests; npm run test:integration31suites/698tests; npm run build tại tmp/audio-long-build-bcc2243a (550sourcefiles không đổi). OpenAPI YAML/refs và git diff --check đạt. Build thử trước đó bị guard đánh dấu nguồn thay đổi trong lúc hoàn thiện; đã build lại bản cuối ổn định, không dùng kết quả snapshot cũ.
- Chỉ kiểm tra backend bằng HTTP/model/repository fixture, không gọi model trả phí hoặc ghi Atlas thật. Không khởi động server/watcher/browser nền, cổng thử3311 trống; không commit/push/deploy hoặc gọi hook review. Cần cập nhật/build/restart backend để áp dụng; frontend không có thay đổi trong sub-feature này.

## Siết quyền chia sẻ ra ngoài — 2026-12-06

- USER chỉ sao chép liên kết nội bộ cần đăng nhập và ACL hiện hành; toàn bộ API quản lý public share (list/status/create/update/revoke) chỉ ADMIN ACTIVE/current token_version. UI User không gọi public-share API. Không thay access_level hoặc quyền đọc nội bộ.
- ADMIN cần xác nhận công khai và gửi expected_updated_at khớp nguồn vừa xem. Nguồn thay đổi409 thì tải lại trạng thái, bỏ tick, không tự publish. Stamp publication do backend sinh gắn với nguồn/ACL/phiên bản và Admin hiện hành. Public text/download/media/audio và đích quan hệ kiểm tra lại sau I/O, không trả dữ liệu nếu grant/nguồn/người duyệt đã mất hiệu lực. Thống kê chia sẻ của RAG dùng grant hợp lệ.
- Tất cả liên kết cũ thiếu stamp đều bị chặn410 khi triển khai API mới, kể cả Admin tạo; Admin duyệt lại tạo URL mới, URL cũ không tự hoạt động lại. Không migration/autoapprove/xóa dữ liệu thật, không dependency/index mới. Cần deploy API và frontend cùng bản; rollback API cũ có thể mở lại legacy links, xem HANDOFF/ADR060.
- Bổ sung kiểm thử quyền/consent/snapshot/legacy/rotate/source và approver changes, thu hồi giữa I/O, relation target, persistence/CAS/fingerprint; sửa kiểu tham số helper live có sẵn để toàn bộ typecheck đạt. Validation PASS: npm run lint (0warning), npm run typecheck, npm run test (107suites/1371tests), npm run test:integration (31suites/697tests), npm run build tại tmp/audio-long-build-c40a205d (548sourcefiles không đổi khi build), OpenAPI YAML/refs và git diff --check.
- Browser production snapshot + API giả định: User internal-only/0public management calls, Admin checkbox bắt buộc,409 cần xác nhận lại và dùng snapshot mới, URL mới hiển thị, legacy410 có thông báo an toàn, mobile375 không tràn ngang. Chỉnh tương phản chữ xác nhận công khai theo theme. Không dùng tài khoản thật hoặc ghi Atlas, không commit/push/deploy/hook review.

## Đánh giá trong từng câu trả lời — 2026-12-06

- Thêm AnswerFeedback.tsx trong assistant bubble của HistoricalAnswer/LiveTurn, chung cho USER/ADMIN/Hỏi đáp tài liệu/Hỏi đáp chung. SVG like/dislike trong AnimatedIcon, toolbar44px/theme/focus và form inline; bỏ nút Đánh giá câu trả lời và panel feedback chung cuối transcript. Failed placeholder hoặc lịch sử che nguồn không có controls.
- Thích gửi HELPFUL, không thích mở reason/comment cùng bubble, OTHER bắt buộc ghi chú trim; Hủy/Escape đóng form và trả focus. State/khóa pending/AbortController theo chat_id/token, chỉ cập nhật icon sau HTTP thành công; lỗi giữ đánh giá trước và cho retry. Rating không setSelected/context/session của parent. Không đổi API/DB/permission/upsert; icon state chỉ trong phiên render, không có API đọc rating để restore sau reload.
- Browser fixture trên production snapshot:2câu lịch sử có2toolbar bên trong bubble, không panel cũ; FAILED/redacted không controls. Double-click thích chỉ1POST đúngchatA; không thích chatB có OTHER+comment đúngpayload, các icon giữ state riêng. Escape/Hủy đóng form và trảfocus; câu hỏi tiếp nối giữ history-session. Lượt livechat5 đánh giá đúng ID. User test503 không đánh dấu thành công, retry lưu được; form/toolbar mobile375 dark và desktop1440 light không tràn, icon44x44. Ảnh tmp/inline-feedback-desktop.png và inline-feedback-mobile.png. Không dùng credential/DB thật.
- Kiểm tra PASS: npm run lint không warning, npm run typecheck, npm run test106suites/1368tests, npm run test:integration31suites/681tests (gồm historyFeedback auth/owner/invalid/missing/upsert/repeat/Admin), npm run build tại tmp/audio-long-build-b62f3da5 với546sourcefiles không đổi. Không thêm unit phản chiếu JSX cho UI trình bày này. git diff --check đạt; không API/model/dependency/operations mới nên giữ OpenAPI/DataModel/Handoff.
- Đã đóng browser/server thử3311, xác nhận cổng trống. Không commit/push hoặc hook review; giữ thay đổi có sẵn. Câu hỏi về có nên siết chia sẻ ngoài đã trả lời đề xuất tách read/public-share và Admin cho phép rõ ràng đối với nguồn hạn chế; chưa có yêu cầu triển khai chính sách riêng, không đổi ACL/share hoặc thu hồi link thật trong lượt UI này.

## Gợi ý câu hỏi từ tài liệu, ẩn nút trích xuất và kiểm tra chia sẻ — 2026-12-06

- Giữ cả yêu cầu trước khi người dùng bổ sung gợi ý: SourceDocumentReader bỏ nút Xem nội dung trích xuất và Xem nội dung đã lưu trong lúc tải; không còn manual toggle. Preview vẫn render trang/links/highlight; lỗi tự fallback cùng thông báo. XLS/XLSX không sửa. Không xóa raw text/chunk.
- Kiểm tra chia sẻ:3integration cases PUBLIC/DEPARTMENT/RESTRICTED xác nhận người có quyền đọc nguồn READY tạo được public link, anonymous mở link200; tải cần grant riêng403, thu hồi410, không đọc nguồn/nguồn khôngREADY không tạo được404. Backend canShareDocument không hạn chế access_level=PUBLIC; public resolve kiểm share/revocation/expiry/READY, không yêu cầu ACL nội bộ của người mở. Ghi nhận chính sách hiện hành, không đổi quyền hoặc thu hồi link doanh nghiệp.
- ADR-059: thêm DocumentQuestionSuggestions service và POST /documents/:id/question-suggestions strict {}. Actor ACTIVE/current token_version, nguồn CONSUME/READY/indexed revision nhất quán; kiểm lại sau đọc chunks/model và trước trả kết quả. Lấy mẫu đầu/giữa/cuối theo RAG_TOP_K/budget context, chỉ chunk đúng document_id, không history/actor data trong prompt. Model trả tối đa5question/evidence; validate strict/substring, loại trùng/nhãn C1/URL, chỉ trả question. Không khẳng định lexical evidence bảo đảm ngữ nghĩa/bao phủ tài liệu dài.
- Cache RAM TTL/LRU/single-flight theo ID/file_revision/content_revision/checksum/title/updated_at/model, hit vẫn kiểm quyền. Default1giờ/100nguồn/1tác vụ, cấu hình có upper bounds1ngày/1000/8; dùng generation provider/model/token/timeout/RAG rate hiện hành. Lỗi không cache; thiếu chunks trả[] không gọi AI. Close abort/drain, không timer dọn cache hoặc worker nền mới; server shutdown đóng gợi ý trước close DB. Không schema DB/index/migration/dependency mới; .env local không sửa hoặc lộ key.
- UI Admin/User vào tab Hỏi đáp khi chưa có lượt chat tự gọi gợi ý, thay câu mẫu cứng riêng tài liệu; chọn câu điền composer/focus, không tự gửi RAG hoặc tạo chat. Loading/error/rate/empty không khóa composer, retry thủ công và stale/abort guard. Mẫu ở Hỏi đáp chung giữ nguyên. Cache dùng lại khi mở tab cùng phiên bản; restart mất cache.
- Model thật: OpenAI gpt-6-luna tạo5câu cụ thể từ tài liệu nghỉ phép giả định trong5204ms, gọi model1lần, lần lấy tiếp cache=true. Report tmp/rag-evaluation/document-questions-live.json, chạy opt-in npm run test:document-questions-live, nguồn/actor giả định không Atlas. Giữ test:rag-live riêng60ca qua --runTestsByPath; không tự chạy live trong unit/integration.
- Thêm20unit service,1env case và6integration suggestion, cộng3share matrix. Bao phủ cache/version/TTL/eviction/single-flight/concurrency, role/ACL/token/READY/missing, invalid args/output/evidence/upstream error, source đổi/thu hồi giữa generation, shutdown, empty/foreign chunks và input budget. Validation cuối PASS: npm run lint không warning; npm run typecheck; npm run test106suites/1368tests; npm run test:integration31suites/681tests; npm run build tại tmp/audio-long-build-43d26a5a,545sourcefiles không đổi. OpenAPI YAML/refs và git diff --check đạt.
- Browser production snapshot + synthetic API/PDF: PDF canvas hiển thị, không có nút trích xuất; preview404 tự fallback. Gợi ý delayed/error không khóa nhập, click điền/focus và0POST /rag/query, retry503 phục hồi, Admin/User đều có gợi ý, dark/light1440/375 không tràn ngang. Ảnh tmp/document-questions-desktop.png, document-questions-mobile.png. Hai selector thử đầu không đúng role của tab USER nên timeout; sửa selector thành role=tab rồi UI test đạt, không phải lỗi chức năng.
- Đã đóng browser và server thử3311, xác nhận cổng3311 trống; không commit/push, không gọi hook review hoặc ghi DB thật. Cần deploy/build/restart API/frontend cùng phiên bản để nhận cập nhật. Đã đồng bộ Scope/ADR/features/Map/Handoff/Security/DataModel/OpenAPI/contracts/.env.example.

## Nghiệm thu RAG, gửi lại bản bị từ chối và nhật ký Admin — 2026-12-06

- Làm tuần tự ba sub-feature theo yêu cầu. Giữ các thay đổi có sẵn (VieNeu, notifications, TXT, bulk users, giao diện); không commit/push, không hook Antigravity/Gemini, không thêm dependency hoặc ghi thử vào Atlas/kho tệp thật.
- Nghiệm thu:150/150ca mock đạt. Bổ sung60ca nghiệp vụ qua HTTP/RagService với planner/generation OpenAI gpt-6-luna thực cấu hình, hai tài liệu giả định và ACL/history/retrieval candidates trong bộ nhớ. Lần đầu56/60:2ca mong đợi sai (USER403 là đúng),2lỗi thực (đoạn văn bị coi tên nguồn khác; bên nhận hồ sơ bị hiểu thành danh bạ/metadata phòng ban). Sửa classifiers, shortcut và planner instruction; thêm6regression unit. Lần cuối60/60,86lượt model, median2182ms,p953702ms trên fixture. Không phải độ chính xác100% hoặc cam kết tốc độ VPS/Atlas. Báo cáo đầy đủ docs/RAG_ACCEPTANCE_2026-12-06.md, JSON before/second/final ở tmp/rag-evaluation. npm run test:rag-live opt-in, không chạy trong unit/integration mặc định; có thể dùng quota API hiện hành.
- Gửi lại:owner ACTIVE sửa metadata, tùy chọn thay tệp của REJECTED, cùng ID/version v1. Backend strict multipart/rate limit/validation file hiện có, recheck account sau I/O, CAS owner/marker/status/timestamp/deleted. History lưu quyết định/lý do/gửi lại (max100); tệp cũ archive trong file_versions, rollback tệp mới nếu conflict/revoked. Quay về PENDING_REVIEW, chưa enqueue/AI; chỉ Admin duyệt mới xử lý. Không cho Admin gửi thay owner.5integration cases mới kiểm tra hợp lệ, file thay thế, auth/ownership/missing/invalid/conflict, concurrent CAS và locked owner sau I/O; thêm1Mongo CAS/unset unit.
- Nhật ký:GET /audit-logs chỉ Admin, strict page/filter/date/outcome/ID/action, recheck token/account/role sau reads. Projection + DTO allowlist không metadata hoặc bí mật, actor_name hiện hành, private/no-store.3Mongo indexes tại startup, không TTL/migration. Trang /admin/audit-logs có filter, reload, pagination/empty/error và mobile theme; giới hạn500trang có hướng dẫn thu hẹp.14integration cases và1repository unit kiểm tra quyền/secret projection/filter/ISO fractions/repeated GET/empty/role revoked.
- Validation cuối PASS: npm run lint không warning; npm run typecheck; npm run test105suites/1347tests; npm run test:integration30suites/672tests; npm run build ở tmp/audio-long-build-baa8731f,539sourcefiles khớp khi build. Một lần unit chạy cùng build/integration trước đó timeout ca OCR5giây; chạy riêng lại toàn bộ unit hai lần đều đạt, không sửa/nới timeout test OCR. OpenAPI YAML parse, toàn bộ internal refs và git diff --check đạt.
- Browser production snapshot với API fixture: desktop1440/mobile375 sáng/tối, không tràn ngang; filter ngày gửi đúng ISO theo múi giờ, select có label chính xác, hai nút áp dụng/reset cùng hàng desktop; USER không có mục nhật ký, direct403 không giữ rows cũ. Resubmit metadata giữ file (không gửi file rỗng), file mới đi multipart/expected timestamp, chỉ1POST;409 giữ editor để sửa, thành công đóng editor/chờ duyệt và xem lại history. Ảnh tmp/audit-logs-final-desktop.png, audit-logs-final-mobile.png, resubmit-mobile.png. Không dùng credential thật trong browser.
- Đã đóng browser và server thử3311, xác nhận cổng3311 trống. Cần build/deploy API/frontend cùng phiên bản và restart API để tạo index audit; chưa tự deploy hoặc chạy server nền cho người dùng. Đã cập nhật Scope/ADR056–058/features/Handoff/Map/Security/DataModel/OpenAPI/contracts.

## Chỉnh nút tải lại tài liệu và âm thanh — 2026-12-05

- Thêm DocumentReloadButton dùng chung tại kho tài liệu admin (lưới/danh sách), danh sách bản gửi và lỗi tải audio. Icon/nhãn thống nhất, vùng chạm44px, focus rõ, khóa request đang chạy và spinner có reduced motion. Nút xử lý lại trên card chuyển xuống dưới trạng thái để không đè icon tệp/bookmark/xóa.
- StoredDocumentAudioPlayer tách nhóm phát/tua, tùy chọn nghe và âm lượng; nút phát56px, nút phụ44px, nút lặp/bản ghi có trạng thái chọn. Nút tạo audio có icon/trạng thái chờ; xóa dạng viền kèm trash, giữ xác nhận. CSS scoped document-actions.css dùng theme tokens, responsive, áp dụng cả player chia sẻ; không thay backend/API/schema/dependency.
- Playwright trên production snapshot với API/WAV synthetic: desktop1440 và mobile375, sáng/tối, không tràn ngang; phát/tạm dừng, lặp, bản ghi, tốc độ1.25 và mute hoạt động; focus bàn phím/reduced motion đạt. Retry tài liệu gửi1POST dù click lặp, disabled/aria-busy đúng, phục hồi sau409. Nút reload danh sách bản gửi gửi1request và mở lại sau fetch; grid/list đều có nút. Reload audio phục hồi sau503; tạo gửi1POST, hiển thị1/2phần50%, khóa tạo/xóa và giữ bản cũ nghe được. Hủy hộp xác nhận xóa không gửi DELETE. Không thêm test tự động mới cho thay đổi trình bày; giữ các ca auth/ACL/invalid/missing/conflict hiện có.
- Kiểm tra PASS: npm run lint (không warning), npm run typecheck, npm run test (104suites/1339tests), npm run test:integration (29suites/653tests), npm run build tại tmp/audio-long-build-142ec45e (528sourcefiles khớp snapshot). Lần build trước thành công Next nhưng snapshot guard phát hiện file admin documents thay đổi trong lúc build; đã build lại toàn bộ và đạt. git diff --check đạt.
- Đã đóng browser và server thử3311, xác nhận cổng3311 trống. Không dùng dữ liệu/credentials thật, không sửa DB, không gọi hook review, không commit/push. Không thay cách cài đặt/vận hành nên HANDOFF giữ nguyên.

## Tăng tốc tạo âm thanh bằng model VieNeu đã nạp — 2026-12-05

- VieNeuSpeechProvider tái sử dụng một VieNeuWorker (Python JSONL qua pipe riêng), giữ FIFO một request mỗi lúc, kiểm tra key runtime trước reuse; không import/nạp model cho từng part nữa. VIENEU_KEEP_ALIVE_MS=30000 mặc định,0 về one-shot, tối đa300000. Catalogue/status/playback không nạp engine. Giữ SDK/model/preset/threads/steps/seed và model identity để không làm stale bản cũ; không giảm chất lượng bằng cấu hình inference.
- Worker chỉ trả ready/done, bounded buffer/input, stdout SDK chuyển stderr bị bỏ qua. WAV kiểm tra size/duration rồi đọc/xóa sau từng part; không cache text/audio. Crash/timeout/cancel/config switch/idle closing phải chờ child thoát và cleanup trước worker mới. Tempdir cleanup xác minh parent/prefix. VieNeuSpeechError tách module và re-export tương thích. SpeechProvider.close? và AudioSpeechProvider.close đóng từng engine duy nhất sau DocumentAudioService.shutdown/drain.
- Tăng tốc thực đo tại host trên3đoạn synthetic, threads4/steps8/seed42: cold3250/3251/3242ms, tổng9745ms; warm3183/406/414ms, tổng4005ms, nhanh hơn2,43lần. WAV của từng đoạn có cùng SHA256 giữa hai chế độ. Đây là đo riêng engine trên mẫu ngắn, không cam kết mọi file/toàn pipeline tăng cùng tỷ lệ. Kết quả tmp/audio-speed-benchmark.json, mẫu tmp/audio-speed-sample-0.wav…-2.wav. Benchmark gọi close và child đã thoát; không tạo/sửa audio doanh nghiệp hoặc DB.
- Thêm10ca unit warm worker (reuse/FIFO, idle release/restart, race khi idle đang đóng, config switch, abort, crash/retry, protocol sai, WAV sai, inference/startup timeout) và3ca env/close, tổng13ca mới. Giữ các kiểm thử auth/ACL/source/lease/partial/grant/replay hiện có. Không thêm API/schema/dependency hoặc migration; cập nhật Scope/ADR-055/F03.3/Security/DataModel/Handoff/Map/README/.env.example.
- Kiểm tra cuối PASS: npm run lint không warning, npm run typecheck, unit104suites/1339tests, integration29suites/653tests, npm run build trong tmp/audio-long-build-ab104fca. Snapshot526files không đổi trong lúc build. OpenAPI parse và git diff --check đạt. Không sửa UI hoặc khởi động browser/server thử trong lượt này; giữ server người dùng3001/4000, không commit/push/hook review. Cần restart API để nhận code/cấu hình mới; .env local dùng default keep-alive, không sửa key/bí mật.

## Audio dài và ổn định với VieNeu — 2026-12-05

- Giữ SDK3.8.3/model Nano CPU, không cài dependency hoặc thêm engine. env/.env.example mặc định900ký tự/phần,1000phần,512MiB/playlist,16MiB/WAV, timeout300giây/attempt, seed42, tối đa2attempt (1lần thử lại),4yêu cầu chờ, thời gian chờ15phút. `.env` local chỉ đổi input1800→900 và timeout120000→300000, không đọc/in/sửa bí mật khác.
- VieNeuSpeechProvider FIFO toàn Node process; một child tại một thời điểm, giữ slot đến khi process thoát và cleanup xong. Retry chỉ timeout/process, không retry runtime/input/WAV hỏng; AbortSignal hủy cả chờ/chạy. Seed/pipeline2 vào model hash; runner nhận seed và infer đúng preset, giữ Nano internal chunk140. TtsNormalizer ưu tiên ranh giới câu, giữ Unicode/text/element_id.
- DocumentAudioService dùng heartbeat renewLease độc lập qua Mongo $max, không replace checkpoint từ timer. Kiểm tra manager ACTIVE/ADMIN/token_version và source READY/revision/hash trước/sau synthesis; mất quyền/lease hoặc shutdown thì abort/drain. Metadata BSON dự kiến trên15MiB bị từ chối409 trước CPU. Các bản READY cũ vẫn nghe; phần lưu thành công chỉ công bố partial nếu hợp lệ. Không tự resume sau restart.
- Thêm20ca unit vào các suite audio/provider/repository/env (FIFO, timeout, cancel ở giữa hàng chờ, retry cùng seed, heartbeat vượt nhiều lease, lost lease, thu hồi quyền, shutdown,551parts, metadata/sentence split); thêm2ca integration shutdown/manager bị khóa. Các ca auth/403/invalid/missing/duplicate/public playback giữ nguyên.
- Kết quả cuối: npm run lint PASS không warning, typecheck PASS, unit103suites/1326tests PASS, integration29suites/653tests PASS, npm run build PASS tại tmp/audio-long-build-01abac3e. Snapshot523files khớp khi build; sửa kỳ vọng optional signal trong unit audioSpeechProvider sau đó không đổi production source. OpenAPI YAML parse và git diff --check PASS.
- VieNeu thật trên nội dung synthetic746ký tự: hai yêu cầu đồng thời được xử lý lần lượt, mỗi WAV1929644byte/40,2giây, hoàn tất cả hai khoảng43,9giây. Cùng seed/text/voice trên host này cho cùng SHA256; không suy rộng bảo đảm bit-identical trên mọi host. Các WAV smoke lưu trong tmp/audio-long-smoke-1.wav và -2.wav, không đụng audio doanh nghiệp/DB.
- Browser production snapshot + API fixture xác nhận progress50%, chỉ1POST, giữ bản cũ, chọn bản mới sauREADY; WAV thật decode40,2giây/phát/tạm dừng/seek sang phần2; mobile375px dark không tràn ngang. Ảnh tmp/audio-long-progress-desktop.png và audio-long-player-mobile.png. Tệp fixture thêm sau khi start gây404 trong lần thử đầu; restart riêng server thử đã khắc phục, không phải lỗi generation/playback production.
- Đã đóng browser và server thử3311; các child VieNeu thử đã thoát. Giữ nguyên dịch vụ người dùng trên3001/4000, không commit/push/hook review. Cần restart API hiện đang chạy để nhận cấu hình/code mới. Các thay đổi hồ sơ/bulk users/thông báo/TXT có sẵn được giữ nguyên.

## Ẩn toàn bộ CCCD, mặc định phòng ban và vị trí nút batch — 2026-12-05

- profile/page.tsx bỏ toàn bộ thẻ căn cước, ảnh, số/ngày/nơi cấp và IdentityImage; sanitizeProfile không nhận các trường căn cước vào state. Đây là ẩn UI cho USER/ADMIN, không xóa dữ liệu hoặc đổi endpoint NKS/backend.
- DocumentSubmissions.tsx lấy phòng ban hiện hành từ /auth/me cho USER khi gửi mới. Select controlled chỉ dùng mặc định khi phòng ban có trong danh sách ACTIVE; giữ lựa chọn chủ động nếu hồ sơ trả chậm và giữ phòng ban đã lưu khi sửa. Mở form mới đặt lại mặc định, không mặc định ngẫu nhiên khi thiếu/inactive hoặc fetch lỗi; vẫn chọn thủ công được. Request multipart đã kiểm tra có đúng department_id mặc định.
- WorkspaceLayout.pageActions đặt BulkUserCreate trong main ở bên phải tiêu đề Tài khoản, trên bộ lọc; styles.css cho mobile xuống dưới tiêu đề, dùng được khi sidebar đóng. admin/users/page.tsx bỏ toolbar riêng thừa. Không API/model/dependency/env/migration mới. Đồng bộ Scope/F01/F03/Handoff/Codebase Map.
- Kiểm tra: npm run lint PASS không warning, typecheck PASS, unit103suites/1306tests PASS, integration29suites/651tests PASS, npm run build PASS; git diff --check PASS. Không thêm unit test phản chiếu JSX; kiểm tra browser trên production build với API fixture cho các hành vi đổi UI.
- Browser xác nhận hồ sơ NKS hai role không còn chữ/số/ảnh CCCD hoặc request tải ảnh căn cước; /auth/me trả chậm không ghi đè lựa chọn, sửa bản cũ giữ phòng ban, mở mới lấy lại mặc định, phòng ban không hợp lệ hoặc API404 giữ placeholder và cho chọn thủ công. Nút batch đúng hàng tiêu đề desktop, hiển thị/mobile375px, mở/đóng dialog và ESC đạt, không tràn ngang. Ảnh tmp/profile-submission-accounts-desktop.png, profile-submission-accounts-mobile.png, profile-submission-profile-no-identity.png; lỗi network404 trong ca fixture là chủ động để kiểm tra fallback.
- Đã đóng browser/server thử3311 và kiểm tra cổng giải phóng; không commit/push hoặc gọi hook review. Giữ các thay đổi thông báo/TXT/bulk users có sẵn trong workspace.

## Thông báo USER/ADMIN, mục bản gửi và TXT lỗi45% — 2026-12-05

- Đã thêm chuông chung WorkspaceLayout, số chưa đọc, dialog native phân trang, đọc từng mục/cả trang; receipt lưu MongoDB unique theo user/event. Nội dung là trạng thái hiện hành của mỗi tài liệu: owner theo dõi bản gửi; Admin nhận chờ duyệt và tài liệu của mình. Query lọc owner/current ACL trước DTO/count/paging; private/no-store, strict schema và read idempotent, ID ngoài quyền/cũ trả404. Không phải kho lịch sử sự kiện. Endpoint mới GET /notifications, POST /notifications/read; API startup tạo index notification_reads. Không dependency/env mới.
- Sidebar tách Tài liệu đã gửi / Duyệt tài liệu; Gửi tài liệu mở đúng form. Bản được duyệt vẫn hiện PENDING/PROCESSING/FAILED cho owner thỏa ACL cuối; content/download/search/RAG không được bỏ READY. Refresh30giây khi tab hiển thị và sau gửi/duyệt.
- Đã tái hiện TXT278651byte FAILED tại EMBEDDING45%: model trả400 context overflow cho đoạn5867ký tự/120từ. Adapter phát EmbeddingInputTooLongError an toàn; EmbeddingChunker isolate/chia riêng đoạn TXT/MD quá dài gần ranh giới từ hoặc Unicode code point, không truncate/mất ký tự/pooling. ProcessingService cập nhật hash/vector/chunk_index và checkpoint theo kết quả mới. Không đổi parser, tệp/canonical, model, chiều vector hoặc chunk atomic PDF/Word/Excel.
- Kiểm chứng thực tế chỉ đọc DB: Mongo notification aggregation chạy được trên Atlas; đoạn TXT gây lỗi qua Ollama thật được tách7đoạn, giữ100%ký tự, đủ vector768chiều, khoảng5,9giây khi model đã nạp. Không đổi trạng thái bản ghi hoặc tự retry cả kho; file cũ vẫn FAILED, cần API code mới rồi Admin bấm Xử lý lại.
- Kiểm tra cuối: npm run lint PASS không warning, typecheck PASS, unit103suites/1306tests PASS, integration29suites/651tests PASS, npm run build PASS. Thêm unit notificationRepository/embeddingChunker, integration notifications; bổ sung processingService/ollamaEmbeddingProvider/documentSubmissions. OpenAPI YAML parse và git diff --check PASS.
- Browser trên production build với API fixture: user/admin, unread/read, mở form từ link, ESC/restore focus, light/dark,375px/landscape/reduced-motion đều đạt, không page error hoặc tràn ngang. Ảnh tmp/notifications-desktop.png, notifications-mobile.png, notifications-admin-dark.png. Đã đóng browser và server thử3311; không commit/push, không gọi hook review. Các thay đổi bulk users/CCCD có sẵn được giữ nguyên.

## Tạo tài khoản hàng loạt và ẩn cập nhật CCCD — 2026-12-04

- Admin → Tài khoản có nút Tạo tài khoản hàng loạt ở vùng nội dung chính, dùng native dialog với focus/Escape/busy và theme sáng/tối/mobile. Dán3–4cột TSV từ Excel (username/họ tên/password/email optional), role/phòng ban chung, preview không hiện mật khẩu; tối đa50 theo contracts. Password giữ nguyên khoảng trắng/Unicode, không lưu local/sessionStorage; đóng form xóa input, nhận kết quả thì chỉ giữ dòng lỗi. Chặn submit trùng và không tự retry.
- POST /users/bulk strict JSON/query, Admin hiện hành, rate10batch/15phút. AuthService dùng cùng UserRepository/MongoUserRepository.create, unique username/email và bcrypt của tạo lẻ; ghi LOCAL/ACTIVE/token_version0/created_by. Trả CREATED/CONFLICT/INVALID/FAILED cùng created_count/failed_count, không password/hash. Batch không atomic, recheck Admin/status/token trước từng dòng/sau hash/trước response. Duplicate/concurrent không ghi đè; audit lỗi sau commit vẫn trả CREATED và chỉ log event/request_id/row. DB lỗi chỉ báo chưa xác nhận, không lộ chi tiết. Không thêm collection/index/migration.
- Hồ sơ NKS bỏ state/handler/upload-reader/import, nút và dialog cập nhật CCCD. Giữ card thông tin căn cước hiện tại read-only; avatar/mật khẩu/thông tin cá nhân và endpoint backend CCCD giữ nguyên. Hiding UI không được coi là thay đổi phân quyền backend.
- Browser với frontend Next thật và Express fixture in-memory: tạo một user+gặp một username trùng, kết quả1CREATED/1CONFLICT, chỉ dòng lỗi còn ở input; user mới đăng nhập200, danh sách cập nhật; đóng/mở lại input trống, không có credential trong browser storage. Mobile390px native dialog visible/không overflow, dark chữ rgb241/245/249 trên nền rgb12/20/34, Escape trả focus. Sửa vị trí component từ sidebar sang main để dialog không bị ẩn theo menu khi đổi viewport. Profile mockNKS vẫn thấy thông tin TEST-ID, không có nút/dialog/file-input cập nhật, vẫn có Lưu thông tin cá nhân. Không tạo tài khoản trên MongoDB doanh nghiệp hoặc sửa CCCD thật khi thử.
- Kiểm tra cuối PASS/exit0: npm run lint (không warning), npm run typecheck, npm run test101suites/1.291tests, npm run test:integration28suites/646tests, npm run build. Build snapshot tmp/pdf-linked-reader-build-a2bc71f0; source đối chiếu không khác. OpenAPI parse và git diff --check đạt. Đã đóng browser/server thử, xác nhận3311/4311 không còn listener, không để dịch vụ nền hoặc hook review; không commit/push lượt này.
- File chính: AuthService.ts, authRoutes.ts, validation.ts, contracts/index.ts; mới BulkUserCreate.tsx/bulkUserInput.ts; sửa admin/users/page.tsx, profile/page.tsx, styles.css. Thêm unit/bulkUserInput và integration/bulkUsers (hash/login/auth/invalid/missing-dept/replay/concurrent/revocation/rate/DB/audit). Đồng bộ ADR-051, Scope/F01/OpenAPI/DataModel/security/map/handoff. Không dependency/env mới. Giới hạn: TSV không hỗ trợ ô có Tab/newline nội bộ; sau mất mạng/hết quyền giữa batch cần kiểm tra danh sách vì có thể đã lưu phần đầu, không tự rollback/retry.

## Chỉ tạo âm thanh bằng VieNeu — 2026-12-04

Kết quả cuối: lint không warning, typecheck, unit100suites/1.282tests, integration27suites/631tests và npm run build đều PASS/exit0; OpenAPI parse và git diff --check đạt. Build tại tmp/pdf-linked-reader-build-8b44761b; đã đóng browser/server thử và xác nhận3311 không có listener. VieNeu runtime thử đã thoát; không commit/push hoặc chạy hook review.

- Theo yêu cầu mới nhất, production factory mới createDocumentAudioProvider chỉ dựng AudioSpeechProvider với một route VieNeu; không khởi tạo ElevenLabs/Piper và không fallback. app.ts bỏ cấu hình đa engine và không mount standalone speech legacy. env.ts bỏ các biến/validation khởi động ELEVENLABS_*, PIPER_*, TTS_ENABLED, TTS_CACHE_MAX_ENTRIES; các cờ cũ không bật lại engine. .env.example chỉ hướng dẫn VieNeu; .env local giữ VIENEU_* và bật VieNeu như cũ, đã gỡ các dòng cấu hình/key retired mà không in hoặc backup bí mật.
- DocumentAudioPlayer chỉ nhận voice vieneu__ từ catalogue và bỏ nhóm/lời nhắc ElevenLabs/Piper. Browser với catalogue trộn3engine xác nhận chỉ hiện VieNeu, POST gửi voice_id vieneu__vi; bản âm thanh legacy vẫn phát được. Giữ data/history/fileMP3/WAV và các quyền nghe/tải; không đổi API Audio Version/schemaDB hoặc migrate tài liệu. Endpoint standalone /speech/voices và /documents/{id}/speech không mount, trả404; đã bỏ chúng khỏi OpenAPI. Adapter/parser/error legacy còn trong source để kiểm thử tương thích, không có production factory/route nối ra ngoài.
- Thêm unit createDocumentAudioProvider (6ca): tắt VieNeu không tự bật engine khác dù cờ cũ true, catalogue không khởi chạy engine/HTTP, chặn retired/unknown voice, VieNeu lỗi không fallback. env tests thay các giả định hỗ trợ provider cũ bằng ignored-settings/VieNeu validation. Thêm ca phát file đã lưu khi provider undefined; integration bổ sung409 cho voice ElevenLabs/Piper, giữ401/403/404/duplicate/playback-no-synthesis hiện có.
- Runtime từ cấu hình thật local qua factory mới, văn bản synthetic: chỉ1voice VieNeu, WAV125.324bytes,2,61giây,14.390ms. Không gọi ElevenLabs, không sửa bản âm thanh doanh nghiệp. Report tmp/vieneu-only-runtime.json, WAV tmp/vieneu-only-runtime.wav. Không cài dependency, tải model hoặc thu hồi key tại nhà cung cấp.
- File chính sửa: app.ts, config/env.ts, interfaces/http/validation.ts, DocumentAudioPlayer.tsx, .env.example/.env local, unit/env/documentAudioService, integration/publicDocumentShare; mới infrastructure/speech/createDocumentAudioProvider.ts và unit/createDocumentAudioProvider.test.ts. Đồng bộ ADR-050, scope, F03.3, HANDOFF, CODEBASE_MAP, SECURITY_RULES, DATA_MODEL, OpenAPI. Cần deploy/restart API/frontend cùng bản; VPS chưa cài model phải cấu hình VieNeu theo HANDOFF.

## Kiểm tra tạo phiên bản âm thanh — 2026-12-04

Kết quả cuối: npm run lint (không warning), npm run typecheck, npm run test (99suites/1.276tests), npm run test:integration (27suites/631tests), npm run build đều PASS/exit0. Build tại snapshot tmp/pdf-linked-reader-build-9911e398. WAV thử có tín hiệu PCM khác0 (peak32018,RMS4182,36), không chỉ là header/dữ liệu rỗng. Đã đóng browser/server Next thử và xác nhận3311 không còn listener; mọi process VieNeu thử đã thoát, không để dịch vụ thử chạy nền.

- Kiểm tra cấu hình local bằng allowlist trường không bí mật: VieNeu bật, Python/runner/model tồn tại; không in key/.env, không thay cấu hình. Chạy provider thật offline với câu synthetic: WAV137.324bytes,2,86giây, thời gian11.269ms. Chạy DocumentAudioService thật với repository/storage thử và VieNeu: PENDING→READY,2section,4,53giây,217.528bytes,16.772ms; không partial, cả hai section đọc lại được. Không tạo/sửa Audio Version của tài liệu doanh nghiệp và không gọi ElevenLabs thật.
- Xác nhận lỗi UI bằng browser: tạo lại đã có2bản READY nhưng select/player vẫn giữ id/giọng cũ. Sửa DocumentAudioPlayer.tsx giữ id generation từ POST, theo dõi qua polling; khi id đó vào versions READY thì chọn đúng bản mới (không tự phát). Nếu người dùng chủ động chọn bản cũ trong lúc chờ thì giữ lựa chọn đó. Generation FAILED giữ bản cũ nghe được; phản hồi cũ/ngoài document+token scope hoặc GET đến muộn không ghi đè trạng thái tài liệu hiện tại. Chặn thao tác ghi trùng trong cùng scope, reset busy/error/message khi đổi tài liệu.
- Browser regression: trước sửa select111… sau khi ready222… vẫn111…; sau sửa tự chọn222… và hiển thị đúng giọng mới. Chọn111… chủ động lúc đang tạo vẫn giữ111… sau hoàn tất. Mô phỏng FAILED giữ111…/1bản kèm lỗi. Phát WAV thật VieNeu trên player: duration2,86s, readyState≥2, pause không có media error, đổi tốc độ1,25x; mobile390px không tràn ngang. Ảnh tmp/audio-review-mobile.png. Đây là kiểm tra decode/playback, không phải nghiệm thu phát âm/chất lượng giọng bằng người nghe.
- Runtime/metadata thử tại tmp/audio-runtime-review.json và tmp/audio-generation-runtime/report.json; WAV synthetic tại tmp/audio-runtime-review.wav và tmp/audio-generation-runtime/. Browser dùng API fixture; unit/integration hiện có kiểm tra role/401/403/404, invalid params/body, duplicate generation, lease/CAS, progress, partial/history, public grant/stale source và playback không gọi TTS. Không thêm test chỉ phản chiếu JSX/state; các chuỗi tương tác được kiểm tra trên browser.
- Lượt này chỉ sửa DocumentAudioPlayer.tsx và cập nhật CURRENT_STATE/F03.3; không thêm module, dependency, endpoint, field hoặc migration. Giới hạn cũ giữ nguyên: CPU sinh theo section và nạp model cho mỗi section, tài liệu dài vẫn cần thời gian; restart API có thể làm generation chưa xong hết lease rồi cần Admin retry. Không suy latency tài liệu dài từ câu thử ngắn.

## Kiểm tra hồi quy website và sửa lỗi form — 2026-12-04

Kết quả bàn giao: cả năm lệnh bắt buộc PASS (exit0), lint không warning, typecheck không lỗi; RAG eval150/150 PASS. Đã đóng browser QA và dừng hai server thử, xác nhận3311/4311 không còn listener. Không để watcher/server do AI khởi động chạy sau bàn giao.

### Các lỗi xác nhận và đã sửa

- Tên/Mã của form tạo danh mục/phòng ban trắng chữ trên nền trắng trong dark theme (browser đo rgb255/255/255 cho cả hai). Workspace modal hiện dùng màu chữ/nền theo theme tokens cho mọi input/select/textarea; field Tên/Mã có type=text, cả dark/light đều đọc được. Không phụ thuộc việc từng input có khai báo type để nhận màu.
- Pattern HTML của mã `[A-Za-z0-9_-]+` bị trình duyệt dùng RegExp v từ chối, làm mã có khoảng trắng vẫn được gửi. Đã escape dấu gạch ngang; browser xác nhận patternMismatch=true và không phát POST cho mã sai, mã có gạch ngang hợp lệ vẫn gửi. Backend validation không đổi.
- Hộp thoại upload, tạo danh mục/phòng ban và sửa tài khoản chưa có focus containment/nhãn dialog/Escape. Thêm WorkspaceFormDialog dùng native dialog: focus đầu form, giữ Tab trong modal, khóa body scroll, Escape/Hủy trả focus về nút mở, không đóng khi request đang gửi. Tạo master data khóa nút gửi và xóa lỗi cũ khi mở lại; lỗi409 giữ dữ liệu để sửa.
- Nhập năm10000 vào ngày hết hạn chia sẻ làm RangeError trong render, trắng toàn trang. shareExpiry.ts chỉ resolve khi lưu, kiểm tra ngày thực/năm4chữ số/quá khứ, hiển thị lỗi trên dialog. Relative expiry tính từ lúc lưu, ngày đã lưu và min date dùng lịch local thay vì UTC cắt chuỗi. Mở lại với expires_at=null trả Không hết hạn, không giữ ngày cũ. Nút lưu bị khóa khi chưa tải được trạng thái share để tránh lưu đè grant bằng giá trị mặc định.

### Kiểm tra và phạm vi kết luận

- Browser trên frontend Next thật trong snapshot riêng, API dữ liệu synthetic; không sửa dữ liệu doanh nghiệp hoặc gọi model trả phí. Duyệt desktop: homepage/login, kho User/Admin, tài khoản, phòng ban/danh mục, Dashboard, hỏi đáp, chia sẻ, hồ sơ local, gửi/duyệt và public viewer. Duyệt mobile390px cả light/dark cho12 trang chính: không tràn ngang toàn trang; bảng rộng cuộn trong vùng riêng. Không coi checkbox có color=background là lỗi ô chữ.
- Kiểm tra sâu form: required/pattern chặn dữ liệu sai, uploadTXT thành công, master-data409 giữ dữ liệu và chỉ một POST, busy không đóng bằng Escape, focus trở về opener, tài khoản edit và modal mobile. Chia sẻ503 không cho lưu; năm10000 hiện lỗi không crash; mở lại bỏ expiry cũ. Browser final scenarios không có uncaught pageerror.
- API Express dùng fixture in-memory riêng cổng4311: đăng nhập bằng bcrypt/JWT thật của fixture, hai lượt database questions qua SSE giữ cùng session; hỏi trùng hiện cảnh báo, không phát request thứ ba. Token sai bị chuyển về login. Chat/history/ACL/feedback, duplicate/CAS, upload/processing/public grants được kiểm tra thêm bởi integration suite; không coi history mock rỗng của browser harness là kiểm tra persistence MongoDB thật.
- PDF2trang: thêm relation hiện overlay ngay, không fetch lại nguồn; zoom, trang2 và highlight đạt. User/Admin không có tab Bản gốc, nút tải còn; DOCX rendition hiện, XLSX Sheet2 giữ giá trị, TXT/MD không chạy script, public legacy allow_original_view=true không gọi original endpoint.
- Các lệnh bắt buộc: npm run lint, npm run typecheck, npm run test (99 suites/1.276 tests), npm run test:integration (27 suites/631 tests), npm run build. Dataset npm run test:rag-eval đạt150/150 tình huống trong13 nhóm, gồm cả development/holdout; model=mock. Build tại tmp/pdf-linked-reader-build-414dba3c để không ghi đè build người dùng; xem các log tmp/site-audit-*-final.log và tmp/rag-evaluation/summary-all.json. Kết quả cuối từng lệnh được xác nhận sau khi kết thúc, không suy từ HTTP200 hoặc chỉ từ compile.
- File sửa trong lượt: admin/documents/page.tsx, admin/master-data-page.tsx, admin/users/[userId]/page.tsx, workspace-theme.css, DocumentShareDialog.tsx; mới WorkspaceFormDialog.tsx, shareExpiry.ts, unit/shareExpiry.test.ts (12 ca). Cập nhật CURRENT_STATE/CODEBASE_MAP. Không đổi API/DB/dependency/env hay triển khai/push, không chạy hook review.
- Đánh giá: các luồng đã kiểm tra đủ ổn cho demo có kiểm soát. Chưa có cơ sở kết luận không còn lỗi hoặc sẵn sàng production: chưa kiểm thử tải đồng thời trên VPS, chưa đo model thật/OCR thật với tập tài liệu doanh nghiệp đa dạng, chưa kiểm chứng backup/restore và vận hành Atlas trên môi trường triển khai. Dataset mock kiểm tra routing/context/ACL/plumbing, không chứng minh chất lượng câu trả lời của LLM. Không thực hiện migration/reindex hay khôi phục tệp gốc legacy bị thiếu.

## Ô phiên bản đầu tiên của Admin — 2026-12-03

- Kiểm tra cuối: npm run lint, npm run typecheck, npm run test (98 suites/1.264 tests), npm run test:integration (27 suites/631 tests), npm run build đều PASS. Build trong snapshot riêng, đã đóng browser QA; không khởi động server kiểm thử mới, giữ nguyên dịch vụ localhost:3001 của người dùng. Chỉ sửa form Admin và bản ghi CURRENT_STATE trong lượt này.

- Sửa apps/web/src/app/admin/documents/page.tsx: thêm type="text" cho input phiên bản chỉ đọc để nhận đúng style modal dark. Trước sửa browser đo chữ rgb(255,255,255) trên nền rgb(255,255,255); sau sửa chữ trắng/nền rgb(15,23,42), light chữ rgb(23,40,61)/nền rgb(243,246,250). Giá trị vẫn v1 theo hợp đồng hiện có, không phải dữ liệu rỗng. Thêm chú thích được nối aria-describedby: phiên bản đầu tiên tự động là v1.
- Browser QA tại localhost:3001 dùng context riêng và mock API, chỉ mở form/đo màu/chụp ảnh; không gửi upload hay sửa dữ liệu, không dừng server người dùng. Không đổi API/DB/dependency/vận hành; không thêm module hoặc test nghiệp vụ vì đây là lỗi type/style input. Các test v1/upload/validation/ACL/CAS hiện có giữ nguyên.

## Nội dung theo trang gốc, liên kết trong PDF và TXT/MD — 2026-12-03

- Nội dung User/Admin ưu tiên PDF nguồn hoặc rendition DOC/DOCX qua LibreOffice hiện có; giữ phân trang, chọn chữ, tìm kiếm/highlight, zoom và tải lười. Thêm PdfReadingOverlay/pdfReadingLinks, chỉ hiện quan hệ Admin đã xác nhận và backend đã lọc quyền; khớp note/mã/tên qua nhiều text span. Danh sách liên kết nằm ngay trong tab để PDF scan/không có từ khớp vẫn có thể mở toàn tài liệu. Không ghi lại nguồn, không kích hoạt URL annotation tùy ý. Bản canonical đã sửa tay hoặc rendition lỗi vẫn dùng trích xuất; XLS/XLSX giữ sheet.
- Bỏ tab Bản gốc ở User/Admin/PublicDocumentView, giữ Tải bản gốc theo quyền. DocumentShareDialog bỏ cấp quyền xem bản gốc; PublicDocumentShareService luôn lưu/trả allow_original_view=false, kể cả legacy grant. Endpoint public original trả 403 sau resolve share, không đọc storage/convert; download/audio/text giữ grant riêng.
- FILE_TYPES/contracts, DocumentService, multipart routes, bộ lọc UI/planner/metadata/search và input upload/thay phiên bản nhận TXT/MD UTF-8. PlainTextExtractor kiểm tra encoding/controls/header PDF giả đuôi và nội dung rỗng, giữ newline, heading Markdown cơ bản; không chạy HTML/Markdown URLs. Không thêm dependency, migration, OCR hay thay cấu hình .env thật; cập nhật MIME mẫu và inspect:pipeline.
- File chính: User/Admin detail pages, SourceDocumentReader.tsx, PaginatedPdfViewer.tsx, PdfReadingOverlay.tsx, pdfReadingLinks.ts, PublicDocumentView.tsx, DocumentShareDialog.tsx, documentReadingLayout.ts, documentPresentation.ts, styles.css; contracts/index.ts, DocumentService.ts, PublicDocumentShareService.ts, TextExtractor.ts, PlainTextExtractor.ts, documentRoutes.ts và các mapper/regex file type. Tài liệu đồng bộ: scope, ADR-049, F03/F03-public/F04, API_CONTRACT, DATA_MODEL, SECURITY_RULES, HANDOFF, CODEBASE_MAP.
- Test thêm/sửa: pdfReadingLinks, plainTextExtractor, processingService, documentListFilters; integration documentSubmissions/documentFileVersions/publicDocumentShare/search. Bao phủ upload hợp lệ/giả MIME/UTF-8 lỗi, pipeline canonical/chunk/index, thay phiên bản, ACL/401/403/404, duplicate/CAS, share hết hạn/thu hồi và grant cũ. Không dùng tài liệu thật hoặc dịch vụ AI trả phí khi kiểm thử.
- Kiểm tra: npm run lint PASS; npm run typecheck PASS; npm run test PASS 98 suites/1.264 tests; npm run test:integration PASS 27 suites/631 tests; npm run build PASS trong snapshot riêng tmp/pdf-linked-reader-build-47163276 để không ghi đè build của dịch vụ người dùng. Browser QA synthetic PDF 2 trang: thêm liên kết không điều hướng lại trang, internal/external overlays, zoom, highlight trang 2; User/Admin không có tab Bản gốc; DOCX có PDF rendition; XLSX đổi Sheet2; TXT/MD không thực thi script; public legacy grant không gọi original, vẫn có download. Mobile 390px đã kiểm tra ảnh, sửa label điều khiển trang; không lỗi console.
- Đã đóng trình duyệt kiểm thử, dừng Next test server và xác nhận cổng 3311 được giải phóng; không dừng dịch vụ người dùng. Không chạy hook review, không commit/push. Giới hạn: vị trí overlay cần PDF có text layer và cụm từ khớp; luôn có danh sách liên kết trong tab khi không khớp.

## Đồng bộ nhận diện trang tài liệu chia sẻ bên ngoài — 2026-12-03

- PublicDocumentView tại `/s/{shareToken}` và `/public/documents/{shareToken}` thay brand “Hệ thống Tài liệu”/document animation bằng AI Knowledge Hub với KnowledgeMark đúng artwork trang chủ. Thêm `KnowledgeHubBrand.tsx`, trang chủ chỉ import lại cùng SVG để tránh lệch logo; không thay thiết kế homepage. Public title/meta/browser title/footer, badge chỉ đọc/định dạng, tabs và error/loading cùng typography/theme tokens, header/card rộng thống nhất, title dễ đọc và skip link tới nội dung.
- Sửa PublicDocumentView.tsx, styles.css, app/page.tsx, public/layout.tsx và s/[shareToken]/page.tsx; metadata hai URL dùng title AI Knowledge Hub và noindex/nofollow/nocache/no-referrer. Không có WorkspaceLayout/AccountIdentity/JWT hay gọi API xác thực, không đổi public grants/API/DB/ACL/content renderer/bản gốc. Cập nhật scope/F03.2/map/handoff, không dependency/env/migration hoặc link phát hành mới.
- Lint không warning, typecheck, unit96suites/1.250tests, integration27suites/622tests và build PASS. Không thêm unit test chỉ kiểm tra literal/logo JSX; browser QA kiểm tra luồng thực với API/tệp giả lập, integration public share hiện có kiểm tra ranh giới quyền/validation. Build trong snapshot `tmp/public-brand-build-46bc2f5c` để giữ .next của người dùng.
- Browser QA: SVG public so sánh innerHTML bằng SVG homepage; brand có ở loading, EXPIRED/REVOKED/NOT_FOUND. Hai route đúng title/referrer/robots. Grant false vô hiệu tab Bản gốc và không có link tải, relation requires_login không lộ title riêng. Grant true hiện nút tải; lỗi original503 giả lập có thông báo an toàn. Summary panel vẫn hoạt động. 12 API requests ghi nhận đều anonymous, chỉ `/public/documents/...`, không auth API. Dark brand rgb241/245/249; mobile390 có document clientWidth/scrollWidth375/375 không overflow ngang. Ảnh `tmp/public-brand-light.png`, `tmp/public-brand-dark.png`, `tmp/public-brand-mobile.png`, `tmp/public-brand-expired.png`. Đã đóng browser/Next3311, không gọi AI/ghi tài liệu doanh nghiệp/commit/push/hook Antigravity.

## Nhãn quy trình gửi tài liệu — 2026-12-03

- Đổi “Gửi bản v1” thành “Gửi tài liệu” ở bước đầu quy trình trong DocumentSubmissions.tsx. Chỉ đổi nhãn giao diện; version đầu vẫn v1, không đổi upload/duyệt/ACL/API. Không thêm test cho literal.
- Lint/typecheck/unit/integration/build PASS; không khởi động server hoặc trình duyệt, không commit/push.

## Đổi nhãn Công khai — 2026-12-03

- Đổi “Công khai nội bộ” thành “Công khai” trong nhãn PUBLIC tại chi tiết tài liệu User/Admin và hai dropdown đề xuất/duyệt của DocumentSubmissions.tsx. Chỉ đổi chữ hiển thị; không đổi enum PUBLIC, quyền truy cập, API, dữ liệu hay cơ chế chia sẻ ngoài hệ thống. Không thêm test cho thay đổi literal; chạy lại các kiểm tra dự án trước bàn giao.
- Theo yêu cầu bổ sung cùng lượt, tiêu đề mặc định `/documents` của User đổi từ “Tài liệu được phép truy cập” thành “Kho tài liệu”; view Gần đây/Đã đánh dấu/Kết quả tìm kiếm giữ tiêu đề tương ứng, không đổi bộ lọc hay ACL.
- Lint, typecheck, unit96suites/1.250tests, integration27suites/622tests và build PASS. Sau đổi tiêu đề User chạy lại build toàn workspace trong snapshot riêng PASS. Không khởi động server/browser hoặc chạy hook, không commit/push.

## Hoàn thiện giao diện, bản đầu v1 và đánh giá Admin — 2026-12-03

- Submission User/Admin có header/quy trình/list riêng; gửi mới, sửa và duyệt mở dialog native responsive, khóa đóng khi busy, focus ban đầu/ESC/restore/body scroll. Danh sách thêm nhãn version/phân loại, tách nút chính/phụ/nguy hiểm, empty state, phân trang; reason bắt buộc ở form nếu từ chối. Form gọn, bảng có scroller riêng, dark input rõ chữ. Admin upload trực tiếp đổi nhãn tiếng Việt và hiện phiên bản đầu read-only.
- Shared `INITIAL_DOCUMENT_VERSION=v1`; saveUpload luôn lưu v1 cho direct Admin và submission, label initial từ client không quyết định version. DTO/current/archive fallback v1 cho revision0 thiếu nhãn, không migration/backfill/đổi nhãn cũ đã đặt. Dedupe version coi fallback initial v1 đã tồn tại; bản thay thế vẫn Admin tự nhập nhãn khác. Không đổi API shape, có cập nhật OpenAPI/Data Model cho semantics.
- HistoryService.upsertFeedback bỏ chặn role ADMIN, vẫn yêu cầu chat.user_id===actor.id. Admin/User cùng đánh giá lịch sử hoặc live answer qua QuestionAnswerView; rating panel nằm sau câu trả lời, có busy/validation lý do/ghi chú. Không mở lịch sử hay phản hồi thay User. Feedback vẫn upsert idempotent, không vào prompt/training.
- Runtime sửa: contracts/index.ts; DocumentService.ts, documents/types.ts, documentFileVersions.ts, HistoryService.ts; DocumentSubmissions.tsx, QuestionAnswerView.tsx, DocumentFileVersions.tsx, Admin documents/page.tsx và styles.css. Regression cập nhật documentService, documentDto, documentFileVersions, documentSubmissions, historyService, historyFeedback; thêm kiểm tra Admin own/cross-owner/invalid/no-auth/idempotency và legacy v1/duplicate v1. Scope/F03/F08/ADR-048/security/model/OpenAPI/map/handoff cập nhật. Không dependency/env/module/entrypoint mới.
- Lint không warning, typecheck, unit96suites/1.250tests, integration27suites/622tests và production build PASS. Snapshot `tmp/submission-polish-build-5009cf1c`, hash223file runtime khớp workspace, giữ .next của người dùng. Contracts workspace đã build cho export hằng mới. OpenAPI parse457internal refs resolved.
- Browser frontend thật + API/tệp giả lập: upload multipart đóng dialog sau lưu, list hiện v1, reject bắt buộc reason; focus nằm trong dialog và ESC trả về nút mở. Desktop dialog758×780px; mobile viewport390/dialog338px không overflow ngang, cuộn dọc nội bộ. Admin history gửi HELPFUL rồi NOT_HELPFUL/OTHER/comment, live answer HELPFUL đúng chat_id; User còn nút đánh giá. Dark input rgb241/245/249 trên nền rgb12/20/34. Ảnh `tmp/submission-polish-upload-desktop-final.png`, `tmp/submission-polish-upload-mobile.png`, `tmp/submission-polish-review.png`, `tmp/submission-polish-admin-feedback.png`. Browser và Next3311 đã đóng, xác nhận cổng free. Không gọi AI/ghi tài liệu doanh nghiệp/commit/push/hook Antigravity.

## Mọi tài khoản gửi tài liệu, Admin duyệt — 2026-12-03

- Đã thêm luồng `/document-submissions` cho ACTIVE account, gồm upload riêng PENDING_REVIEW, list riêng owner/Admin, download gốc no-store, sửa metadata/hủy khi chờ, Admin duyệt/từ chối có lý do và chọn ACL. Giao diện ở `/documents/submissions` và `/admin/documents/submissions`, liên kết từ kho User/Admin. Admin mặc định lọc Chờ duyệt, có mọi trạng thái/phân trang; upload trực tiếp Admin vẫn giữ.
- Tái dùng validation upload hiện có và unique checksum/code, private storage; không thêm dependency. `SUBMISSION_RATE_LIMIT_PER_15_MINUTES` mặc định10, limiter trước multipart. Backend recheck ACTIVE/token_version/role sau I/O với actor snapshot bất biến, CAS marker/creator/updated_at/PENDING_REVIEW/deleted; race/duplicate/stale trả409. Audit submit/edit/download/approve/reject/withdraw, cleanup orphan chỉ trước commit. Queue lỗi sau approve giữ durable PENDING. Trước duyệt không OCR/AI/embedding; worker chỉ claim PENDING và consume chỉ READY.
- `documents` thêm status PENDING_REVIEW/REJECTED/WITHDRAWN, submitted_at và review metadata optional. Hai index phân trang theo owner/submitted_at. Không backfill tài liệu cũ. Owner approved chỉ list/download theo ACL hiện tại/READY, không dùng quyền sở hữu để đọc phiên bản đã đổi quyền. Catalog Mongo AND access filter để query status không ghi đè READY/ACL. Từ chối/hủy giữ tệp riêng cho tới Admin xóa; chưa có resubmit rejected/khôi phục hoặc upload version USER, quota tổng storage hay antivirus mới.
- File runtime sửa: contracts/index.ts, config/env.ts, DocumentService.ts, documents/types.ts, mongodb/documentRepository.ts, documentRoutes.ts, validation.ts, DocumentProcessingStatus.tsx, hai trang kho User/Admin, styles.css. Thêm DocumentSubmissions.tsx và hai entry page submissions. Test thêm `documentSubmissions.test.ts` (13 integration), `documentSubmissionRepository.test.ts` (5 unit), một env regression; cập nhật stub `documentService.test.ts` để trả đúng Admin theo ID khi recheck role và setupEnv.ts cố định rate limit thử nghiệm. Scope/F03/ADR-047/security/model/OpenAPI/map/handoff/.env.example đã cập nhật.
- Lint, typecheck, unit96suites/1.247tests, integration27suites/620tests và build đều PASS. Sau khi giới hạn review metadata chỉ owner/Admin, chạy lại13integration và4unit suites/125tests liên quan PASS; DTO tài liệu USER không lộ review_reason/reviewed_by. OpenAPI parse thành công,457 internal refs resolved. Production build PASS trong `tmp/document-submissions-build-a60b9091`; hash223file runtime khớp workspace. Build contracts trong workspace để workspace node_modules dùng đúng kiểu status mới; .next người dùng được giữ.
- Browser QA trên frontend thật + API/tệp giả lập: upload multipart có tiến độ, sửa tiêu đề, hủy, Admin duyệt PUBLIC hoặc từ chối kèm lý do, filter trạng thái, form reset; dark mode input sáng rgb241/245/249 trên nền rgb12/20/34. Mobile390 không tràn trang: viewport/page scrollWidth375/375, reader343/343, bảng cuộn riêng342/760px, cột tên206px. Ảnh `tmp/submissions-user-mobile-final.png`, `tmp/submissions-admin-desktop.png`. Không đọc/ghi dữ liệu doanh nghiệp, gọi AI, commit/push hoặc hook Antigravity. Đã đóng browser thử, Next dev/production3311; xác nhận cổng không còn listener.

## Nối dòng mềm trong tab Nội dung — 2026-12-03

- `documentReadingFlow.ts` thêm projection paragraph: nối single LF/CRLF/CR thành khoảng trắng, tự dàn dòng theo màn hình; đồng bộ các styled runs kể cả CRLF cắt qua ranh giới run. Giữ đậm/nghiêng/gạch chân, aliases trang/element và dữ liệu canonical bất biến. Không đổi API/DB/quyền, nguồn tìm kiếm, RAG, tệp gốc hay XLS/XLSX.
- Giữ block riêng, dòng trống (kể cả có khoảng trắng), heading/list/table, ngắt trước bullet/đánh số, ngắt sau nhãn dấu hai chấm, paragraph spreadsheet, vùng ký căn phải và chú thích ảnh căn giữa. Các dòng PDF có geometry tiếp tục dùng bộ kiểm tra khoảng cách/cột/indent hiện có; không tự gộp block thiếu bằng chứng vì có thể làm sai bố cục.
- Thêm 13 regression trong `documentReadingFlow.test.ts`: các kiểu newline, nhiều break, CRLF qua nhiều styled runs, đoạn trống, mục danh sách, vùng ký/bảng/caption, text/runs không đồng bộ, text rỗng, bảng tính và bất biến canonical. Cập nhật scope/F03/handoff; không thêm module/dependency/biến môi trường/migration.
- Xác minh: lint không warning, typecheck PASS; unit 95 suites/1.241 tests PASS; integration 26 suites/607 tests PASS. Sau tối ưu quét ký tự trước newline, chạy lại 2 suites liên quan/33 tests PASS. Build sản xuất PASS trong snapshot `tmp/soft-line-reading-build-f1e3fee0` để giữ .next của người dùng; đối chiếu hash220file nguồn runtime khớp workspace.
- Browser QA frontend thật + API giả lập: User/Admin nối đúng câu và giữ styled spans/đoạn trống/list/bảng/chữ ký; tìm kiếm có highlights. Viewport390 không overflow ngang (reader251px/scrollWidth251px). Ảnh `tmp/soft-line-reader-desktop.png` và `tmp/soft-line-reader-mobile.png`. Đã đóng browser thử và Next cổng3311, xác nhận không còn listener. Không sửa nội dung tài liệu thật, không upload/reindex, commit/push hay chạy hook Antigravity.

## Tab Nội dung cuộn liên tục và highlight — 2026-12-02

- Theo yêu cầu mới nhất, PDF/DOC/DOCX trong User/Admin TEXT render trực tiếp bản structured/text đã xử lý từ đầu đến cuối. Bỏ import/mount SourceDocumentReader, không gọi /preview?purpose=reading trong TEXT, không tự đổi source/extracted khi nhập/xóa tìm kiếm. StructuredDocumentSheetView reflow non-spreadsheet thành một dòng nội dung, bỏ giấy phân trang/footer/nút Xem tiếp và giới hạn8trang. Container non-spreadsheet không còn maxHeight85vh/nested scrollbar; giữ typography, bảng/ảnh/đoạn và provenance trang/element aliases.
- Tìm trong tài liệu giữ highlight tương đối/tuyệt đối, Trước/Sau vị trí, nguồn ở cuối tài liệu và bảng. Links do Admin gắn vẫn có màu/link; raw HTML nguồn vẫn escape. Clear chỉ bỏ marks, không ẩn trang hoặc đổi mode. XLS/XLSX giữ sheet selection/scroller; public non-reflow không đổi. Bản gốc giữ OriginalDocumentViewer/preview riêng. Không thay API/DB/RAG/OCR/source file hoặc quyền.
- Mã sửa: hai detail pages User/Admin, StructuredDocumentSheetView.tsx, documentReadingLayout.ts, styles.css. Unit regression thay pagination cũ bằng20trang đầy đủ + aliases trang cuối/thứ tự/bất biến canonical. Cập nhật ADR-046, scope/F03/map/handoff. SourceDocumentReader và các endpoint rendition cũ giữ cho tương thích, không còn là default TEXT.
- Xác minh: `npm run lint` PASS không warning; `npm run typecheck` PASS; `npm run test` PASS95suites/1.228tests; `npm run test:integration` PASS26suites/607tests; `npm run build` PASS snapshot `tmp/continuous-reading-build-b2349ed4`, giữ .next người dùng. Không dependency/migration/API contract mới, không commit/push/hook Antigravity.
- Browser QA frontend thật + API giả lập, không dữ liệu doanh nghiệp: Admin PDF12trang có đủ từ đầu, không paper cards/load-more/PDF canvas, computed maxHeight=none, không request preview trong TEXT. Highlight hiện ở đoạn và bảng; Sau cuộn tới source trang12; clear bỏ mark nhưng vẫn đủ12trang; mobile390 không overflow. User DOCX có3marks và trang12, Bản gốc vẫn gọi preview (kiểm tra với response503 giả lập có kiểm soát). XLSX chọn Sheet2 đúng và không thành continuous reader. Ảnh `tmp/continuous-reader-highlight.png`, `tmp/continuous-reader-mobile.png`, `tmp/continuous-reader-last-page.png`; test trình duyệt và server Next cổng3311 đã đóng, cổng được giải phóng. Kết quả này kiểm tra UX/plumbing trên nội dung giả lập, không đánh giá lại chất lượng trích xuất/OCR.

## Tải phiên bản tệp mới và cải thiện RAG — 2026-12-02

- Admin detail có nút **Phiên bản tài liệu**, dialog upload/progress/history/download. Giữ ID/mã/title/description/ACL/danh mục/phòng ban/quan hệ/link; current mới PENDING/ORIGINAL, chỉ READY tham gia hỏi đáp. Tệp gốc cũ được giữ để Admin tải lại. Không tự restore hoặc tạo bản sao tài liệu trong catalog.
- Backend thêm POST/GET `/documents/{id}/versions` và GET historical download; validation file dùng pipeline hiện có, nhãn mới/snapshot bắt buộc, Admin/token_version kiểm tra lại sau I/O. Một Mongo CAS updated_at/checksum/file_revision/status lưu current và archive nguyên tử. Trùng/stale/concurrency409; checksum/type/size/metadata sai bị chặn. Queue lỗi giữ durable PENDING; DB/CAS lỗi xóa orphan mới, audit lỗi sau commit không xóa current. Giữ processing_attempts, bỏ checkpoint/resume/summary/lease cũ. Xóa tài liệu xóa cả file history trước metadata tombstone để storage lỗi còn key retry.
- File epoch nội bộ được đưa qua authorized catalog; planner/history/RAG/agent ngăn dữ liệu của file cũ và recheck source trước/sau model. History cũ hiện thông báo tài liệu đã có bản mới. `chats.source_read_at` theo request start giúp các lượt failed/pending không hồi sinh tác vụ phiên bản trước. Preview cache theo checksum, media fetch no-store. Không đọc/sửa tài liệu doanh nghiệp hoặc gọi AI thật trong lượt này.
- Cải thiện tiếp theo: `summaryCandidates.ts` đọc mẫu đầu/giữa/cuối dựa chunk_count; hai slot dùng đầu/cuối. Giữ candidate/topK/context budgets và số lượt LLM, lọc trùng/ngoài nguồn, bảo toàn chunk/page provenance. Đây vẫn là tóm tắt từ các đoạn được chọn, không bảo đảm toàn văn. Đánh giá chất lượng model trên bộ dữ liệu doanh nghiệp thật chưa thực hiện.
- Tests thêm file lifecycle/CAS/invalid/auth/role/missing/concurrent/replay/storage/DB/queue/audit/cleanup/actor revoked, stale history/planner/mid-flight OpenAI source replacement, candidate sampling/budget/provenance. `npm run lint` PASS không warning; `npm run typecheck` PASS; `npm run test` PASS 95 suites/1.228 tests; `npm run test:integration` PASS 26 suites/607 tests. OpenAPI parse bằng js-yaml PASS. `npm run build` PASS tại snapshot `tmp/document-versions-build-d18169f1`, đối chiếu 220 source files không khác; API/contracts build tại workspace cũng PASS, không thay .next của người dùng.
- Browser QA trên frontend thật + API giả lập riêng: desktop1280, mobile390 không tràn ngang; Escape và focus return đúng; submit gửi file/version/expected_updated_at đúng, trạng thái PENDING khóa upload tiếp. Dark input sáng trên nền tối (rgb241/245/249 trên rgb12/20/34), screenshot kiểm tra trực quan. Ảnh `tmp/version-modal-desktop.png`, `tmp/version-modal-mobile.png`, `tmp/version-modal-dark.png`. Đã đóng browser và server Next test cổng3311, xác nhận cổng giải phóng. Không dừng dịch vụ người dùng, không dependency mới, migration, commit/push hoặc hook Antigravity.
- Cập nhật ADR-044/045, scope, F03/F07, OpenAPI/Data Model/security/map/handoff. API/frontend/contracts cần triển khai cùng bản; xem HANDOFF mục 2026-12-02 để sử dụng.

## OpenAI sinh câu trả lời, agent và tóm tắt — 2026-11-30

- Theo yêu cầu chuyển toàn bộ LLM sang API: thêm `OpenAiLlmProvider`, factory `createGenerationProvider`, wiring RAG/thông thường/read-only agent và processing summary. Planner vẫn độc lập. Local bật `RAG_LLM_PROVIDER=openai`, `RAG_PLANNER_PROVIDER=openai`, `AI_SUMMARY_PROVIDER=openai`, giữ key hiện có; model lấy cấu hình gpt-6-luna. Budget generation 2.048 token, deadline 45 giây, function-tool effort none.
- Text/JSON qua Responses; function tools qua Chat Completions, store:false và tool IDs dựng lại trong request. Kiểm tra thật phát hiện gpt-6-luna không nhận function tools với reasoning_effort=low trên Chat Completions; đã chuyển effort tools sang cấu hình mặc định none và xác minh tool call/kết quả tool thành công. Không thêm dependency, không provider fallback/retry sau HTTP lỗi; giữ vòng sửa JSON/citation tối đa hai lượt có sẵn của RAG.
- Nội dung/chunk đã lọc quyền, text summary có giới hạn và lịch sử trả lời hợp lệ được gửi API khi bật. Bảo toàn JWT/session/TTL/ACL/READY trước và sau API, schema/citation/allowlist tools chỉ đọc. Lịch sử RAG mới ghi đúng `llm_provider=openai`; startup/timing có provider/model và số đo OpenAI. Embedding/index/OCR/TTS không đổi, không reindex, không tự tạo lại summary/hội thoại cũ.
- API thật với nội dung giả lập, không MongoDB/tài liệu doanh nghiệp: answer 7.307 ms/298 output tokens ở lượt đầu, 2.534 ms/140 tokens ở lượt sau; tool call 4.003 ms, tool result 4.828 ms. Báo cáo `tmp/openai-generation-live.json` giữ lượt sau. Planner synthetic PASS 5.058 ms (`tmp/planner-benchmark/1796056450641.json`), selected-summary shortcut khoảng 10 ms không gọi planner. Đây là phép đo nhỏ, không phải total RAG production hoặc cam kết mọi câu dưới 10 giây.
- Unit provider/factory/config + integration OpenAI answer gồm scope, metadata, quyền/JWT/input invalid, không tìm thấy, revoked READY, API lỗi/429, citation giả, database shortcut. `npm run test` PASS 92 suites/1.215 tests sau khi chạy riêng; lượt đầu hai PDF/OCR fixture quá timeout 5 giây dưới tải song song, không sửa test hoặc timeout ngoài scope. `npm run lint`, `npm run typecheck` PASS; `npm run test:integration` PASS 25 suites/581 tests; `npm run build` PASS trong `tmp/openai-generation-build-c1f86db9`, 216 source files đối chiếu không khác. API build tại workspace cũng PASS, giữ frontend .next đang mở.
- Kiểm tra thêm RagService thật với OpenAI và repository giả lập: COMPLETED, 1 citation hợp lệ, 394 ký tự trả lời, tổng 2.444 ms; model_ms 2.423, input 675/output 123 tokens. Báo cáo `tmp/openai-rag-live.json`, helper `tmp/validate-openai-rag.cjs`. Không dùng MongoDB/tài liệu doanh nghiệp; số đo không gồm latency database production. Các helper/test/build đều đã kết thúc, không để thêm dịch vụ nền.
- Đã cập nhật ADR-043, scope/F07, security/architecture/Data Model/OpenAPI/map/handoff. Cần chạy lại launcher đang giữ env cũ để bật trên UI; watcher reload source không đảm bảo thay env đã kế thừa. Không dừng/khởi động lại dịch vụ người dùng hoặc chạy Antigravity/commit/push.

## OpenAI hiểu ngữ cảnh, Ollama sinh câu trả lời — 2026-11-30

- Thêm `OpenAiPlannerProvider` và factory lựa chọn `RAG_PLANNER_PROVIDER=ollama|openai|auto`, inject riêng vào SemanticConversationPlanner/RagService/App. Answer generation, summary, embedding và agent giữ Ollama. Shortcut tóm tắt đang chọn và truy vấn database rõ ràng không gọi thêm API.
- Key phía backend `.env`; example mặc định Ollama. Local đã thêm các mục thiếu với auto, key trống, model cấu hình `gpt-6-luna`; không thay key có sẵn. OpenAI nhận câu hỏi/lịch sử câu hỏi và nhãn tài liệu đã lọc quyền, không nhận chunk/tệp/câu trả lời cũ. JSON mode được Zod/ACL kiểm tra lại; không retry/fallback sau lỗi API, giữ timeout/token budget riêng. Tham chiếu chi tiết câu trả lời cũ có thể cần làm rõ; store:false không là zero retention.
- Thêm telemetry planner/provider/model, thời gian/token OpenAI tách biệt Ollama. Thêm `npm run benchmark:planner -- both`, fixture giả lập không dùng database hoặc nội dung doanh nghiệp; báo cáo `tmp/planner-benchmark/1796054771318.json`. Lượt này: shortcut diễn giải khoảng 13 ms, planner Ollama câu khó timeout 30.015 ms; OpenAI not_run vì chưa có key. Không có bằng chứng tổng thời gian RAG dưới 10 giây và không coi benchmark này là PASS.
- Thêm unit provider/factory, bổ sung env/privacy/trace; integration tách provider, shortcut, malformed/auth, nguồn thiếu/không quyền, lỗi API, nguồn model đề xuất không hợp lệ và gửi lặp cùng session. Setup test ép Ollama/key rỗng để tránh dùng key local thật.
- Xác nhận: `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (91 suites, 1.188 tests); `npm run test:integration` PASS (24 suites, 571 tests); `npm run build` PASS trong `tmp/openai-planner-build-55a9407c`, đối chiếu 214 source files không khác. API build tại workspace cũng PASS. Build toàn bộ dùng bản sao để giữ frontend đang mở.
- Cập nhật ADR-042, scope/F07, architecture/security/API/Data Model, map và handoff. Không thêm dependency, migration, endpoint, commit/push hoặc gọi hook Antigravity. Không khởi động dịch vụ nền cho feature này; test/build/benchmark đã kết thúc, giữ dịch vụ sẵn có của người dùng.

## Khôi phục Ollama thiếu runtime sau cập nhật bị hủy — 2026-11-29

- Chẩn đoán local: frontend3001/backend4000 còn hoạt động; lúc đầu Ollama chưa chạy, sau khi mở lại cổng11434 có server v0.40.19 nhưng `/api/chat` trả500 vì thiếu `lib/ollama/llama-server.exe`. HTTP200 ở `/rag/query` SSE không chứng minh có câu trả lời hoàn tất. `upgrade.log` ghi bộ cài20:11 bị khóa ở `cuda_v13/cublasLt64_13.dll`, hủy20:12 rồi rollback xóa phần lớn runtime; thư mục lib lúc kiểm tra chỉ còn một DLL CUDA.
- Tải đúng gói Windows AMD64 v0.40.19 từ kho phát hành chính thức ollama/ollama. SHA-256 ZIP `0114b9f103d783b96f14390cf7f11d0fa360040b3ee9941f370fdee503cca308` khớp metadata GitHub, kiểm tra đường dẫn từng entry trước giải nén và target copy chỉ trong thư mục Ollama đã xác định. Sao lưu chương trình trước sửa ở `tmp/ollama-repair-4631373c/program-backup`; kết quả tại `result.json`, tham chiếu `tmp/ollama-repair-path.txt`.
- Dừng riêng các process thuộc thư mục Ollama, khôi phục57 tệp,18 tệp đã khớp được giữ. DLL CUDA còn khóa được đổi tên cùng thư mục sang `.pre-repair-*` rồi chép bản chính thức, giữ khả năng khôi phục; không đóng process không liên quan, tắt antivirus, thay ACL hệ thống hoặc reboot. Mở lại ứng dụng Ollama vốn đang chạy để trả lại trạng thái vận hành cho người dùng; frontend/backend không bị dừng. Không thêm model/cloud provider hoặc đổi `.env`/source ứng dụng.
- Đối chiếu hash manifest, số lượng/dung lượng blob trước/sau:3 model giữ nguyên; không xóa/tải lại model, không tác động MongoDB/tài liệu/vector index. Dùng đúng `createOllamaProviders(env)` kiểm tra model thật bằng dữ liệu thử tổng hợp: chat JSON hợp lệ (32,938ms gồm nạp model30,863ms), embedding768 chiều hữu hạn (18,100ms), schema RAG COMPLETED/answer/citation_keys hợp lệ (7,816ms,1 citation,120 ký tự). `/api/ps` xác nhận qwen3.5:4b dùng khoảng1.88GB GPU và embedding khoảng589MB GPU. Đây là kiểm tra provider/schema; không giả nhận đã đăng nhập/gửi câu hỏi riêng của người dùng qua UI. Số đo ở `tmp/ollama-runtime-validation.json`, không lưu prompt/tài liệu nhạy cảm.
- `npm run lint`, `npm run typecheck`, `npm run test` (1168/1168,90 suites), `npm run test:integration` (563/563,23 suites), `npm run build`, `git diff --check`: PASS. Unit lượt chạy đồng thời bị một fixture PDF quá5 giây; chạy lại nguyên lệnh một mình đạt, không sửa timeout/test hoặc source để vượt kiểm tra. Build dùng snapshot `tmp/paged-reading-build-14d2d442`; đối chiếu toàn bộ source API/Web/contracts với workspace không khác biệt, giữ `.next` người dùng. Không thêm test/module/dependency production cho sửa chữa runtime bên ngoài project.
- Cập nhật CURRENT_STATE/HANDOFF. Không Antigravity, commit/push hoặc gửi dữ liệu doanh nghiệp ra dịch vụ AI ngoài. Không còn process test/build do lượt này khởi động; Ollama trước đó của người dùng được khôi phục và giữ chạy cùng frontend/backend. Cơ chế phê duyệt tự động chặn lệnh dọn ZIP/thư mục staging theo chính sách thực thi, nên các tệp tạm vẫn còn; không thử cách khác để vượt chặn. Backup, báo cáo và DLL cũ đổi tên cũng được giữ.

## Nội dung có từng trang từ PDF/Word gốc — 2026-11-26

- Đổi mặc định Nội dung PDF/DOC/DOCX ở Admin/User từ HTML liền mạch sang PDF rendition nhiều trang vật lý. Thêm `components/PaginatedPdfViewer.tsx`, sửa `SourceDocumentReader.tsx`, hai trang chi tiết và CSS `.source-pdf-*`. Giữ trang bìa/khung/logo/vùng ký/ngắt trang/header/footer bằng engine nguồn thay suy đoán paragraph. Có trước/sau, nhập trang, zoom, số trang theo cuộn, text layer chọn/sao chép và lazy canvas quanh viewport; unmount trang xa. XLS/XLSX, public reader và Bản gốc một trang giữ luồng hiện có; search/focus/chỉnh sửa/revision>0 tiếp tục structured viewer. HTML `/reading` cũ còn tương thích, không còn là mặc định.
- `DocumentPreviewService.ts` cache nhiều nhất một rendition theo id/checksum/type, gộp retry đồng thời, bỏ cache lỗi và kiểm tra tài khoản/token/ACL/READY/checksum sau dựng và trên cache hit. Office jobs được tuần tự hóa chung; Windows dùng sibling `.com` nếu cấu hình `.exe` và có launcher đó, thêm norestore/nofirststartwizard; timeout/giới hạn/profile và cleanup hiện có. DOCX AI đã chạy native thành công; không chỉ mock converter. Không dependency/env/DB mới, không ghi nguồn/canonical/index.
- GET preview có query strict `purpose=reading` tại `validation.ts`/`documentRoutes.ts`, chỉ PDF/DOC/DOCX chưa sửa tay và so revision trước/sau I/O. Thiếu/hỏng nguồn trả lỗi phụ thuộc an toàn; frontend có lựa chọn bản trích xuất và thông báo rõ bố cục đó có thể khác gốc. Source buffer được copy trước khi PDF.js transfer nên chuyển qua trích xuất/quay lại vẫn mở được PDF.
- Thêm10 unit (`documentPreviewPagination.test.ts`) và5 integration (`pagedDocumentReading.test.ts`): retry/cache/invalidated checksum, generic file types, token/ACL/source status đổi giữa conversion, auth/ID/query/not-found, revision conflict, spreadsheet không đổi và thiếu original. Bộ kiểm thử dùng nguồn tổng hợp, không dữ liệu thật. Không thêm test chỉ so sánh mã JSX.
- Rà DB chỉ đọc mới nhất:10 READY. Có4 original đọc được: AI/USG DOCX dựng14 trang, baocao/BCTN DOCX44 trang, baocao/BCTTTN PDF50 trang, Thể lệ/UIT PDF10 trang. Đã render/xem cover và nhiều trang thân/ký/mục lục của nhóm này; bản DOCX có cả khung bìa và ô điểm số được giữ. Có thêm native fixture DOCX3 trang và DOC legacy3 trang (round-trip qua LibreOffice) để kiểm tra page break và bảng chữ ký. Không nói đã so với bản gốc của6 tệp legacy thiếu; trong đó4 PDF/DOCX liên quan viewer mới là NLDSD/ND367/TCTTB/TEST,2 còn lại là spreadsheet giữ renderer cũ.
- QA trên component React-PDF thật qua Next trong snapshot cô lập, private fixture server, không JWT/session Chrome người dùng. Đổi liên tiếp6 rendition đạt đúng page count/về trang1; nhập trang3/999, trước/sau, zoom, cuộn tới44/quay1, đổi sang trích xuất/quay lại, nguồn503 và không ló trang cũ đều đã kiểm tra. Desktop1440/mobile375 không tràn ngang toàn trang, giấy vẫn trắng ở dark. PDF.js có cảnh báo knockout/font đối với một số file, ảnh xem đã được kiểm tra; không cam kết pixel-perfect nếu thiếu font Office trên VPS.
- QA nhiều tài liệu bắt lỗi global PDF worker đang destroy khi mở tài liệu tiếp: đã đổi thành worker/port riêng mỗi instance và cleanup, dùng API `PDFWorker.create` có kiểu khai báo đúng. Lượt thử lại6 tài liệu không còn lỗi worker. Route test chỉ ở snapshot, đã xóa trước build production; browser/helper3107/Next3109 đã dừng, không dừng frontend3001/backend4000/Ollama người dùng. Ảnh/rendition thực ở `tmp/paged-reading-audit/`, không đưa vào public/source/test.
- Hoàn tất `npm run lint`, `npm run typecheck`, `npm run test` (1168/1168,90 suites), `npm run test:integration` (563/563,23 suites), `npm run build`, `git diff --check`: PASS. Build cô lập tại `tmp/paged-reading-build-14d2d442`, giữ `.next` local. Lượt build sau QA bắt declaration constructor PDFWorker chỉ cho port null; chuyển sang factory typed `PDFWorker.create` thay ép kiểu, chạy lại typecheck/build đạt. Runtime source khớp snapshot; không còn test route trong production build.
- Cập nhật SCOPE/F03/API_CONTRACT/DATA_MODEL/CODEBASE_MAP/HANDOFF/CURRENT_STATE. Không Antigravity, commit, push, upload lại, reindex hoặc restart dịch vụ người dùng. Cần build/restart cả API/frontend ở production; local watcher tải lại trang. Muốn nhóm thiếu nguồn có trang gốc cần khôi phục các tệp đó; không tự tạo nội dung/định dạng đã mất.

## Đưa nút Thêm liên kết vào hàng thao tác tài liệu — 2026-11-26

- Chỉ sửa giao diện ở `apps/web/src/app/admin/documents/[documentId]/page.tsx`: chuyển nút Thêm liên kết khỏi vùng bên dưới sang cạnh Tải bản gốc, cùng nhóm Thông tin/Bản gốc/Nội dung/Âm thanh/Tóm tắt/Hỏi đáp. Giữ điều kiện tab TEXT/không chỉnh sửa, disabled busy, dialog/handler/ARIA và quyền backend hiện có; không nhân đôi nút, không đổi API/DB/CSS/dependency hoặc cách vận hành.
- Không thêm test mô phỏng riêng cho thay đổi di chuyển JSX thuần túy. Toàn bộ `npm run lint`, `npm run typecheck`, `npm run test` (1158/1158, 89 suites), `npm run test:integration` (558/558, 22 suites), `npm run build`, `git diff --check`: PASS. Build trong snapshot `tmp/source-word-build-3092b2d1` với đúng trang đã sửa, giữ `.next` dev của người dùng.
- Visual QA trích đúng JSX hàng thao tác từ trang và dùng CSS production: desktop1440 có 8 nút trên cùng hàng, đúng một nút thêm liên kết trỏ dialog cũ; mobile375 tự xuống hàng và không tràn ngang. Đã xem ảnh `tmp/relation-button-desktop.png`, `tmp/relation-button-mobile.png`. Browser kiểm thử/helper3107 đã dừng, cổng được giải phóng; không dừng frontend/backend người dùng. Không Antigravity, commit hoặc push.

## Bản đọc Word riêng từ tệp gốc — 2026-11-26

- Hoàn tất sub-feature DOC/DOCX theo yêu cầu cải thiện trình bày như trang đọc văn bản. Thêm `SourceWordHtml.ts`, `SourceDocumentReadingService.ts`, `SourceDocumentReader.tsx`; nối ở `app.ts`, `documentRoutes.ts`, hai trang chi tiết Admin/User và CSS `.source-word-*`. Thêm `DocumentService.assertReadingAccess` để kiểm tra lại actor/token/ACL. `SourceFormatting.ts` bổ sung tùy chọn style kế thừa/paragraph trong bảng cho bản đọc và giới hạn suy luận tab chữ ký cho dòng ngắn, không kéo đoạn thân dài sang phải.
- Endpoint mới GET `/documents/:id/reading` trả HTML chỉ do renderer AST Word sinh với tag/style cho phép và escape text. Giữ paragraph/heading/inline emphasis/font/cỡ chữ/spacing/indent, danh sách nhiều cấp, bảng/cell gộp/cột, ảnh raster nhúng kiểm tra magic/kích thước và footnote. Không kích hoạt hyperlink hoặc ảnh từ xa/embedded style map; không gửi tài liệu tới AI/dịch vụ ngoài. HTML tách khỏi raw text/chunks/canonical, không ghi DB/tệp gốc/revision/hash/index.
- Chỉ READY DOC/DOCX revision0; JWT, trạng thái ACTIVE/token_version/ACL trước và sau render, revision đọc lại sau I/O. Cache một rendition theo checksum, gộp concurrent retry và bỏ cache lỗi. DOCX không chạy LibreOffice; DOC chuyển DOCX bằng `LibreOfficeWordConverter` local với profile/thư mục riêng, timeout/giới hạn PREVIEW có sẵn và cleanup. Không dependency/env/migration mới.
- Nội dung Word chưa sửa tay tự dùng bản đọc mới; thiếu/hỏng nguồn/lỗi chuyển đổi tự fallback kèm thông báo, có nút xem nội dung trích xuất/quay lại bản trình bày. Khi tìm kiếm/focus/chỉnh sửa hoặc revision>0 tiếp tục dùng structured viewer để bảo toàn match/ID và nội dung sửa. PDF, XLS/XLSX, public reader và tab Bản gốc giữ luồng hiện có trong bước này. Không cam kết khớp ngắt trang/shape/font không cài như Office.
- Bổ sung 15 unit case (`sourceWordHtml`, `wordReadingConverter`), 7 integration case (`sourceDocumentReading`) và 1 JWT thực trong `documentManagement`; fixture tổng hợp tại `helpers/sourceWordFixture.ts`, không dữ liệu người dùng. Kiểm tra hợp lệ, cấu trúc/hạn mức không hợp lệ, auth/ID/query/ACL/not-found, trạng thái/revision, retry/cache, thu hồi quyền/token, missing/corrupt source, an toàn HTML và cleanup converter. Unit converter dùng mock process, không coi là đã chạy thành công DOC thật qua LibreOffice.
- Hoàn tất `npm run lint`, `npm run typecheck`, `npm run test` (1158/1158, 89 suites), `npm run test:integration` (558/558, 22 suites), `npm run build`, `git diff --check`: PASS. Build cô lập tại `tmp/source-word-build-3092b2d1` để giữ `.next` người dùng. Lượt build đầu thiếu junction node_modules riêng của API trong snapshot; đã bổ sung đường dẫn dependency workspace, không cài package hoặc sửa runtime để vượt lỗi. Lượt tích hợp đầu bắt chuỗi fixture bị lỗi encoding khi chèn bằng shell; đã sửa Unicode và chạy lại đạt.
- Visual QA dùng renderer/CSS production trên 2 DOCX gốc đang truy xuất được: AI/USG (143 paragraph, 3 bảng, 18 ảnh), baocao/BCTN (423 paragraph, 3 bảng, 27 ảnh, 7 vùng ký). Đã xem ảnh desktop1440/mobile375, kiểm tra ngang812, màu chữ/giấy rõ trong trạng thái dark và không tràn ngang toàn trang. QA bắt bảng Word có grid cũ không khớp logical cells làm bó cột: bỏ tỉ lệ grid khi không khớp; bảng dữ liệu mobile cuộn trong khung520px, bảng bố cục vẫn theo chiều rộng trang. Ảnh/rendition thực ở `tmp/source-word-audit/` gitignored.
- Kiểm tra component thật qua React test harness độc lập: chuyển sang bản trích xuất/quay lại, đổi tài liệu không ló nội dung cũ, nguồn503 fallback. Không truy cập session Chrome/JWT của người dùng; không giả lập việc đăng nhập ứng dụng thật. Browser/helper3107/3108 đã đóng/dừng, cổng đã giải phóng; giữ frontend3001/backend4000 và dịch vụ người dùng. 6 original legacy chưa truy xuất được từ lượt rà trước vẫn là giới hạn; không thể dựng định dạng nguồn từ tệp không còn đọc được.
- Cập nhật SCOPE/F03/API_CONTRACT/DATA_MODEL/CODEBASE_MAP/HANDOFF/CURRENT_STATE. Local dev tải lại trang; production build/restart API/frontend, không upload/reindex lại khi còn original. Không Antigravity, commit, push hoặc restart dịch vụ người dùng.

## Dàn lại bản đọc theo dữ liệu tài liệu thực — 2026-11-26

- Rà soát nội dung đã lưu của cả 10 tài liệu READY bằng truy cập chỉ đọc; kiểm tra bản dựng desktop/mobile dùng đúng component, helper và CSS production. Có 4 bản gốc đọc được tại local, 6 bản gốc cũ chưa truy xuất được; không cam kết đối chiếu từng trang với bản gốc của cả 10 tài liệu. Không ghi database, reprocess hoặc reindex.
- Thêm `apps/web/src/components/documentReadingFlow.ts`: nối các dòng PDF đủ bằng chứng thành đoạn văn, giữ toàn bộ ID/alias/provenance và emphasis; căn đều thân đoạn/list, giữ khoảng cách khối có giới hạn. Dùng tọa độ để giữ vùng ký bên phải, khôi phục hàng hai cột, giữ caption cạnh ảnh và số trang nguồn ở giữa, không sinh thêm footer trùng. Thay đổi chung tab Nội dung Admin/User qua `documentReadingLayout.ts`, `StructuredDocumentSheetView.tsx` và hai trang chi tiết. `StructuredDocumentPresentation.tsx` chỉ bật bảng bố cục hai cột khi được yêu cầu; bảng dữ liệu và XLS/XLSX giữ renderer hiện có.
- `SourceFormatting.ts` nhận leading tab stop của Word; `DocumentService.readingDocument` bổ sung style từ DOCX gốc cho bản đọc chưa sửa thủ công, cache tối đa một tài liệu, fallback khi thiếu/hỏng bản gốc và kiểm tra lại tài khoản/token/quyền sau đọc tệp. GET text giữ nguyên schema; không đổi text, revision/hash hoặc canonical document đã lưu. Không thêm dependency.
- Thêm unit `documentReadingFlow.test.ts`, `documentReadingFormatting.test.ts`, integration `documentReadingFormatting.test.ts` và fixture tổng hợp `helpers/readingDocumentFixture.ts`; cập nhật unit layout. Kiểm tra nối/không nối dòng, vùng ký, caption/footer, tab Word, cache/retry, giữ dữ liệu nguồn, nội dung sửa thủ công, thiếu/hỏng nguồn, validation/auth/ACL/not-found và thu hồi quyền. Tăng timeout riêng fixture PDF thật trong `processingPrimitives.test.ts` lên 20 giây vì khởi tạo PDF.js lạnh vượt 5 giây khi chạy cả bộ; không đổi assertion hoặc timeout runtime.
- Visual QA trên dữ liệu cả 10 tài liệu ở desktop1440/mobile390 không tràn ngang. Đối chiếu ảnh gốc BCTTTN và XML Word truy xuất được; kiểm tra vùng ký BCTTTN, baocao, bảng hai cột ND367 và footer roman. Ảnh/audit chứa dữ liệu thực chỉ ở `tmp/document-layout-audit/`, không đưa vào test fixture hay source. Browser kiểm thử và helper SSR3107 đã dừng; giữ frontend3001/backend4000 của người dùng.
- Hoàn tất `npm run lint`, `npm run typecheck`, `npm run test` (1143/1143, 87 suites), `npm run test:integration` (550/550, 21 suites), `npm run build` và `git diff --check`: PASS. Build cô lập tại `tmp/document-flow-build-e55ad239` để giữ `.next` đang dùng; hash 9 file runtime của lượt sửa khớp snapshot. Toàn bộ tiến trình kiểm thử/build đã kết thúc.
- Cập nhật F03/SCOPE/API_CONTRACT/DATA_MODEL/CODEBASE_MAP/HANDOFF. Không Antigravity, commit, push hoặc restart dịch vụ người dùng. Local dev tải lại trang; production cần build/restart cả API và frontend, không cần upload/reindex lại tài liệu.

## Chuẩn hóa căn lề bản đọc tài liệu — 2026-11-26

- Sửa `apps/web/src/components/documentReadingLayout.ts`: đoạn văn mặc định justify/dòng cuối start/thụt đầu dòng1.5em; không dùng alignment center của paragraph làm căn giữa thân văn bản. Heading giữ alignment nguồn, list trái; paragraph right giữ phải với text-align-last:auto và không thụt mặc định. PDF paragraph có line_id bám lề trái, bỏ indent/spacing hình học của từng dòng, giữ font/emphasis hợp lệ. Không đổi text, thứ tự, ID/provenance, bảng hoặc source formatting đã lưu.
- Sửa `apps/web/src/app/styles.css`: trang giấy rộng tối đa210mm, measure72ch, lề bất đối xứng responsive/giãn dòng rõ ràng, heading/list không kế thừa căn dòng cuối của prose. Sửa lời giới thiệu bản đọc ở `StructuredDocumentSheetView.tsx`. Áp dụng chung Nội dung Admin/User PDF/DOC/DOCX; XLS/XLSX, public reader và Bản gốc/LibreOffice giữ cách render hiện có. Không cần reprocess/reindex/upload lại.
- Bổ sung2 ca unit trong `apps/api/tests/unit/documentReadingLayout.test.ts`: căn paragraph/heading/list/right và PDF physical-line geometry. `npm run lint`, `npm run typecheck`, `npm run test` (1123/1123, 85 suites), `npm run test:integration` (547/547, 20 suites), `npm run build`, `git diff --check`: PASS. Production build trong snapshot `tmp/document-align-build-38c70dd3` giữ `.next` local; hash3 file frontend sửa khớp snapshot. Tiến trình test/build/helpers đã kết thúc.
- Visual QA bằng SSR fixture tổng hợp dùng đúng component/style/helper của ứng dụng, không dữ liệu/API người dùng: desktop1440px paper793.7px, paragraph justify, heading center, list trái, hai dòng PDF cùng lề trái; mobile390px không tràn ngang, sheet XLSX không có paper wrapper. Đã xem ảnh desktop/mobile. QA bắt text-align-last:start kéo chữ ký phải về trái, sửa và kiểm tra lại auto/indent0 đạt. Ảnh `tmp/document-align-desktop.png`, `tmp/document-align-mobile.png`; fixture `tmp/document-align-visual.cjs` chỉ phục vụ kiểm thử, không thêm entry point production. Browser đóng, fixture3107 dừng và cổng đã xác nhận giải phóng.
- Docs cập nhật F03/HANDOFF/CURRENT_STATE. Không dependency, model/env, backend/API/DB field mới; giữ thay đổi có sẵn, không Antigravity/commit/push/deploy/restart dịch vụ người dùng. Cần build/restart frontend production để áp dụng; không khởi động server/watch/browser nền sau bàn giao.

## Sửa câu đếm danh mục/phòng ban “trong đây” bị trả tài liệu — 2026-11-26

- Nguyên nhân: grammar database chưa nhận vị trí “trong đây/ở đây/trong này”, câu rơi sang planner; compile chưa chặn model đổi system_catalog sang list_documents. Sửa `domain/rag/databaseQuestions.ts` dùng nhóm vị trí hệ thống cho grammar đầy đủ, gồm vị trí sau thực thể/cuối câu. Canonical danh mục/phòng ban chỉ giữ entity/count-list/status đã kiểm chứng để không coi “trên website này” sau “loại tài liệu” là tên nguồn. Không sửa tên/bộ lọc hoặc biến tham chiếu tài liệu thành hệ thống.
- Sửa `metadataQuestions.ts` nhận alias danh mục như category khi không phải nguồn tài liệu/bộ lọc “trong/thuộc/ở danh mục”; sửa `SemanticConversationPlanner.ts` chặn action sai entity/count-list/status cho yêu cầu system_catalog đã nhận diện, cập nhật hướng dẫn planner. Yêu cầu rõ ràng chạy DB trực tiếp ngay sau danh sách tài liệu; câu chưa khớp nhưng model cố đổi sang tài liệu phải làm rõ, không trả danh sách sai.
- Test thêm28 ca unit trong `unit/databaseQuestions.test.ts` và `unit/semanticConversationPlanner.test.ts`: vị trí khẩu ngữ, giữ source/filter, alias danh mục, sai entity/kind/status và kế hoạch đúng. Thêm13 integration trong `integration/databaseAnswers.test.ts`: đúng nguyên câu người dùng, đổi từ danh sách tài liệu cùng session, retry, USER/ADMIN/INACTIVE, danh sách/tổng số, 0 kết quả, auth/validation/DB error và model cố trả list_documents cho câu danh mục/phòng ban. 71 ca integration database hiện có; mẫu rõ ràng kiểm chứng khi Ollama lỗi/planner bật.
- Hoàn tất `npm run lint`, `npm run typecheck`, `npm run test` (1121/1121, 85 suites), `npm run test:integration` (547/547, 20 suites), `npm run build`, `git diff --check`: PASS. Build tại snapshot `tmp/catalog-location-build-b15e36f0`, giữ `.next` local; hash3 file runtime sửa khớp snapshot. Lượt tích hợp đầu phát hiện alias danh mục nhận nhầm “các bản trong danh mục Quy trình”; đã loại bộ lọc khỏi system alias, thêm regression unit, chạy lại toàn bộ đạt, giữ chọn tài liệu thứ hai trong danh sách. Không truy cập dữ liệu thực hoặc benchmark Ollama.
- Runtime sửa3 file đã nêu; tests3 file; docs F07/HANDOFF/API_CONTRACT/CURRENT_STATE. Không dependency, env, module/entry point, endpoint, response field hoặc DB field mới. Giữ thay đổi có sẵn; không Antigravity/commit/push/deploy/restart dịch vụ người dùng. Không mở server/watch/browser; tiến trình test/build/helpers đã kết thúc. Cần build/restart API production để áp dụng.

## Sửa danh sách tài khoản bị trả thành tài liệu — 2026-11-26

- Nguyên nhân: nhánh database mới hỗ trợ count tài khoản; câu list tài khoản rơi vào planner, schema chưa có list_accounts và compile chưa chặn việc đổi đối tượng sang list_documents. Sửa `domain/rag/queryUnderstanding.ts` phân biệt account.kind=count/list; khung câu database hiện có nhận đúng câu “cho tôi xem danh sách các tài khoản” và các biến thể. `RagService.ts` đọc users.list cho danh sách Admin-only, không model/embedding/chunk retrieval, không kế thừa danh sách tài liệu cũ. `SemanticConversationPlanner.ts` thêm action strict nội bộ list_accounts và guard giữ đối tượng/count-list/điều kiện đã nhận diện.
- Trả CATALOG, bảng username/display_name/role/status, citations/documents rỗng, không total_documents. Tối đa30 hàng theo display_name, có tổng số và thông báo xem tiếp ở Quản lý tài khoản. Hỗ trợ role ADMIN/USER, status ACTIVE/LOCKED. Kiểm tra actor/token version/vai trò trước và sau đọc; USER403. Escape tên trong Markdown; không xuất email/ID/hash/password/token, không gửi danh sách vào LLM và chỉ lưu thông báo quản trị chung trong lịch sử.
- Tests sửa/bổ sung: unit/databaseQuestions.test.ts (7 câu list tài khoản), unit/semanticConversationPlanner.test.ts (3 guard sai đối tượng/điều kiện và1 action list_accounts), unit/ragService.test.ts (giới hạn/escape/redaction, thu hồi quyền trong truy vấn, DB failure), integration/databaseAnswers.test.ts (9 ca list trực tiếp khi Ollama lỗi/planner bật, lọc role/status/0 kết quả, đổi từ danh sách tài liệu, retry, auth/validation/403). Không thay đổi account thật hay đọc DB người dùng.
- Hoàn tất `npm run lint`, `npm run typecheck`, `npm run test` (1093/1093, 85 suites), `npm run test:integration` (534/534, 20 suites), `npm run build` và `git diff --check`: PASS. Build ở snapshot `tmp/account-list-build-64d6d407` để giữ `.next` local. Integration database-only hiện58 ca. Unit xác nhận role mất sau users.list không trả dữ liệu; lỗi DB không rò thông điệp gốc.
- Docs cập nhật SCOPE_DEMO_1/F07/SECURITY_RULES/HANDOFF/API_CONTRACT/CURRENT_STATE. Không module/entry point, dependency, env, endpoint, response field hay DB field mới. Giữ thay đổi có sẵn; không Antigravity/commit/push/deploy/restart dịch vụ người dùng. Không mở server/watch/browser; tiến trình test/build/helpers đã kết thúc. Kiểm tra bàn giao không còn listener3001/4000/3107, Ollama11434 vẫn chạy; không dừng dịch vụ người dùng. Production cần build/restart API để nhận sửa lỗi.

## Mở rộng cách hỏi tự nhiên cho tra cứu database — 2026-11-26

- Sửa `apps/api/src/domain/rag/databaseQuestions.ts`: thêm chuẩn hóa khung yêu cầu dùng chung (`databaseWording`), hỗ trợ “cho tôi/mình xem/biết/xin”, “xem/liệt kê giúp tôi”, “đưa/lấy danh sách”, “có những … nào?”, “phòng ban gồm những gì?”, đếm ở cuối câu, trạng thái, trợ từ, không dấu và khoảng trắng thừa. Câu “cho tôi xem các  phòng ban” trả danh sách phòng ban bằng executor database trước planner. Mở rộng đồng thời cho danh mục, tài liệu/lọc định dạng/danh mục, metadata, chia sẻ và số tài khoản theo các executor đã hỗ trợ; không thêm quyền/kiểu truy vấn dữ liệu mới.
- Sửa `queryUnderstanding.ts` cho marker chủ đề catalog có/không dấu, ranh giới từ tránh bắt “ve” bên trong tên tiếng Anh. Giữ tên/điều kiện lọc, câu hỏi nguyên văn trong history; không ép câu trộn nội dung/điều kiện chưa hỗ trợ sang database. Câu đếm hậu tố không được đổi thực thể đang hỏi thành thực thể khác. Giữ quyền Admin cho thống kê tài khoản, quyền catalog inactive, READY/ACL và phạm vi nguồn đang mở.
- Thêm 52 ca unit trong `apps/api/tests/unit/databaseQuestions.test.ts`, thêm 22 ca integration trong `apps/api/tests/integration/databaseAnswers.test.ts`. 49 ca database integration hiện có chạy khi planner bật/Ollama cố ý lỗi, kiểm chứng các cách hỏi tự nhiên trả số liệu/danh sách và không gọi LLM, embedding hay chunk retrieval; bổ sung metadata/hội thoại/sharing, Admin-only, inactive catalog và không tìm thấy tên lọc. Các ca API sai dữ liệu, chưa đăng nhập, ngoài quyền, nguồn không tồn tại, retry và DB lỗi từ lượt trước tiếp tục đạt.
- Hoàn tất `npm run lint`, `npm run typecheck`, `npm run test` (1079/1079, 85 suites), `npm run test:integration` (525/525, 20 suites), `npm run build`, `git diff --check`: PASS. Build trên snapshot riêng `tmp/database-wording-build-78480fa8`, giữ `.next` local. Kiểm thử đầu bắt mất chủ đề “có tên” khi chuẩn hóa bỏ dấu và thiếu mẫu “bạn có thể … không?”; đã sửa, thêm kiểm thử và chạy lại toàn bộ đạt. Không benchmark/read/write DB thật.
- Cập nhật docs F07/HANDOFF/API_CONTRACT/CURRENT_STATE; không module/entry point, dependency, env, endpoint, response field hay DB field mới. Không Antigravity/commit/push/deploy; không khởi động server/watch/browser hoặc dừng dịch vụ người dùng. Tiến trình test/build đã kết thúc. Bản production cần build/restart API để áp dụng; các dịch vụ hiện hữu trên3001/4000 và Ollama11434 được giữ nguyên.

## Câu tra cứu dữ liệu bỏ cả planner và tổng hợp — 2026-11-26

- Thêm `domain/rag/databaseQuestions.ts` và đường `database_lookup` trước semantic planner trong RagService. Những mẫu dữ liệu rõ ràng đếm/liệt kê tài liệu, danh mục, định dạng, metadata, danh mục/phòng ban hệ thống, thống kê tài khoản và chia sẻ dùng executor database/mẫu cố định, không gọi LLM/embedding/chunk search. Tham chiếu tài liệu trong hội thoại dùng resolver xác định với `allowModelRewrite=false`; thiếu nguồn hỏi lại. Giữ READY/ACL, owner/session/TTL, Admin-only account statistics, quyền liên kết chia sẻ, thông báo phạm vi tab và kiểm tra actor/quyền trước trả dữ liệu. Không gắn citations nội dung cho số liệu quản lý.
- Runtime lượt này: `apps/api/src/domain/rag/{databaseQuestions,RagService,RagTrace,SemanticConversationPlanner,conversationContext,metadataQuestions,documentQuestionScope}.ts`. Metadata parser hỗ trợ lọc danh mục; guard nhận đúng vị ngữ “do ai đăng” sau mã nguồn. Câu sửa tên nguồn/tác vụ chưa đủ nghĩa và yêu cầu nội dung/phức tạp vẫn giữ planner. Không âm thầm dùng model đoán khi DB lỗi.
- Test thêm `unit/databaseQuestions.test.ts`, `integration/databaseAnswers.test.ts`; bổ sung `unit/documentQuestionScope.test.ts` và cập nhật `integration/semanticConversation.test.ts` theo hành vi tài khoản rõ ràng bị từ chối trước inference cho USER. 27 ca tích hợp mới bật planner và cố ý làm Ollama lỗi xác nhận vẫn đọc dữ liệu, lọc quyền/READY, không inference/embedding/retrieval; gồm dữ liệu sai, chưa đăng nhập, ngoài quyền/không có nguồn, lỗi DB, chia sẻ hết hạn, gửi lại và hội thoại.
- Hoàn tất `npm run lint`, `npm run typecheck`, `npm run test` (1027/1027, 85 suites), `npm run test:integration` (503/503, 20 suites), `npm run build` và `git diff --check`: PASS. Build chạy trên snapshot `tmp/database-answers-build-ce73a5dc` để giữ `.next` local. Bộ tích hợp đầu phát hiện câu sửa tên bị nhận nhầm metadata và mất ngữ nghĩa danh sách rỗng; đã thu hẹp classifier, giữ trả catalog rỗng và chạy lại toàn bộ đạt. Không benchmark tài liệu thật hoặc đọc/ghi DB người dùng.
- Docs cập nhật SCOPE_DEMO_1/F07/HANDOFF/CODEBASE_MAP/API_CONTRACT/CURRENT_STATE. Không dependency, cấu hình, endpoint hay DB field mới; giữ thay đổi có sẵn, không Antigravity/commit/push/deploy. Không khởi động server/watch/browser; tiến trình kiểm thử/build kết thúc. Giữ các dịch vụ người dùng trên3001/4000 và Ollama11434. Cần build/restart API triển khai để áp dụng; chưa restart dịch vụ người dùng.

## Thông báo giới hạn nguồn và bỏ badge nguồn — 2026-11-26

- Thêm domain/rag/documentQuestionScope.ts: đối chiếu tham chiếu rõ ràng với metadata nguồn READY/ACL đang chọn, không lookup catalog khác. SemanticConversationPlanner chặn trước inference nếu rõ tên tài liệu khác và kiểm tra lại labels plan trước retrieval; RagService bật guard rõ ràng ở legacy. Trả NO_CONTEXT/citations rỗng với hướng dẫn mở tài liệu khác hoặc Hỏi đáp chung, không tạo pending task ngoài scope. Giữ hỏi trong nguồn hiện tại, câu tiếp nối, scope nhiều nguồn/global và phân quyền.
- QuestionAnswerView ẩn riêng badge COMPLETED/NO_CONTEXT trong live/history, không sửa câu trả lời hay link nguồn. Browser API mock/synthetic xác nhận historical/live không hai nhãn, source link còn /documents/{id}, 1440/390px không tràn ngang; đã xem ảnh mobile, đóng browser và dừng frontend tạm3107, xác nhận cổng giải phóng. Không đọc/ghi DB/tài liệu người dùng.
- Runtime lượt này: apps/api/src/domain/rag/{documentQuestionScope,SemanticConversationPlanner,RagService}.ts và apps/web/src/components/QuestionAnswerView.tsx. Test thêm unit/documentQuestionScope.test.ts, sửa unit/semanticConversationPlanner.test.ts và integration/rag.test.ts; docs SCOPE/F07/HANDOFF/CODEBASE_MAP/API_CONTRACT/CURRENT_STATE. Hoàn tất lint/typecheck/unit990 (84suite)/integration476 (19suite)/production build/diff-check PASS. Build trên snapshot riêng giữ `.next` local. Typecheck/build đầu phát hiện RegExpMatchArray|never[] ở helper, sửa annotation string[] rồi chạy lại đạt. Các lượt integration bắt hai false positive “tài liệu thì ai...” và vị ngữ “tài liệu chia sẻ...”; sửa guard, thêm regression test và chạy lại toàn bộ đạt.
- Các tiến trình test/build/helper PDF đã kết thúc, browser kiểm thử đã đóng, frontend tạm3107 đã dừng và kiểm tra test_port_3107_free=True. Giữ thay đổi có sẵn. Không dependency mới, không migration/DB fields/API enum mới, không Antigravity/commit/push/deploy; không khởi động lại dịch vụ người dùng. Cần build/restart API/frontend khi đưa vào ứng dụng đang chạy.

## Tóm tắt một nguồn rõ ràng bỏ lượt model diễn giải — 2026-11-26

- Thêm isSimpleSelectedDocumentSummary (grammar neo toàn câu, không đoán tên) trong documentSummaryScope.ts; SemanticConversationPlanner dùng summarize_documents/current trực tiếp chỉ sau xác thực đúng một nguồn READY/ACL và history guard. Compile/executor/trích dẫn/chống gửi trùng giữ nguyên, tóm tắt lại vẫn sinh mới. Câu khác hoặc scope không đủ rõ giữ planner hiện có. Không giảm model/context/budget/nguồn.
- RagService/RagTrace đánh dấu interpretation_route=selected_document_summary để nhận biết lượt không gọi planner, không thêm metric token planner giả. Unit kiểm tra grammar dương/âm, không gọi LLM planner, scope trống/nhiều nguồn/ngoài quyền/thu hồi quyền, câu lặp/tóm tắt lại; integration Admin/User xác nhận một lần model và citation đúng khi summary nền PENDING.
- Runtime sửa trong apps/api/src/domain/rag/{documentSummaryScope,SemanticConversationPlanner,RagService,RagTrace}.ts. Tests unit/{documentSummaryScope,semanticConversationPlanner,ragTrace}.test.ts và integration/rag.test.ts; docs SCOPE_DEMO_1/F07/HANDOFF/CURRENT_STATE. Hoàn tất lint/typecheck/unit957 (83suite)/integration470 (19suite)/production build/diff-check PASS; build trong snapshot riêng giữ `.next` local. Lần unit đầu có một ca PDF quá timeout5s khi chạy cùng build, không đổi test; chạy lại toàn bộ unit riêng sau khi build/integration kết thúc đạt957/957. Integration có log interpretation_route đúng cho Admin/User.
- Không benchmark latency trên câu hỏi/tài liệu thật, không khởi chạy model hoặc đọc DB người dùng. Các tiến trình test/build và helper PDF đã kết thúc; không mở server/watch/browser/cổng mới, không dừng dịch vụ người dùng. Giữ toàn bộ thay đổi có sẵn, không dependency/module/API/DB fields mới, không Antigravity/commit/push/deploy.

## Hỏi đáp nhận tài liệu đang mở ngay câu đầu — 2026-11-26

- Xác định lỗi: frontend đã gửi filters.document_ids nhưng planner chỉ nhận scoped boolean và state từ lịch sử; câu đầu thiếu metadata binding. Sửa SemanticConversationPlanner để xác thực metadata READY/ACL bằng actor mới, bind selected_documents/state.sources/document_ids, ưu tiên filters hiện tại và kiểm tra lại nguồn sau model. Không nguồn khả dụng thì NO_CONTEXT an toàn trước gọi model; giữ nguồn ngoài quyền khỏi prompt. Không regex shortcut hoặc đổi model/budget/context.
- Admin/User detail thêm key doc.id cho QuestionAnswerView để reset session/turn/retry khi đổi nguồn; Admin QA chỉ bật khi READY. Không chờ summary PENDING, không xóa hội thoại đã lưu hoặc sửa schema/API.
- File lượt này: apps/api/src/domain/rag/SemanticConversationPlanner.ts, apps/web/src/app/{admin/documents,documents}/[documentId]/page.tsx; thêm ca trong apps/api/tests/unit/semanticConversationPlanner.test.ts và tests/integration/rag.test.ts. Cập nhật F07/HANDOFF/CURRENT_STATE/OpenAPI notes, giữ thay đổi có sẵn. Hoàn tất lint/typecheck/unit922 (83suite)/integration470 (19suite)/production build/diff-check PASS; build ở snapshot riêng giữ `.next` local. Focused test ban đầu sai matcher với filters undefined của kết quả clarification, đã sửa assertion và chạy lại đạt.
- Smoke Ollama thật dùng metadata synthetic, không đọc DB/file người dùng: câu đầu “Nội dung chính là gì?” → query_documents, “Tóm tắt tài liệu này” → summarize_documents, đều bind đúng duy nhất tài liệu đang chọn và không hỏi tên lại. Đây chỉ là kiểm tra diễn giải, không benchmark trả lời RAG đầy đủ. Model do smoke nạp riêng đã unload; tiến trình test/build/smoke kết thúc, không mở server/watch/browser/cổng mới, giữ dịch vụ Ollama của người dùng. Chưa restart app/deploy; không Antigravity/commit/push.

## Ngân sách token và chẩn đoán RAG chậm — 2026-11-26

- Thêm cap riêng planner/answer qua `LlmRequest`/`LlmToolRequest` vào Ollama `num_predict`; nối qua SemanticConversationPlanner, legacy rewrite, direct/general và Agent. Mặc định planner384/answer768, local answer512. Prompt rút gọn nhưng không bỏ nguồn; giữ model/context/ACL/citation. Response `done_reason=length` bị từ chối không retry, không lưu COMPLETED hoặc chạy tool từ JSON dở dang; direct/Agent lỗi an toàn503, lưuFAILED/LLM_OUTPUT_LIMIT và không mở circuit.
- RagTrace tách `planner_ollama_*` khỏi `ollama_*`, thêm counter input/output, hit cap và throughput có trọng số; không log prompt/content. Smoke Ollama synthetic xác nhận reject cap16, nhận JSON hoàn chỉnh6tokens/cap128; không benchmark latency RAG thật.
- Runtime sửa: `.env.example`, config/env.ts, app.ts, infrastructure/ollama/LlmProvider.ts, domain/rag/{RagTrace,RagService,SemanticConversationPlanner,ReadOnlyDocumentAgent,conversationContext}.ts (dưới apps/api/src); `.env` local gitignored. Test cập nhật unit/{env,ollamaLlmProvider,ragTrace,ragService,semanticConversationPlanner}.test.ts và integration/rag.test.ts. Cập nhật F07/HANDOFF/CURRENT_STATE và ghi chú OpenAPI. Không thêm module/dependency/DB fields, giữ thay đổi có sẵn; không Antigravity, commit/push hoặc deploy.
- Hoàn tất: lint, typecheck, unit915/915 (83suite), integration463/463 (19suite), production build và diff-check PASS. Build trong snapshot riêng giữ `.next` người dùng. Tiến trình test/build/smoke đã kết thúc, model do smoke nạp đã unload; không mở server/watch/browser/cổng mới và giữ dịch vụ Ollama hiện có. Smoke ban đầu thiếu ts-node trong môi trường; dùng TypeScript đã cài để nạp riêng adapter, không cài thêm gói. Cần khởi động lại API để nhận thay đổi; chưa triển khai VPS hoặc chạy lại câu hỏi có tài liệu thật.

## Xử lý file nhanh sẵn sàng và Ollama CPU/GPU — 2026-11-26

- ProcessingService commit READY sau embedding, summary PENDING/DISABLED; enqueue tức thì vào summary queue riêng, có sweep Mongo phục hồi nếu enqueue thất bại hoặc restart. Backfill không còn reindex/chuyển tài liệu khỏi READY. Summary worker kiểm tra source canonical revision, lease/heartbeat, attempt, chưa xóa và READY; retry crash tối đa PROCESSING_MAX_RECOVERIES + 1 lượt. Trường lease/attempt nội bộ không ra DTO. Frontend đã có polling summary PENDING nên không cần sửa UI.
- PDF mở/đọc trang đầu chồng với helper bảng, chờ kết quả trước áp bbox; giữ OCR/layout/thứ tự nguồn. Thêm log timing từng công đoạn và helper bảng, summary riêng; chưa đo tăng tốc pipeline trên file người dùng.
- Chat/Summary/tool calls có cấu hình threads/GPU layers/keepalive; `.env` local threads6/GPU auto/keepalive900, không đổi model/context/provider. Benchmark câu synthetic 41 output token: auto 11.403s gồm load6.255/prompt1.065/generate4.073; manual16 9.434s gồm load4.463/prompt1.042/generate3.922. Model auto dùng khoảng1.88GB VRAM trên tổng loaded3.89GB, xác nhận hybridCPU/GPU; không dùng một mẫu để khẳng định manual16 nhanh hơn hoặc mọi câu RAG dưới40s. Model benchmark đã unload, không restart/stop dịch vụ người dùng.
- Hoàn tất: lint, typecheck, unit893/893 (83suite), integration462/462 (19suite), production build và diff-check PASS. Typecheck lần đầu phát hiện kiểu boolean literal trong mock test, đã sửa và chạy lại đạt. Build dùng snapshot riêng để giữ `.next` local. Tất cả tiến trình test/build/benchmark đã kết thúc; không mở server/cổng hoặc browser kiểm thử mới, giữ dịch vụ người dùng trên 3001/4000/11434. Không dependency mới, không commit/push/Antigravity.
- File runtime của lượt này: `domain/processing/{ProcessingService,DocumentSummaryService,TextExtractor,types}.ts`, `domain/documents/types.ts`, `infrastructure/mongodb/processingRepository.ts`, `infrastructure/queue/ProcessingWorker.ts`, `infrastructure/ollama/{LlmProvider,createOllamaProviders}.ts`, `config/env.ts`, `app.ts`, `server.ts` (đều dưới apps/api/src), `.env.example` và `.env` local gitignored. Test thêm `unit/documentSummaryService.test.ts`; cập nhật `unit/{processingSummaryIntegration,processingService,processingRepository,ollamaLlmProvider,env,pdfOcrFallback}.test.ts` và `integration/documentManagement.test.ts`. Tài liệu cập nhật CURRENT_STATE/HANDOFF/CODEBASE_MAP/DATA_MODEL/API_CONTRACT/DECISIONS/F04; giữ các thay đổi không liên quan có sẵn.

## Ô tìm kiếm tài khoản ở chế độ tối — 2026-11-26

- Sửa riêng `.workspace .user-search input` trong `apps/web/src/app/workspace-theme.css`: màu chữ, nền, viền, con trỏ và placeholder dùng token giao diện, tránh chữ sáng trên nền trắng ở chế độ tối. Không đổi API, tìm kiếm, xác thực hoặc phân quyền.
- Kiểm tra Playwright trên `/admin/users` với API mock và dữ liệu synthetic: nhập tiếng Việt đúng, màu chữ/nền dark có độ tương phản 16.83:1, light hiển thị đúng; desktop 1440px/mobile 390px không tràn ngang. Đã xem ảnh giao diện và đóng browser kiểm thử; không mở server/cổng mới hoặc dừng dịch vụ sẵn có của người dùng.
- Lint, typecheck, unit 864/864 (82 suite), integration 462/462 (19 suite) và production build PASS. Dùng bộ test sẵn có và kiểm tra browser cho thay đổi CSS này, không thêm test mô phỏng CSS. Build dùng snapshot riêng trong `tmp/account-search-build-*` để giữ nguyên `.next` của dev server người dùng. Các tiến trình kiểm thử/build đã kết thúc; không thêm dependency/module, không đổi cách vận hành; giữ thay đổi chưa commit trước đó, chưa commit/push.

## Phân trang kho tài liệu ở cuối trang — 2026-11-25

- Chỉ sửa `apps/web/src/app/workspace-theme.css`: content kho tài liệu Admin/User dùng flex để đẩy nhãn Trang và Trước/Sau xuống cuối, cùng bottom inset 20px với Đăng xuất. Danh sách dài vẫn để phân trang sau nội dung, không position fixed hoặc đè kết quả; mobile cho phép xuống dòng và giữ nút cao tối thiểu 44px.
- Kiểm tra browser trên trang thật với API mock/dữ liệu synthetic, không đọc/ghi dữ liệu backend: Admin/User desktop 1440px căn đáy cùng 980px ở viewport cao 1000px, 1024px lệch dưới 1px; mobile 390/320px không tràn ngang. Danh sách 20/3/0 tài liệu đều có phân trang sau nội dung, Trước/Sau đổi 1→2→1 đúng. Đã đóng browser kiểm thử của lượt này.
- Giữ các thay đổi chưa commit từ người dùng/các lượt trước. Lint, typecheck, unit 864/864 (82 suite), integration 462/462 (19 suite) và production build PASS. Build chạy trên snapshot trong `tmp/pagination-build-*` để không ghi vào `.next` của dev server đang mở; lần đầu thiếu liên kết dependency workspace trong snapshot, đã bổ sung và chạy lại thành công. Không mở server/watcher/cổng mới; đã đóng browser kiểm thử và giữ nguyên dịch vụ của người dùng. Chưa commit/push hoặc triển khai VPS.

## Trang ch? responsive v? r?t g?n header ? 2026-11-25

- Ch?nh ri?ng `apps/web/src/app/home.css` v? `apps/web/src/app/page.tsx`: header ch? c?n logo, ??i giao di?n v? ??ng nh?p theo y?u c?u m?i; b? n?m m?c ?i?u h??ng ngang. Gi? hai CTA trong hero v? ba th? gi? tr?.
- Khung n?i dung ??ng b? t?i ?a 1920px, l?/ch?/kho?ng c?ch d?ng clamp; grid chia chi?u cao trang, hero c?n gi?a theo kh?ng gian c?n l?i. C? ch? ?? g?n cho desktop th?p <=900px; tablet/?i?n tho?i cho n?i dung xu?ng d?ng, CTA wrap, th? x?p d?c v? cu?n d?c t? nhi?n. Kh?ng thay API/schema/dependency ho?c c?ch v?n h?nh; gi? c?c thay ??i ch?a commit s?n c?.
- Playwright ki?m tra 12 khung: 320?740, 390?844, 700?900, 768?1024, 1024?768, 1280?720, 1366?768, 1536?864, 1920?1080, 2560?1440, 3440?1440, 3840?2160: kh?ng tr?n ngang ho?c n?i dung ch? b? c?t; header kh?ng c?n nav. Sau tinh ch?nh cu?i, ba khung laptop 1280?720, 1366?768, 1536?864 v?a chi?u cao viewport. Ki?m tra h?nh ?nh s?ng/t?i ? ?i?n tho?i/QHD v? laptop; ?nh trong `tmp/home-responsive-*.png`. ??y l? ki?m tra viewport m? ph?ng, kh?ng ?o tr?n m?i m?n h?nh v?t l?/DPI.
- Kh?ng th?m unit test m? ph?ng CSS; d?ng ki?m tra layout trong browser v? b? test s?n c?: lint PASS, typecheck PASS, unit 864/864 (82 suite) PASS, integration 462/462 (19 suite) PASS. Unit ban ??u b? sandbox ch?n spawn EPERM, ch?y l?i ngo?i sandbox PASS. Production build PASS ngo?i sandbox sau c?ng l?i spawn EPERM.
- Kh?ng m? server/watcher/c?ng m?i, kh?ng d?ng d?ch v? s?n c? c?a ng??i d?ng; ch?a commit/push. L?nh ??ng browser ki?m th? b? c? ch? duy?t t? ??ng t? ch?i (`approval policy is never`), ch?a x?c nh?n ??ng ???c browser. Kh?ng ??i c?ch c?i ??t/v?n h?nh ho?c th?m module n?n HANDOFF/CODEBASE_MAP gi? nguy?n.

## Trang chủ AI Knowledge Hub theo ảnh mẫu — 2026-11-25

- Thay trang giới thiệu `/` bằng header ngang, logo sách/lớp tri thức, hero ảnh bàn làm việc/laptop, thông điệp và hai CTA, ba thẻ giá trị theo ảnh mẫu. Có responsive mobile, focus/skip link, reduced motion và chế độ sáng/tối. Không thêm dependency, API hoặc dữ liệu tài khoản giả. Ảnh nền WebP 106 KB tạo bằng built-in Imagegen; prompt/nguồn tại `apps/web/public/images/README.md`.
- File giao diện: `apps/web/src/app/page.tsx`, `home.css`, `public/images/knowledge-hub-hero.webp`. Mục Bộ sưu tập mở tài liệu đã đánh dấu hiện có: thêm allowlist `readPersonalDocumentView` trong `documentListFilters.ts` và áp dụng query `view` trong `documents/page.tsx` (thay đổi nhỏ ngoài trang chủ để CTA có đích thật). Các kiểm tra JWT/ACL của workspace/backend giữ nguyên. Header công khai dùng Đăng nhập và mục Hiệu quả giới thiệu thay avatar/thông báo giả hoặc đưa thống kê Admin ra công khai.
- Thêm `apps/api/tests/unit/homeDocumentNavigation.test.ts`: 8 ca giá trị hợp lệ/thiếu/sai/injection; các trường hợp chưa xác thực, thiếu quyền, tài nguyên không tồn tại và xung đột tiếp tục được kiểm tra qua integration hiện có. Không thêm endpoint ghi dữ liệu.
- Kiểm tra cuối: `npm run lint`, `npm run typecheck`, `npm run test` (82 suite, 864 ca), `npm run test:integration` (19 suite, 462 ca), `npm run build` đều PASS. Lần unit đầu có 2 ca PDF/OCR timeout 5s khi chạy cùng tác vụ khác; chạy riêng với timeout 30s qua, sau đó chạy lại toàn bộ bằng lệnh mặc định qua, không sửa test OCR hoặc tăng timeout mặc định.
- Playwright kiểm tra desktop 1672×941, mobile 390×844, ảnh tải thành công, không tràn ngang, chuyển sáng/tối; ảnh chụp ở `tmp/home-desktop.png`, `tmp/home-mobile.png`, `tmp/home-mobile-dark.png`. Console chỉ có 404 favicon có sẵn; chưa kiểm chứng một phiên đăng nhập thật. Đã đóng trình duyệt kiểm thử; không khởi động server/watcher/cổng mới. Giữ web/API sẵn có ở 3001/4000 của người dùng. Chưa commit/push; giữ các thay đổi chưa commit khác.

## Tóm tắt theo số tài liệu và bỏ nhãn C1/C2 — 2026-11-25

- Backend chọn prose cho một nguồn, table cho từ hai nguồn sau khi resolve/kiểm tra quyền; áp dụng cả semantic planner và luồng cũ. Không kế thừa nhầm định dạng từ task trước. Giữ links/citation metadata và tên nguồn thật; loại nhãn nội bộ trong answer trước validation/lưu history/trả về, không sửa mã/thuật ngữ C1 thực sự có trong nguồn.
- Thêm kiểm thử prose/bảng, xóa marker/resolve placeholder, giữ thuật ngữ thật và yêu cầu sửa đầu ra sai định dạng. Hai nhãn dataset một nguồn trước đây đòi bảng đã đổi theo yêu cầu mới; các test double tóm tắt nhiều nguồn trả bảng để phù hợp contract mới.
- Kiểm tra cuối: lint, typecheck, 856 unit tests, 462 integration tests và production build đều qua. Thử Ollama thật qua RagService trên dữ liệu synthetic: 2/2 ca đạt (1 nguồn prose khoảng 20,7s; 2 nguồn table khoảng 17,4s), có đủ citation, không có C1/C2 trong answer. Báo cáo `tmp/summary-style-live.json`; chưa kiểm chứng mọi tài liệu thật.
- Không đổi API schema, dữ liệu, model/provider hoặc frontend; chưa commit/push. History cũ không bị viết lại. Không mở server/watcher/browser trong lượt này; các script model và tiến trình test/build đã kết thúc, giữ dịch vụ có sẵn của người dùng.

## Khôi phục Hỏi đáp local — runtime Ollama — 2026-11-25

- Khi người dùng báo không hỏi được: web/API còn chạy ở 3001/4000 nhưng Ollama không nghe cổng 11434. Mở lại ứng dụng Ollama phát hiện `/api/chat` lỗi 500 vì thiếu `lib/ollama/llama-server.exe` cùng các DLL CPU. `upgrade.log` ghi lượt gỡ các file runtime lúc khoảng 07:38. Model qwen3.5:4b/9b và nomic-embed-text-v2-moe vẫn còn, không xóa/tải lại model.
- Khôi phục thư mục lib từ archive Windows AMD64 chính thức đúng phiên bản Ollama 0.40.18, SHA-256 `ca97292ac1e9acc77fcf473bb2741fa6acd12e3798f261b419680068b7cc4c16` khớp release metadata. Khởi động lại ứng dụng Ollama có sẵn; không đổi source/.env, provider Tesseract, GPU settings, model hoặc cơ sở dữ liệu. Không liên quan lỗi OCR provider.
- Kiểm tra trực tiếp adapter của dự án với cấu hình hiện tại: LlmProvider trả JSON hợp lệ; EmbeddingProvider có 768 chiều hữu hạn. Lượt cold chat đầu mất 32s, cold embedding 40,5s; sau nạp, embedding thử khoảng 80ms và chat nhỏ khoảng 1,66s. Diễn giải thật ca synthetic `new-general-topic` PASS khoảng 12s. Không gọi RAG với tài liệu hoặc phiên đăng nhập thật, không coi đây là benchmark câu hỏi tài liệu.
- Trong lúc sửa, các tiến trình dev web/API ban đầu đã dừng (không do thao tác dừng Ollama; chỉ dừng process trong thư mục Ollama để khôi phục DLL). Chưa tự mở lại web/API; chạy `npm run dev` ở gốc dự án rồi vào `http://localhost:3001`. Ứng dụng Ollama được giữ chạy để cung cấp runtime hỏi đáp; không để lại tiến trình/script kiểm thử hoặc server thử nghiệm. Không chạy lại bộ test/build mã nguồn vì không thay source/config; bộ kiểm tra 848 unit/459 integration/build của lượt trước vẫn là kết quả mã nguồn gần nhất.

## Tesseract OCR cơ bản — thử local — 2026-11-25

- Thêm `TesseractOcrProvider` và chọn qua `OCR_PROVIDER=tesseract`; không thay parser/worker, API, quyền, dữ liệu, embedding hoặc model Summary/RAG. Gemini/Ollama giữ nguyên, không fallback cloud. Dùng execFile không shell, đường dẫn tạm server tạo, giới hạn thread/concurrency/timeout/output và cleanup sau mọi kết quả; stderr/input path/nội dung không đi vào lỗi trả ra.
- Cài runtime UB Mannheim 5.4.0.20240606 từ installer kiểm tra SHA-256, giải nén trong `%LOCALAPPDATA%/Programs/AIHubTesseract` bằng 7-Zip có sẵn vì installer Windows yêu cầu admin. Data vie/eng lấy từ tessdata_fast chính thức ở commit `87416418657359cb625c412a48b6e1d6d41c29bd`. `.env` gitignored chọn Tesseract, vie+eng, PSM 3, 2 threads, concurrency 1; giữ key/model Gemini. Chưa cài trên VPS hoặc xử lý lại tài liệu trong kho.
- Thử thật qua factory/provider đã build: 3 PNG synthetic chữ Việt-Anh/biểu mẫu/bảng đơn giản, khoảng 418–523 ms/trang; CER sau normalize whitespace lần lượt 0,4%, 1,94%, 0%. Có lỗi dấu ở mẫu biểu mẫu, không cam kết chất lượng trên scan thật. Không có so sánh đối chứng Gemini nên chưa khẳng định nhanh hơn trên dữ liệu người dùng.
- Thử `PdfTextExtractor` với PDF scan synthetic 3 trang: khoảng 2,62 giây, đủ 3 trang có OCR, 535 ký tự raw; chưa bao gồm embedding/Summary hoặc toàn bộ upload→READY. Báo cáo ở `tmp/tesseract-trial/` (gitignored). Không đưa dữ liệu thật vào mẫu hoặc log.
- Kiểm tra cuối: lint, typecheck, 848 unit tests (thêm 18 ca provider/config), 459 integration tests và production build đều qua. Các endpoint xử lý tiếp tục được kiểm tra JWT/quyền/ID/status/gửi lại trong bộ tích hợp hiện có. Không thêm npm dependency, không chạy Antigravity, chưa commit/push hoặc triển khai VPS.
- Các tiến trình Tesseract, kiểm thử và build đã kết thúc; không mở server/watcher/browser hoặc cổng mới. Khởi động lại backend để nhận provider mới. Giữ toàn bộ thay đổi chưa commit của các lượt tab Nội dung/Bản gốc trước đó.

## Cài runtime LibreOffice local — 2026-11-24

- Theo yêu cầu người dùng, bố trí LibreOffice 26.8.3.1 trong `C:/Users/gamec/AppData/Local/Programs/AIHubLibreOffice` từ MSI chính thức. SHA-256 khớp metadata winget, chữ ký The Document Foundation hợp lệ. Cài phạm vi user qua winget không có installer tương ứng; dùng MSI administrative image trong thư mục user thành công, không cần đổi ứng dụng Office mặc định hoặc PATH toàn máy.
- `.env` local đã cấu hình `LIBREOFFICE_EXECUTABLE` trỏ tới `program/soffice.exe`; executable chạy được. Không đưa `.env` hoặc file cài vào Git. Không cài trên VPS vì phiên này chỉ truy cập máy Windows local.
- Chuyển thật DOCX/DOC/XLSX/XLS mẫu bằng `LibreOfficePdfConverter` của bản API đã build: 4/4 ra PDF hợp lệ, parser đọc được văn bản và 1 trang mỗi mẫu. Lượt chuyển tuần tự tệp nhỏ mất khoảng 16,6–17,9 giây/tệp với profile mới; tổng working set LibreOffice cao nhất lấy mẫu khoảng 447,5 MiB trên Windows. Đây không phải giới hạn RAM hoặc benchmark VPS/tệp lớn. Kết quả nằm trong `tmp/office-runtime-check/results.json` (gitignored).
- Các tiến trình chuyển đổi đã thoát; không để LibreOffice/server chạy nền. Sau cài đặt, lint, typecheck, 830 unit tests, 459 integration tests và production build đều qua. Chưa commit/push hoặc triển khai VPS. Không tự khởi động dịch vụ ứng dụng; backend sẽ đọc executable mới từ `.env` khi khởi động lại.

## Bản gốc cho tài liệu Office — 2026-11-24

- Tab Bản gốc ở Admin/User mở cho tài liệu READY thuộc cả PDF/DOC/DOCX/XLS/XLSX. Tái dùng preview có xác thực và kiểm tra quyền; PDF trả nguồn trực tiếp, Word/Excel chuyển sang PDF rendition tại API bằng LibreOffice. Nút tải vẫn lấy file gốc, không đổi nội dung hoặc định dạng nguồn.
- Viewer ghi rõ bản xem từ loại Office tương ứng và trạng thái chờ chung. Không thay API/data model, converter, backend ACL hoặc tab Nội dung vừa sửa. Không thêm dependency/npm package hay dịch vụ viewer ngoài.
- Kiểm thử API preview mở rộng từ DOCX sang cả bốn loại Office, gồm thành công, gửi lại, chưa xác thực, ID sai, không tìm thấy, không đủ quyền và chưa READY; giữ ca PDF không chuyển đổi và conversion lỗi trả 503 an toàn. Lint, typecheck, 830 unit tests, 459 integration tests và production build đều qua ở lượt sửa UI. Sau đó đã cài runtime local và kiểm chứng chuyển đổi thật như mục cài đặt ở trên; VPS vẫn cần LibreOffice riêng.
- Không khởi động server/trình duyệt kiểm thử trong lượt này; các tiến trình kiểm thử/build đã kết thúc. Không chạy Antigravity, chưa commit/push hoặc triển khai VPS; giữ các thay đổi tab Nội dung chưa commit từ lượt trước.

## Tab Nội dung — đọc theo trang nguồn, bỏ nhóm Mục — 2026-11-24

- PDF/DOC/DOCX ở Admin/User có bản đọc trên nền giấy, co theo màn hình; không chia các heading thành Mục 01/02 hoặc mục lục tự tạo. Giữ thứ tự trang/block/ID nguồn, ảnh và bảng; căn lề, nhấn mạnh, cỡ chữ, thụt dòng và khoảng cách dựa trên metadata sẵn có với giới hạn dễ đọc. PDF một block mỗi dòng không bị chèn khoảng cách đoạn mặc định vào mọi dòng.
- XLS/XLSX giữ chọn sheet và trình bày cũ. Không đổi API, quyền, raw/canonical, parser, model, dữ liệu nguồn hoặc trang public. Định dạng không được parser lưu sẽ dùng mặc định; đây không phải tái tạo nguyên bản hoặc sửa chất lượng OCR. READY cũ dùng giao diện mới ngay sau khi cập nhật frontend.
- Kiểm tra cuối: lint, typecheck, 830 unit tests, 456 integration tests và production build đều qua. Kiểm thử bản đọc gồm giữ nguồn/thứ tự, mở trang theo alias kết quả tìm kiếm và chống thông số định dạng quá lớn/không hợp lệ. Đã xem ảnh trình duyệt 1280px/390px trên dữ liệu giả dùng component thật: không còn nhóm Mục, không tràn ngang, xem tiếp 8→10 trang và đổi sheet XLS/XLSX đúng. Chưa đối chiếu từng tệp thật với bản gốc.
- Đã đóng trình duyệt kiểm thử và dừng server preview riêng, xác nhận cổng 53852 được giải phóng; không còn tiến trình kiểm thử/build của lượt này. Giữ dịch vụ có sẵn của người dùng. Không chạy hook Antigravity, chưa commit/push hoặc triển khai VPS.

## F07 — Chọn vùng danh sách và gửi lại nhóm nguồn

- Tái hiện 6/6 ca lỗi trước sửa: liệt kê toàn bộ, chọn 1–4 rồi 5–8, lặp tên/mã, khôi phục sau generation lỗi và vùng sai. Backend xử lý các phép chọn rõ ràng; giữ thứ tự danh sách thay vì giới hạn theo nhóm tóm tắt trước.
- Giữ summary_task/pending_action khi generation thất bại, giữ định dạng bảng khi gửi lại tên. Nhóm/định dạng đã hoàn tất trả cảnh báo trùng; `tóm tắt lại` tạo lượt mới. FAILED không cung cấp câu trả lời cho planner; state luôn qua owner/session/TTL/ACL/READY.
- Generation dùng JSON Schema và một deadline chung cho các lần sửa đầu ra; không bảo đảm model sinh thành công khi máy chủ quá chậm. Không đổi provider/model hoặc chạy Antigravity.
- Kiểm tra cuối: lint, typecheck, 828 unit tests, 456 integration tests và production build đều qua. Thêm 8 ca API về chọn vùng/nhóm nguồn, retry, dữ liệu sai và quyền; thêm kiểm thử deadline chung với provider bỏ qua cancellation. Các ca diễn giải mới dùng provider giả lập; chưa kiểm chứng đầu ra trên tài liệu thật/VPS. Lần chạy tích hợp đầu phát hiện assertion prompt cũ không còn khớp, đã giữ lại cụm chỉ dẫn và chạy lại toàn bộ qua.
- Không còn tiến trình Jest/tsc/build do lượt này khởi động, không tạo server/watcher/trình duyệt hoặc để lại cổng kiểm thử. Giữ các dịch vụ dev/Ollama đã có của người dùng. Chưa commit/push hoặc triển khai VPS.

## F07 — Semantic conversation planner (ADR-039) — 2026-11-24

- Theo yêu cầu mới, thêm lượt diễn giải qua model bằng JSON Schema phân biệt theo action, dùng history/state đã lọc owner/session/TTL/ACL và đặt câu hỏi hiện tại ở cuối input. Model chỉ đề nghị thao tác/tham số; backend compile sang executor count/list/metadata/RAG/summary hoặc Agent quan hệ chỉ đọc.
- Mỗi action có schema riêng, bộ lọc đếm/liệt kê có slot nullable rõ thay vì bị model bỏ sót, current/listed đối chiếu binding thật; nhãn tên/mã chỉ được khớp duy nhất trong phạm vi gốc. Kế hoạch sai, thiếu hoặc ngoài quyền yêu cầu làm rõ; model/network lỗi trả 503 và hủy đúng deadline.
- Nguồn lịch sử ảnh hưởng được lưu trong answer_document_ids, kiểm tra lại trước/sau generation và hiển thị history, giữ riêng nguồn hiện tại. Không đưa ID database, kho tài liệu đầy đủ hoặc thống kê quản trị CATALOG vào prompt; không ghi prompt/plan vào log.
- Bật mặc định qua RAG_SEMANTIC_PLANNER_ENABLED, có flag quay lui. Không thêm dependency/provider/model/endpoint hoặc migration. Hook Gemini/Antigravity tiếp tục tắt.
- Đã thử Ollama thật qwen3.5:4b bằng dữ liệu giả: lần đầu 3/8, sau điều chỉnh schema, slot bộ lọc và ưu tiên câu mới đạt 8/8 ca cơ bản (khoảng 8,7–18,6 giây/lượt diễn giải ở lần đo đó). Bộ nhỏ đã được dùng để chỉnh prompt nên không phải đánh giá độc lập hoặc nghiệm thu chất lượng câu trả lời sản xuất. Báo cáo và script đánh giá được giữ riêng với kiểm thử model giả.
- Kiểm tra sâu thêm 2/2 ca Ollama thật qua: câu độc lập phải nhắc đúng chủ đề của ý thứ hai và metadata phải chọn đúng trường uploader (lượt đo riêng khoảng 27,3 và 13,8 giây). Không đổi model/provider hoặc dữ liệu thật.
- Kiểm tra cuối: lint, typecheck, 827 unit tests, 448 integration tests và build qua; 20 ca API bật planner nằm trong bộ tích hợp. Lần unit chạy song song đầu có ca PDF cũ chạm timeout 5 giây, chạy lại đầy đủ unit riêng đã qua, không bỏ ca kiểm thử. Các tiến trình kiểm tra/đánh giá đã kết thúc; không để lại server/watcher hoặc trình duyệt do lượt này khởi động. Chưa commit/push hoặc triển khai VPS.

## F07 — Tiếp tục tác vụ khi người dùng trả mã tài liệu — 2026-11-24

- Tái hiện sáu lỗi trước sửa: ba tên có đuôi “cho tôi”, trả mã sau yêu cầu làm rõ, mã thiếu/sai, tách phiên, tách owner/quyền và đổi chủ đề. Cả sáu qua sau sửa; thêm kiểm tra chưa xác thực, dữ liệu client không hợp lệ và nguồn mất READY.
- Ghi pending_action nội bộ trên lượt cần làm rõ để giữ thao tác/định dạng/số nguồn, nhận tên/mã ở lượt sau và kiểm tra lại catalogue/ACL/READY. Mã nội bộ không được tự giải nghĩa trong nhánh kiến thức chung. Record cũ có thể khôi phục thao tác tóm tắt từ câu hỏi trước; không tái dùng câu trả lời sai.
- Bộ tách tên nhận đuôi lịch sự khi không khớp nguyên văn, giữ tên thật có chứa “cho tôi”. Thêm method Mongo lấy lượt gần nhất kể cả NO_CONTEXT/CONVERSATION, tránh phục hồi tác vụ đã bị thay bằng chủ đề mới. Không thêm endpoint, dependency hoặc migration; cập nhật Data Model/OpenAPI về hành vi và state nội bộ.
- Dataset bổ sung 10 tình huống ba tài liệu và trả mã (150 tổng, 126 development, 24 holdout đã biết), bộ đánh giá riêng đạt 150/150. Provider vẫn giả lập, chưa chứng minh chất lượng câu trả lời của Ollama thật hay tương đương ChatGPT/Gemini/Claude.
- Kiểm tra cuối: lint, typecheck, 814 unit tests, 428 integration tests và build qua. Kiểm thử adapter Mongo xác nhận lưu/đọc pending_action và truy vấn owner/session/TTL; API kiểm tra chống chèn state từ client. Không để lại tiến trình kiểm thử/server/watcher hoặc trình duyệt do lượt này khởi động; chưa commit/push hoặc triển khai VPS.

## Tắt hook review Gemini/Antigravity cho dự án — 2026-11-24

- Theo yêu cầu người dùng, bỏ đăng ký UserPromptSubmit/Stop trong `.codex/hooks.json` cho mọi lệnh tiếp theo của dự án. Entry point của script cũng trả rỗng khi cấu hình hooks rỗng, để phiên CLI đã mở không gọi review từ đăng ký cũ còn cache. Giữ nguyên Gemini OCR.
- Hai kiểm thử hook qua bằng reviewer giả lập; gọi thử entry point Stop với cấu hình thực trả `{}`, không gọi Antigravity.

## F07 — Tóm tắt Người lái đò sông Đà và AI, đính chính tên nguồn — 2026-11-24

- Tái hiện hai lỗi: yêu cầu hai nguồn có thể chỉ đọc đoạn bìa/mục lục quá ngắn; câu “ý của tôi là…” sau NO_CONTEXT bị hiểu thành metadata thay vì kế thừa thao tác tóm tắt. Tách tên hỗ trợ “tài liệu A và tài liệu B”, không suy bộ lọc người đăng từ chữ trong tên nguồn khi yêu cầu thuần tóm tắt.
- Đọc cửa sổ đầu mỗi nguồn theo ngân sách candidate đã cấu hình, ưu tiên đoạn dài hơn và loại nội dung trùng, rồi giữ thứ tự nguồn trong giới hạn Top K/context. Đây vẫn là chọn ngữ cảnh theo heuristic, không phải tóm tắt toàn văn hoặc bảo đảm chất lượng model thật.
- Đính chính chỉ lấy thao tác/định dạng từ lượt gần nhất cùng owner/session còn hạn (kể cả NO_CONTEXT), không dùng câu trả lời thất bại hoặc bộ lọc nguồn cũ. Không có thao tác rõ thì yêu cầu làm rõ; nguồn mới tiếp tục qua ACL/READY như truy vấn mới.
- Kiểm tra chỉ đọc database cấu hình thấy Người lái đò sông đà và AI đều READY, lần lượt 34 và 95 chunks; ba đoạn đầu của AI có độ dài 136, 20, 111 ký tự. Không thay đổi dữ liệu thật.
- Bổ sung 8 tình huống vào dataset (140 tổng, 116 development, 24 holdout), hai ca tích hợp tái hiện chính xác lỗi và kiểm thử đơn vị chọn đoạn/correction anchor. Bộ đánh giá riêng đạt 140/140.
- Kiểm tra cuối phần chat: lint, typecheck, 804 unit tests, 410 integration tests và build qua. Các tiến trình kiểm tra đã kết thúc; không để lại server/watcher hoặc trình duyệt do lượt này khởi động. Chưa commit/push hoặc triển khai VPS.

## F07 — Bổ sung biến thể từ báo cáo rà soát ngữ cảnh — 2026-11-24

- Xác nhận và sửa hai phát hiện: nhận yêu cầu tóm tắt sau lời chào không dấu và các tiền tố “Có thể/Tôi cần/Nhờ bạn/ban co the”; nhận “Ý 1/Bước 2/Điểm 3” là tham chiếu câu trả lời, dùng lịch sử hoặc yêu cầu làm rõ khi không có lịch sử.
- Thêm 12 ca development vào dataset (132 tổng, 108 development, 24 holdout) và 9 unit tests. Cả 12 ca tích hợp mới đã xác nhận lỗi trước sửa và qua sau sửa.
- Nhận xét về số thứ tự viết bằng chữ không kèm “thứ/số” là giới hạn có chủ đích để tránh nhầm “nằm/năm”; giữ hành vi đã mô tả trong đặc tả. Không yêu cầu thêm lượt Antigravity.
- Kiểm tra cuối: lint, typecheck, 795 unit tests, 400 integration tests, build và bộ đánh giá riêng 132/132 đều qua. Các tiến trình kiểm tra đã kết thúc; không để lại server/watcher hoặc trình duyệt do lượt này khởi động. Chưa commit/push hoặc triển khai VPS.

## F07 — Dataset đánh giá ngữ cảnh và hiểu yêu cầu — 2026-11-24

- Tạo dataset 120 tình huống giả thuộc 11 nhóm (96 development, 24 holdout), trong đó 20 tình huống hội thoại. Kiểm tra qua Express API thật với repository/provider giả: intent, trạng thái, nguồn, danh sách/số lượng, lời làm rõ, embedding/model và nội dung nguồn trong prompt. Gộp fixture RAG dùng chung, không thay đổi database thật.
- `queryUnderstanding.ts` gom bước phân tích yêu cầu để service và kiểm thử dùng chung. Sửa yêu cầu tóm tắt có lời chào/“có thể”, câu đếm có “tổng cộng”, hỏi tiếp về ý thứ hai; sửa nhầm “tài liệu nằm” thành tài liệu thứ năm.
- Development sau sửa đạt 96/96; holdout lần đầu đạt 23/24, sau sửa ca “nằm/năm” toàn bộ 120 ca hồi quy qua. Holdout đã được xem, không còn là đánh giá độc lập cho các thay đổi tiếp theo. Model giả lập nên chưa đo chất lượng câu trả lời của Ollama thật.
- Lệnh `npm run test:rag-eval` tạo báo cáo theo nhóm trong `tmp/rag-evaluation/`. Hướng dẫn tại `docs/RAG_CONTEXT_EVALUATION.md`; không thêm dependency, API hoặc mô hình dữ liệu.
- Kiểm tra cuối: lint, typecheck, 786 unit tests, 388 integration tests và build qua. Bộ đánh giá riêng đạt 120/120 tình huống (thêm một kiểm tra tính toàn vẹn dataset). Các tiến trình kiểm tra đã kết thúc; không để lại server/watcher hoặc trình duyệt do lượt này khởi động. Chưa commit/push hoặc triển khai VPS.

## F07 — Đối chiếu báo cáo rà soát đã nhận — 2026-11-24

- Sửa nhận diện “bảng” giữ dấu, không ép bảng cho “bằng tiếng Việt”, “bằng văn xuôi”; chỉ vào nhánh tóm tắt khi có yêu cầu tóm tắt, không vì câu hỏi nhắc đến “phần/bản tóm tắt”. Phân biệt “Bản” với “Bạn” và không nhận “thì ai…” sau “tài liệu” thành tên nguồn.
- Bổ sung 10 ca unit và 5 ca tích hợp cho nhận diện định dạng và tra cứu chi tiết trong tài liệu đang chọn. Không đổi API, mô hình dữ liệu, dependency hoặc cách vận hành.
- Hai giới hạn còn lại của báo cáo rà soát được giữ rõ: đọc phần đầu trong ngân sách context, chưa tóm tắt toàn văn tài liệu dài; số nguồn không vượt Top K để bảo đảm mỗi nguồn có chunk. Không yêu cầu thêm lượt Antigravity.
- Kiểm tra cuối: lint, typecheck, 782 unit tests, 267 integration tests và build đều qua. Không khởi động server/watcher hoặc trình duyệt kiểm thử; các tiến trình kiểm tra đã kết thúc.

## F07 — Chuyển nguồn và tóm tắt nhiều tài liệu — 2026-11-24

- Câu tiếp nối nêu tên nguồn mới, kể cả “Còn báo cáo thì sao?”, bỏ phạm vi nguồn cũ khi xác định được tài liệu mới.
- Nhận diện riêng từng tên trong yêu cầu tóm tắt nhiều tài liệu. Tóm tắt theo tài liệu đã chọn đọc nội dung đầu tài liệu, chia ngân sách giữa các nguồn, kiểm tra đủ citation cho từng nguồn và định dạng bảng nếu được yêu cầu.
- Kiểm tra chỉ đọc database cho thấy baocao có 209 đoạn, 12 đoạn nhắc tới Người lái đò sông Đà và văn bản gốc cũng có các từ khóa đó. Bản sửa thay cách chọn ngữ cảnh, không thay nội dung tài liệu.
- Lint, typecheck, 772 unit tests, 262 integration tests và build qua. Kiểm thử gồm chuyển nguồn trong cùng phiên, bí danh tên tài liệu, bảng nhiều nguồn, yêu cầu thiếu/mơ hồ và nguồn ngoài quyền. Không gọi rà soát Antigravity theo yêu cầu người dùng.

## F08 — Lịch sử theo cuộc trò chuyện — 2026-11-24

- Danh sách lịch sử gom theo phiên từ database trước khi phân trang. Hỏi tiếp cập nhật cùng mục và giữ tiêu đề câu đầu. Giao diện mở các lượt cùng phiên theo thời gian, giữ transcript khi gửi tiếp và cho tải lượt cũ.
- Client tạo session ID trước lần gửi đầu để giữ cùng phiên khi thử lại. Mỗi lượt vẫn có record, context, kiểm tra nguồn và feedback riêng.
- Lint, typecheck, 768 unit tests, 260 integration tests và build qua. Kiểm thử trình duyệt bằng API giả lập xác nhận một mục cho cùng phiên, Hỏi mới tạo mục khác, mở lại/tiếp tục không mất transcript, thử lại không tách phiên và tải đủ 102 lượt qua các trang. Đồng hồ thử lại được cập nhật ngay khi lỗi để tránh thời gian chờ hiển thị sai.

## F07 — Ngữ cảnh hội thoại nhiều lượt — 2026-11-24

- Bổ sung context theo từng lượt chat gồm bộ lọc, thứ tự tài liệu đã liệt kê và nguồn đang chọn. Câu tiếp nối rõ dùng context trực tiếp; câu mơ hồ diễn giải qua Ollama với lịch sử giới hạn đã kiểm tra quyền. Câu hỏi gốc giữ nguyên trong lịch sử.
- Câu hỏi trạng thái chia sẻ của tài liệu đang nhắc đọc liên kết còn hiệu lực từ database. Thiếu ngữ cảnh, nguồn bị thu hồi hoặc vị trí ngoài danh sách yêu cầu làm rõ.
- Lint, typecheck, 767 unit tests, 258 integration tests và build qua. Một ca PDF cũ chạm timeout mặc định, toàn bộ unit suite qua khi chạy lại với timeout 15 giây. Kiểm tra riêng 93 ca ngữ cảnh/RAG sau khi giới hạn câu hỏi trạng thái chia sẻ cũng qua.

## F07 — Nguồn thống kê tài khoản — 2026-11-24

- Câu đếm tài khoản hệ thống đọc database cho Admin và trả danh sách trích dẫn rỗng. Câu hỏi chính sách tài khoản và câu hỏi trong tài liệu dùng tra cứu nội dung theo quyền. Các bộ lọc thống kê chưa được hỗ trợ yêu cầu làm rõ. Quyền quản lý tài khoản được kiểm tra lại trước và sau truy vấn.
- Rà soát Antigravity bổ sung phân biệt câu hỏi thống kê với chính sách tài khoản và hỗ trợ lọc vai trò USER/nhân viên.
- Lint, typecheck, 753 unit tests, 255 integration tests và build qua. Ca tích hợp kiểm tra tổng số, Admin, bị khóa, chưa xác thực, không đủ quyền và gửi lại câu hỏi.
- Sau rà soát, lint, typecheck, 758 unit tests, 255 integration tests và build qua. Một ca PDF chạm timeout mặc định ở lượt đầu, toàn bộ unit suite qua khi chạy lại với timeout 15 giây.

## F07 — Rút gọn lời đáp lập danh sách — 2026-11-24

- Lời đáp danh sách dùng “Tìm thấy N tài liệu”, gồm trường hợp 0 kết quả. Bỏ cụm “bạn được phép xem” trong lời đáp này.
- Lint, typecheck, 753 unit tests, 254 integration tests và build qua.

## F07 — Đếm tài liệu chia sẻ ra ngoài — 2026-11-24

- Câu hỏi đếm chia sẻ public kiểm tra bản ghi liên kết thật, thời hạn, thu hồi, người tạo và quyền đọc tài liệu. Phản hồi nêu rõ liên kết còn hiệu lực và phạm vi người hỏi.
- Sau rà soát, lấy liên kết theo tập ID trong một truy vấn. Phạm vi lời đáp theo vai trò tài khoản được đọc lại. Mẫu câu đếm không nhận nhầm câu hỏi số quy định hoặc số trang trong tài liệu chia sẻ.
- Lint, typecheck, 751 unit tests, 254 integration tests và build qua. Hai ca OCR chạm timeout ở lượt đầu và qua khi chạy lại toàn bộ unit suite.
- Sau thay đổi truy vấn batch và mẫu câu, lint, typecheck, 753 unit tests, 254 integration tests và build đều qua.

## F07 — Đếm tài liệu theo danh mục — 2026-11-24

- Câu hỏi đếm tài liệu trong danh mục nhận diện tên hoặc mã trước luồng RAG và giới hạn truy vấn theo `category_id`, quyền truy cập, trạng thái READY và bộ lọc hiện có. Kết quả CATALOG không gọi embedding hay Ollama.
- Kiểm thử các cách đặt câu, câu có lỗi gõ “nừm”, danh mục không tồn tại, tài liệu trùng tên danh mục, giới hạn theo tài khoản và tài liệu chưa sẵn sàng. Câu đếm số danh mục hoặc hỏi về nội dung tài liệu vẫn dùng luồng tương ứng.
- Sau rà soát Antigravity, nhận diện cặp nháy Unicode và nhiều từ đệm cuối câu. Các câu đếm ghép vẫn đi qua cơ chế phân tuyến hiện có khi chúng không mô tả đúng một danh mục.
- Rà soát tiếp bổ sung chuẩn hóa khoảng trắng sát dấu nháy, xử lý dấu nháy lẻ và giữ tên danh mục trùng từ đệm như “Tất cả”.
- Lint, typecheck, 745 unit tests, 254 integration tests và build đều qua sau rà soát. Kiểm thử tích hợp bao gồm đối chiếu hoa/thường cho mã ID bộ lọc.

## F07 — Hỏi đáp thông thường và chuyển sang RAG — 2026-11-23

- Màn Hỏi đáp chung thử Ollama với câu hỏi phổ thông và không gửi nguồn nội bộ vào lượt thử. Kết quả hợp lệ hiện nhãn “Trả lời thông thường”. Khi không có câu trả lời hợp lệ, hệ thống tra cứu những tài liệu READY mà người dùng được phép đọc. Câu hỏi rõ về tài liệu, bộ lọc, tham chiếu và danh mục đi trực tiếp vào luồng tương ứng.
- Thêm kiểm thử cho câu phổ thông, lỗi/malformed output, fallback có nguồn và thiếu nguồn, phạm vi tài liệu và xác thực. Ollama local với `qwen3.5:4b` trả `ANSWERED` cho câu hỏi bầu trời và `NEEDS_RAG` cho câu hỏi thời tiết hôm nay. Hai phép thử chỉ dùng câu hỏi tổng hợp.
- Sau rà soát Antigravity, bổ sung nhận diện câu hỏi nghỉ phép, công tác phí và làm việc từ xa, kể cả khi nối tiếp lời chào. SSE dùng bước “Đang xử lý câu hỏi” trước khi tra cứu. Lượt thử phổ thông có trần 30 giây. Lỗi kết nối model được tính vào circuit breaker dùng chung. Kiểm thử bổ sung bao phủ các trường hợp này.
- Lint, typecheck, 725 unit tests, 253 integration tests và build đều qua sau rà soát. Chưa triển khai lên VPS.

## F07 — Xác nhận câu hỏi lặp và rút gọn nguồn trích dẫn — 2026-11-23

- Giao diện Hỏi đáp yêu cầu xác nhận trước khi gửi lại câu đã có câu trả lời trong cuộc trò chuyện đang mở. So khớp câu hỏi sau chuẩn hóa chữ hoa/thường, khoảng trắng và Unicode. Lượt lỗi và lượt không đủ nguồn vẫn có thể thử lại.
- Câu trả lời mới và lịch sử mở mỗi tài liệu nguồn bằng một liên kết, kể cả khi nhiều đoạn cùng dẫn đến tài liệu đó. Giao diện không hiển thị đoạn trích. Hợp đồng API và kiểm tra quyền nguồn giữ nguyên.
- Lint, typecheck, 714 unit tests, 251 integration tests và build đều qua. Kiểm thử trình duyệt với API giả lập xác nhận câu hỏi lặp chỉ gửi sau khi người dùng đồng ý, tài liệu nguồn chỉ xuất hiện một lần và cuộc trò chuyện mới có thể hỏi lại.

## F04 — DOCX có nhiều ảnh không thất bại toàn bộ khi một ảnh OCR lỗi — 2026-11-22

- `DocxTextExtractor` giữ ảnh gốc và thứ tự hiển thị, OCR một lần cho mỗi ảnh duy nhất và tiếp tục sau lỗi riêng một ảnh. Khi Gemini trả 429, lỗi cấu hình hoặc lỗi dịch vụ sau số lần thử giới hạn, ngừng gọi thêm cho DOCX đó. `ProcessingService` cập nhật phần trăm bóc tách theo ảnh và chỉ log mã lỗi/số lượng. Nếu lỗi OCR khiến tài liệu không còn chữ, tác vụ vẫn cho phép chạy lại với mã lỗi OCR cụ thể. PDF và hợp đồng API giữ nguyên.
- Kiểm tra trên tệp DOCX từng thất bại bằng OCR giả lập trả 429 ở ảnh thứ hai. Tệp giữ được 27 vị trí ảnh, 332 khối văn bản và không gọi 23 ảnh duy nhất còn lại. Kiểm tra chỉ đọc, không gửi lại tài liệu thật sang Gemini hoặc thay đổi hồ sơ thất bại. Gemini thật đọc ảnh thử riêng trong khoảng 2 giây.
- Thêm ca kiểm thử lỗi riêng một ảnh trong DOCX 25 ảnh, ảnh lặp, quota, DOCX chỉ có ảnh, kết quả OCR trống và cập nhật tiến độ. Lint, typecheck, 712 unit tests, 251 integration tests và build qua. API local đã nạp bản sửa, health OK. Không khởi động server kiểm thử riêng.

## F04 — Dùng lại Gemini cho OCR cơ bản — 2026-11-21

- Backend chọn OCR qua `OCR_PROVIDER=ollama|gemini`. Môi trường local đã chọn Gemini 3.5 Flash-Lite bằng key backend hiện có. Embedding, Summary và RAG dùng Ollama. OCR áp dụng cho trang PDF thiếu text và ảnh nhúng DOCX theo các giới hạn F04, không đổi API, mô hình dữ liệu hoặc dependency.
- Thêm kiểm thử cho cấu hình hợp lệ/sai/disabled, chọn đúng model, chỉ gửi ảnh với hướng dẫn OCR, từ chối output bị cắt và chia sẻ giới hạn concurrency giữa các request. Lint, typecheck, 706 unit tests, 251 integration tests và build đều qua. Một bài test layout PDF chạm timeout khi chạy song song với build và qua khi chạy lại suite riêng.
- Gemini thật đọc đúng ảnh JPEG tiếng Việt tổng hợp trong 2,4 giây và 1,3 giây ở hai lượt thử. Lượt sau dùng cấu hình `.env` local. API local đã nạp lại qua watcher và health trả OK. Chưa đo thời gian theo PDF nhiều trang hoặc chạy lại tài liệu thật.

## Hook review Antigravity CLI — 2026-11-21

- Thêm hook cấp repo cho Codex tự gửi phần thay đổi mã nguồn trong lượt sang hội thoại Antigravity CLI của NKS. Hook nhận báo cáo, lưu ở `tmp/antigravity-review/` và yêu cầu Codex tiếp tục đối chiếu ngay trong lượt. Có chốt gửi một lần, giới hạn nội dung và tùy chọn bỏ qua từng lượt.
- Kiểm thử hook qua, gồm diff trên worktree đã có thay đổi, lọc mẫu bí mật, bỏ qua theo yêu cầu và chặn gửi lặp. Lệnh hook PowerShell chạy được từ thư mục con trên Windows. Thử với Antigravity thật và một tệp tổng hợp đã nhận báo cáo chỉ đúng phép trừ trong hàm tính tổng. Tệp giả lập đã được dọn.
- Lint, typecheck, 697 unit tests, 251 integration tests và build đều qua. Cần review và trust hai hook qua `/hooks` trong Codex CLI để kích hoạt chính thức. Xem `docs/HANDOFF.md`.

## UI — Đổi lựa chọn trong dropdown Admin — 2026-11-21

- Mở lại danh sách tài liệu đích hoặc từ khóa để chọn mục mới trực tiếp. Có thể lọc bằng cách gõ, chọn bằng phím mũi tên và Enter, hoặc dùng Escape để đóng danh sách gợi ý. Loại liên kết và phòng ban cha dùng select một lựa chọn. Phòng ban gốc là một mục trong danh sách.
- Chrome với API fixture qua 13 kiểm tra, gồm đổi mục, lọc mã, loại tài liệu chưa READY, giữ dữ liệu khi xung đột, gửi đúng lựa chọn cuối và kiểm tra bề ngang 375 px. Script kiểm tra cục bộ ở `tmp/dropdown-browser.cjs`.
- Lint, typecheck, 697 unit tests, 251 integration tests và build đều qua. Build và unit tests cần chạy ngoài sandbox Windows để khởi động tiến trình con. Thay đổi nằm ở giao diện và dùng hợp đồng API hiện hành.

## F05 — Xác thực và sửa hai lỗi chọn tài liệu đích — 2026-11-18

- Playwright MCP Chrome tái hiện trước sửa bằng API fixture tổng hợp: tài liệu có document_code null/rỗng có nhãn thừa khoảng trắng cuối, gõ đúng tên bị chặn cục bộ; ba trạng thái PENDING/PROCESSING/FAILED vẫn nằm trong datalist và PENDING gõ tay đi tới request. Backend RelationService hiện có đã từ chối target không READY; đây là lỗi UX/frontend, không phải thiếu kiểm tra trạng thái ở backend.
- Sửa `apps/web/src/app/admin/documents/[documentId]/page.tsx`: hàm nhãn dùng chung không thêm dấu cách khi thiếu mã; trim giá trị nhập; một tập relationTargets chỉ gồm READY/khác nguồn dùng cho cả render gợi ý và lookup lúc submit. Không mở rộng sang tìm mã độc lập hoặc thay loại điều khiển, không đổi API/schema/dependency/module runtime.
- Browser sau sửa: 15 kiểm tra PASS, gồm mã null/rỗng/có mã/nhập có khoảng trắng; chặn PENDING/PROCESSING/FAILED/nguồn/không tồn tại mà không gửi request; giữ popup và giá trị khi backend từ chối; sáng/tối tại 1440/375px không tràn. Script/ảnh/JSON/log ở `tmp/relation-targets/`; không ghi dữ liệu fixture vào database thật.
- Thêm ba integration cases ở `apps/api/tests/integration/relations.test.ts` xác nhận gửi thẳng ID target PENDING/PROCESSING/FAILED nhận 400 và không tạo relation. Bộ hiện có tiếp tục bao phủ valid/invalid/auth/ACL/not-found/conflict. Lint/typecheck PASS, 697 unit tests/73 suites PASS, 251 integration tests/14 suites PASS, build PASS trên bản sao nguồn tạm. Không API/schema/dependency/entry point mới, không commit/push.
- Đã tự động gửi lại đúng hội thoại Antigravity CLI theo yêu cầu người dùng. Re-review mã độc lập xác nhận cả hai lỗi ĐÃ SỬA ĐÚNG và không thấy lỗi mới trực tiếp từ hai thay đổi. Báo cáo: `tmp/relation-targets/antigravity-review.md`; đây là review tĩnh, browser do Codex kiểm thử với fixture, chưa nghiệm thu DB thật/mobile vật lý.
- Đã đóng Chrome isolated và dừng cây MCP client do Codex mở; lệnh dev thử trong lúc cổng chuyển trạng thái đã thoát với EADDRINUSE, không giữ thêm server. Các listener người dùng hiện tại 3001/4000 giữ nguyên PID 24568/4600 sau kiểm thử. Phiên CLI print review đã kết thúc; không dừng phiên Antigravity gốc hoặc server người dùng.

## F05 — Popup thêm liên kết — 2026-11-18

- Chuyển form inline trong chế độ văn bản trang chi tiết tài liệu Admin thành native modal `dialog`; giữ hai đích nội bộ/URL, bốn loại và payload API hiện có. Thêm tiêu đề/mô tả accessible, autofocus, giữ focus Tab/Shift+Tab, trả focus về nút mở, khóa cuộn nền và đóng bằng X/Hủy/Escape/nền ngoài. Chặn gửi lặp và đóng khi đang lưu; lỗi giữ giá trị trong popup, thành công đóng và tải lại liên kết.
- Chỉ sửa UI ở `apps/web/src/app/admin/documents/[documentId]/page.tsx`, `apps/web/src/app/styles.css` và tài liệu F05/Current State/Handoff. Không đổi API, mô hình dữ liệu, dependency hoặc entry point; giữ thay đổi có sẵn, không commit/push.
- Playwright MCP Chrome isolated với API fixture: 40 kiểm tra tương tác PASS (required, tài liệu không hợp lệ, URL sai, lỗi 400/403/404/409/network, lưu nội bộ/URL, gửi kép, đóng/focus/scroll). 401 chuyển về đăng nhập với returnTo đúng cơ chế hiện có. Kiểm tra giao diện 1440/375px ở sáng/tối; ảnh, script và báo cáo ở `tmp/relation-popup/`. Fixture chặn toàn bộ API; không ghi dữ liệu thử vào database thật.
- Validation PASS: lint, typecheck, 697 unit tests/73 suites, 248 integration tests/14 suites, build. Build chạy trên bản sao nguồn tạm để giữ nguyên `.next` của dev server người dùng. Không thêm unit test chỉ phản chiếu JSX/CSS; dùng suite nghiệp vụ hiện có và kiểm thử tương tác browser.
- Ban đầu chưa nhận diện được CLI; sau người dùng xác nhận dùng Antigravity CLI, đã tìm `agy.exe` và gửi review vào đúng hội thoại workspace hiện có. Agent review tĩnh mã/tài liệu/ảnh, nêu hai vấn đề tên tài liệu không mã có khoảng trắng cuối và gợi ý chưa lọc READY; kèm đề xuất UX. Không có lượt browser độc lập mới từ Antigravity; báo cáo ở `tmp/relation-popup/antigravity-review.md`, chi tiết ở Handoff. Chưa sửa các phát hiện trong lượt yêu cầu review, không chạy lại test cho cập nhật tài liệu này.
- Không mở server/cổng mới; đã đóng Chrome và dừng cả hai cây MCP client kiểm thử, đóng phiên CLI tương tác phụ sau review, giữ phiên Antigravity gốc và server người dùng. Server ở lần nghiệm thu UI là PID 29116/26660; lần kiểm tra sau review là PID 10388/9412 trên 3001/4000, Codex không dừng/restart chúng.

## UI — Sửa icon chỉ số Dashboard trên nền sáng — 2026-11-18

- Playwright Chrome thật tái hiện `/admin/metrics` với response fixture tổng hợp, không đọc/sửa dữ liệu thật: rule light `.metrics-summary span` ép màu mọi span (cả wrapper/inner SVG icon) thành màu muted trong khi badge giữ nền dark. Tương phản trước sửa chỉ 1,78–2,04:1.
- Chỉ sửa `apps/web/src/app/color-theme.css`: giới hạn muted vào nhãn `article > div > span`; thêm cặp chữ/nền light cho badge xanh lam, tím, hổ phách, hồng, xanh lá. Rule dark giữ nguyên; nút refresh vẫn icon trắng trên xanh. Không API/schema, dependency hoặc module runtime mới.
- Browser regression với fixture: 1440/375px × light/dark, 24 kiểm tra icon có tương phản tối thiểu 5,24:1; dark stroke khớp palette trước sửa, không tràn viewport. Đổi 7 ngày và Làm mới thành công. Ảnh trước/sau và JSON computed styles: `tmp/dashboard-icons/`; phép thử UI không thay thế nghiệm thu quyền hoặc số liệu database thật.
- Validation PASS: lint/typecheck; 697 unit tests/73 suites; 248 integration tests/14 suites; build 20 trang static trên bản sao nguồn tạm có dependency junction (không ghi đè `.next` đang phục vụ người dùng); diff check. Không thêm unit suite chỉ mirror CSS. Đã đóng Chrome kiểm thử và dừng toàn bộ cây MCP client do agent mở.
- Không mở cổng server mới trong lượt này. Server người dùng có sẵn ở 3001/4000 giữ nguyên PID (7664/20168), không dừng/restart hoặc để thêm server agent chạy nền. Chỉ sửa CSS, Current State và báo cáo UI; không cần Handoff/Codebase Map/API/Data Model mới. Không commit/push.

## Chẩn đoán tải danh sách sau khi dừng server — 2026-11-18

- Thời điểm báo lỗi tiếp theo, 3000/3001/4000 đều không có listener. Mở tạm launcher root thành công: Web 3001, API 4000; MongoDB ping ok và kiểm tra giới hạn một bản ghi xác nhận users/documents có dữ liệu (không in record, tiêu đề, ID hoặc thông tin cá nhân).
- Health 200, CORS cho origin 3001; `/users` chưa xác thực trả 401 đúng quy định. Chưa có bằng chứng lỗi MongoDB hoặc lỗi CORS mới; chưa nghiệm thu danh sách dưới phiên Admin thật. Không đổi code, URI, quyền hoặc dữ liệu để né xác thực.
- Đã dừng phiên kiểm tra và xác nhận các cổng trống theo yêu cầu. Để dùng giao diện local, người dùng cần tự chạy một `npm run dev` từ root và giữ terminal mở, rồi đăng nhập trên 3001. Không tự giữ server thử nghiệm chạy nền. Không chạy lại lint/build/test vì không sửa mã ứng dụng; không commit/push.

## Vận hành — Dừng dịch vụ sau kiểm thử — 2026-11-18

- Theo yêu cầu người dùng, dừng các phiên kiểm thử còn lại của dự án và Playwright MCP/Chrome isolated do agent tạo. Đối chiếu command line/PID trước khi dừng cây tiến trình; không dừng Chrome cá nhân hoặc dịch vụ ngoài phạm vi.
- Xác nhận cuối: 3000/3001/4000 không có listener; không còn server/watcher dự án hoặc MCP client kiểm thử. Không khởi động lại dịch vụ sau khi dọn.
- Ghi quy tắc trong `AGENTS.md`: sau test phải dừng dịch vụ do AI mở và kiểm tra giải phóng cổng, trừ khi người dùng yêu cầu giữ chạy. Đây là thao tác vận hành và cập nhật hướng dẫn; không sửa mã ứng dụng hoặc chạy lại bộ test làm phát sinh server. Không commit/push.

## F00 — Tránh khởi động trùng và dọn cây tiến trình Windows — 2026-11-18

- Chẩn đoán EADDRINUSE 4000: API cũ của lượt agent trước vẫn giữ cổng, kèm Web 3001 và thêm watcher API/Web 3000 được chạy riêng. MongoClient connect + database ping với `.env` hiện tại trả ok; health API cũ 200. Không coi liveness health là bằng chứng database, không đổi thông tin kết nối hoặc dữ liệu.
- Dọn đúng các cây tiến trình của dự án sau kiểm tra PID/command line. `scripts/dev.mjs` bổ sung preflight các cổng và báo lỗi trước khi spawn, không tự đổi port/kill tiến trình khác; cleanup Windows dừng cây npm/watchers/server con thay vì chỉ npm. Main không tự chạy khi import để kiểm thử helper. Không sửa các thay đổi server.ts/worker/DB có sẵn.
- Thêm `apps/api/tests/unit/devLauncher.test.ts`: 11 ca occupied API/Web, sáu dữ liệu port sai, trùng cổng/probe được giải phóng, entrypoint không spawn npm khi bận và cleanup cả watcher/server Windows. Bộ test không nối Mongo thật. Cập nhật F00, Codebase Map và Handoff; không dependency/API/schema mới.
- Validation PASS: `npm run lint`, `npm run typecheck`, `npm run test` (697 tests/73 suites), `npm run test:integration` (248 tests/14 suites), `npm run build` (20 trang static), `node --check scripts/dev.mjs` và `git diff --check`. Chạy unit/integration/build tuần tự để tránh các test PDF/OCR timeout khi cạnh tranh CPU.
- Smoke thật PASS: một launcher mở Web 3001/API 4000, health 200; launcher thứ hai thoát code 1 với thông báo cổng bận và không làm hỏng API đang chạy. Dừng phiên thử, xác nhận cả 3000/3001/4000 không còn listener và không còn next/ts-node-dev server/watcher của dự án. Log ở `tmp/dev-startup/`. Phiên chạy thử của agent đã dừng; người dùng tự chạy đúng một `npm run dev` trong terminal của mình. Không commit/push.

## Local — Khôi phục gọi API khi đổi web sang 3001 — 2026-11-18

- Kiểm tra thực tế ban đầu: chỉ frontend 3000 còn listener, không có listener 3001/4000; `.env` có WEB_PORT=3000 và WEB_ORIGIN=http://localhost:3000. CORS trong `createApp` so khớp origin cấu hình, nên frontend chuyển sang 3001 không được phép đọc API với cấu hình cũ. Không thu được request ban đầu của người dùng để quy hết lỗi cho một nguyên nhân.
- Đổi đúng hai giá trị trong `.env` local: WEB_PORT=3001, WEB_ORIGIN=http://localhost:3001; API giữ 4000. Dừng frontend production cũ, chạy launcher root `npm run dev` để Web/API cùng hoạt động. Không đổi API/schema/ACL hoặc cho phép wildcard localhost; không sửa code nghiệp vụ. Chỉ bổ sung ghi chú vận hành ở `.env.example`, Handoff và Current State, giữ mọi thay đổi có sẵn.
- HTTP runtime: health 200 và preflight `/users` 204 đều có origin 3001. Playwright ở `http://localhost:3001` gọi API với token thử không hợp lệ nhận HTTP 401 đọc được (`corsAllowed=true`); trang Admin chưa có session chuyển login với returnTo đúng. JSON bằng chứng ở `tmp/playwright-mcp/port-3001-api-check.json`. Người dùng cần đăng nhập lại trên cổng mới vì sessionStorage tách theo origin. Chưa kết luận danh sách dữ liệu Admin đã tải thành công khi chưa có phiên Admin thật.
- Validation PASS: lint, typecheck, 686 unit tests/72 suites, 248 integration tests/14 suites, build 20 trang static và diff check. Lượt chạy đồng thời với build có hai unit test OCR/PDF timeout 5s (684/686); chạy lại nguyên `npm run test` riêng đạt 686/686 trong 29,2s, không thay timeout hoặc source test. Log ở `tmp/port-3001/`. Không thêm test suite cho cấu hình local; dùng smoke HTTP/browser thực tế và bộ test hiện có. Không dependency/module runtime mới; không commit/push.

## UI — Playwright MCP đã kết nối, kiểm tra browser thật — 2026-11-18

- Đã cấu hình MCP global `playwright` cho Codex CLI, Chrome isolated; handshake và thực thi tool thành công. Không thay dependency dự án. Do danh sách tool của phiên hiện tại chưa reload, dùng stdio MCP client tạm để gọi chính server Playwright, không dùng Browser Use đang lỗi. Cách dùng lại ở Handoff.
- Đã mở/chụp trang chủ và login trên Chrome thật ở viewport 1440x1000 và 375x812, light/dark; kiểm tra chuyển theme, localStorage/aria-pressed và giữ theme khi sang login. Login light: SVG mắt/quay lại có stroke rgb(29,78,216), fill none; thao tác mắt đổi password→text→password.
- Phát hiện hover mắt ở login light: nền và stroke cùng rgb(29,78,216), icon chìm hoàn toàn. Bổ sung một rule light trong `color-theme.css` đưa hover về `--ws-raised`, giữ stroke xanh. Có JSON computed-style trước/sau và ảnh kiểm tra trong `tmp/playwright-mcp/`; báo cáo UI cập nhật phạm vi nghiệm thu thực tế.
- Bộ kiểm tra sau sửa: lint/typecheck, 686 unit tests/72 suites, 248 integration tests/14 suites, build và diff check. Không thêm suite chỉ mirror CSS. Các trang có dữ liệu sau đăng nhập chưa nghiệm thu: API local chưa chạy và Chrome kiểm thử chưa có phiên tài khoản. Console có favicon.ico 404; chưa sửa ngoài phạm vi. Không deploy/commit/push.

## UI — Màu icon trên nền sáng — 2026-11-18

- Theo phản hồi tiếp theo, SVG chuẩn dùng `currentColor` nên nhiều icon kế thừa màu chữ tối khi chuyển light. Sửa riêng `apps/web/src/app/color-theme.css`: icon của menu chính/menu mobile/đăng xuất, nút phụ và icon action, quay lại/tóm tắt, đóng popup, audio chưa active và điều khiển đăng nhập dùng xanh lam `--theme-link` trong light. Không áp dụng rule này lên nút chính xanh hoặc các icon trạng thái; dark và ảnh PNG/GIF trang chủ giữ nguyên.
- Bookmark light có nền surface, icon xanh; khi đánh dấu/hover dùng nâu hổ phách trên vàng nhạt, viền/outline tương ứng. Không sửa component, API, dữ liệu hoặc dependency. Giữ mọi thay đổi chưa commit có sẵn.
- Validation: lint/typecheck PASS; 686 unit tests/72 suites và 248 integration tests/14 suites PASS; build production PASS (20 trang static, ngoài sandbox để Next.js spawn worker); git diff --check và parse CSS PASS. Dùng lại script cục bộ kiểm tra token/khai báo, không thêm unit suite chỉ mirror CSS.
- Chưa nghiệm thu trực quan trong trình duyệt; giới hạn công cụ của đợt rà soát trước được ghi trong `docs/UI_AUDIT_2026-11-18.md`. Chưa deploy, commit/push. Không thay cách cài đặt/vận hành hoặc thêm module nên không cần thay Handoff/Codebase Map.

## UI — Rà soát sáng/tối và responsive — 2026-11-18

- Rà source/CSS của 22 route hiện có, sửa popup chia sẻ portal không theo theme, trạng thái/chữ/nền audio, nhãn hồ sơ và trang chi tiết tài khoản, rail tài liệu, lỗi public, số hạng Dashboard và thông báo lỗi. Giới hạn CSS shell/menu để không áp dụng lên rail/header nội dung/phân trang; grid Bản gốc Admin thu một cột ở viewport <= 1200px, thêm co/wrap cho màn hình rất hẹp và reduced motion cho portal/public.
- File sửa lượt này: `apps/web/src/app/{color-theme.css,workspace-theme.css,workspace.css,styles.css}`, `admin/master-data-page.tsx`, `admin/documents/[documentId]/page.tsx`, `documents/[documentId]/page.tsx`; báo cáo `docs/UI_AUDIT_2026-11-18.md`, Current State và Handoff. Giữ các thay đổi có sẵn, không API/schema/dependency/module runtime mới, không cần thay Codebase Map.
- PASS: lint, typecheck, 686 unit tests/72 suites, 248 integration tests/14 suites, build 20 trang static (chạy lại ngoài sandbox sau Next.js spawn EPERM), git diff --check. Parse bốn CSS và 20 cặp màu token/khai báo >= 4,5:1; đây không phải computed-style hoặc screenshot test. Không thêm test suite chỉ mirror CSS.
- **Chưa thể kết luận tất cả giao diện đã ổn:** công cụ browser báo host unavailable, thử lại sau phục hồi phiên lỗi kernel assets/os error 3. Chưa nghiệm thu trực quan/tương tác desktop/mobile ở cả sáng/tối; ma trận đủ 22 route và phần cần kiểm tra tiếp nằm trong báo cáo. Không thao tác dữ liệu thật, deploy, commit/push.

## F03 — Giữ lỗi upload trong popup — 2026-11-12

- Người dùng báo local tải PDF 194 KB nhưng popup vẫn mở, sau đó xác nhận tài liệu đã có trong kho. Không khẳng định request thực tế trả 409 hoặc lỗi Drive vì không thu được response của request đó. Kiểm tra read-only: API local health 200, `STORAGE_DRIVER=local`, giới hạn 25 MiB; không đổi storage hoặc dữ liệu tài liệu thật.
- Xác nhận lỗi frontend: catch upload dùng chung state lỗi với loadDocuments; finally gọi loadDocuments và xóa lỗi ngay. Tách uploadError, chỉ refresh sau thành công, giữ form khi thất bại. Phòng ban/danh mục/phạm vi dùng select để gửi ID/enum hợp lệ, không chuyển chuỗi gõ tự do sang ID. Thêm XLS vào bộ lọc tệp theo định dạng backend đã hỗ trợ.
- Tách transport XHR sang `documentUpload.ts`, giữ multipart boundary do browser đặt, không auto retry; lỗi 401/403/413/504/network/abort/timeout được trả về form. Thành công không phụ thuộc parse JSON không cần thiết. Không thêm dependency, thay API/schema/env hoặc gọi model.
- Thêm 11 unit cases cho upload/progress/HTTP 400,401,403,404,409,413,504/network/abort/timeout. `npm run lint`, `npm run typecheck`, `npm run test` (686 tests/72 suites), `npm run test:integration` (248 tests/14 suites), `npm run build` và `git diff --check` PASS. Build chạy lại ngoài sandbox sau lỗi Next.js spawn EPERM. Browser/Computer Use không khởi tạo được (`failed to write kernel assets`), chưa nghiệm thu giao diện trực quan hoặc tái hiện chính request của người dùng. Không commit/push.

## F07 — Trải nghiệm chờ, timing và hết phiên — 2026-11-11

- RagTrace ghi timing theo request_id/route, tách access/keyword/embedding/vector/context/model; Agent có planner/tools/agent tổng. LlmProvider trích allowlist Ollama load/prompt/generate duration thành ms, không prompt/answer/raw upstream. Timings chỉ vào log, không đổi Chat schema. Không thể phân tích ngược hai lượt 84–107s chỉ từ tổng latency cũ; cần replay trên runtime mới và so cold/warm.
- POST /rag/query vẫn JSON mặc định; Accept:text/event-stream bật progress stage thật, heartbeat 15s và terminal result/failure. Result chỉ sau kiểm tra nguồn/citation cuối và lưu chat; không token/answer chưa xác minh. Mất stream không tự phát lại POST; server đã nhận có thể vẫn hoàn tất theo timeout/budget hiện có. Cache no-store/no-transform, X-Accel-Buffering:no, cùng auth/schema/limit/ACL/READY/scope.
- UI hiển thị tìm tài liệu/chuẩn bị ngữ cảnh/tổng hợp/kiểm tra nguồn. HTTP 429 có Retry-After (concurrency tối thiểu 5s hoặc rate window), expose qua CORS; countdown rồi mở nút Gửi lại, không auto retry hoặc cam kết server rảnh. Giữ payload/scope/session/context cho retry; anchor 404 gửi như câu hỏi mới. Mạng/503 nhắc kiểm tra lịch sử trước retry.
- sessionRecovery gom expiry về một redirect và một notice ở login, bỏ browser alert/lỗi chat/history kép. Lưu nháp câu hỏi trong sessionStorage cùng tab/account/path, 3000 ký tự/TTL 15 phút; không toàn hội thoại/response/citation. Chụp nháp trước khi xóa token; khôi phục sau login cùng account, loại nháp khi đổi account/expiry/logout/success/Hỏi mới. Không gọi history khi thiếu token. Không đưa question vào returnTo.
- Code: domain/rag/{RagTrace,RagService,ReadOnlyDocumentAgent}, infrastructure/ollama/LlmProvider, interfaces/http/ragRoutes, common/{errors/httpErrors,middleware/errorHandler}, app.ts; contracts; web components {ragTransport,sessionRecovery,QuestionAnswerView,WorkspaceLayout,AccountIdentity}, login/page.tsx và styles.css. Các file đã có thay đổi trước lượt được giữ nguyên ngoài các điểm bổ sung này. Không dependency/env/model/reindex/migration mới.
- Thêm ba unit suite ragTrace/ragTransport/sessionRecovery và mở rộng Ollama provider, integration documentAgent. Bao gồm đo cả lỗi/retry, log không nội dung, UTF-8 chia frame, thiếu terminal, quyền nguồn/tài khoản bị thu hồi, stream đến trước generation, auth/body/context, concurrency/rate retry hint, draft cùng route/account/TTL, storage lỗi và expiry đồng thời chỉ redirect/notice một lần.
- Validation PASS: npm run lint; npm run typecheck; npm run test (675 tests/71 suites); npm run test:integration (248 tests/14 suites); npm run build (20 trang static, chạy ngoài sandbox do Next.js cần spawn như lượt trước); OpenAPI YAML/SSE response parse và git diff --check. Browser tool lỗi khởi tạo, chưa kiểm tra trực quan hoặc đường truyền reverse proxy thực tế. Chưa restart/deploy, benchmark lại hai lượt thật, commit/push.
- Cập nhật Scope, F07/F07.1, OpenAPI, Security, Decision ADR-038, Codebase Map và Handoff. Deploy web/API/contracts cùng phiên bản; cấu hình proxy không buffer/cache SSE và đủ timeout. Chi tiết ở Handoff.

## F07 — Phân luồng RAG đơn giản/Agent — 2026-11-11

- Theo xác nhận người dùng, `RagService` chọn fixed hybrid RAG cho câu hỏi nội dung thông thường; chỉ mẫu so sánh/đối chiếu, tổng hợp nhiều tài liệu hoặc quan hệ/tham chiếu mới chọn Agent. Giữ nhánh metadata/catalog/xã giao và anchor/filter hiện có. Không dùng thêm model để định tuyến; không fallback giữa RAG/Agent khi lỗi hoặc thiếu nguồn.
- Generation trực tiếp gọi `complete` một lần với output hợp lệ; giữ tối đa một lần sửa JSON/citation. RAG đọc lại tài khoản ACTIVE/token version trước retrieval và trước/sau model; chụp token version đầu request để không bị thay đổi theo object repository. Retry kiểm tra lại quyền mọi nguồn và filter gốc trước khi gửi; kết quả bị che khi bất kỳ nguồn nào mất quyền, kể cả nguồn không được trích dẫn. Khóa tài khoản/token đổi trả 403, không trả text model.
- Code sửa trong lượt: `apps/api/src/domain/rag/RagService.ts`; mở rộng `apps/api/tests/integration/documentAgent.test.ts` với 19 trường hợp mới và chuyển các phép thử riêng Agent sang câu hỏi phức tạp rõ ràng. Kiểm tra số lần generation/planner, Việt có/không dấu/Anh, tránh kích hoạt Agent vì “thay thế thiết bị”, scope chống candidate ngoài quyền, nguồn thiếu/ẩn, mất quyền nguồn/tài khoản/token giữa tác vụ, retry và rate limit. Bộ test cũ vẫn bao phủ auth/schema/session/READY/citation và Agent budget.
- Cập nhật SCOPE, hai đặc tả F07/F07.1 và HANDOFF. Không thêm module/entry point, dependency, env, API/schema hoặc thay model/vector; không cần CODEBASE_MAP/OpenAPI/Data Model mới hay reindex. Giữ nguyên các thay đổi chưa commit ngoài phạm vi có sẵn.
- Validation: `npm run lint` PASS, `npm run typecheck` PASS, `npm run test` PASS (667 tests/68 suites), `npm run test:integration` PASS (244 tests/14 suites), `npm run build` PASS (20 trang static); `git diff --check` PASS. Build được chạy lại ngoài sandbox sau lỗi spawn EPERM của Next.js trong sandbox, không sửa mã để né lỗi môi trường.
- Chưa benchmark Ollama thật hoặc dữ liệu doanh nghiệp; định tuyến là heuristic, không khẳng định tăng tốc định lượng hoặc đọc hết mọi tài liệu. Chưa restart/deploy, commit hoặc push.

## F07 — Phản hồi chào hỏi/xã giao không cần nguồn — 2026-11-08

- Theo yêu cầu mới nhất, thêm `apps/api/src/domain/rag/socialReplies.ts` nhận diện tin nhắn xã giao hoàn chỉnh (chào, cảm ơn, tạm biệt, hỏi khả năng/hỏi thăm, xác nhận, xin lỗi) và trả mẫu thân thiện. Ví dụ “Xin chào” → “Xin chào! Tôi là trợ lý tra cứu tài liệu nội bộ. Tôi có thể giúp gì cho bạn?”. Hỗ trợ có/không dấu, tiếng Anh phổ biến, dấu câu/emoji; không nhận diện chỉ bằng tiền tố hoặc bỏ mất câu hỏi Unicode khác. Tin nhắn pha yêu cầu tài liệu vẫn qua RAG/Agent.
- `RagService` xử lý nhánh này sau auth/anchor validation, trước retrieval/model/circuit. Trả/lưu status `CONVERSATION`, citations/retrieved_chunk_ids rỗng, không lưu nguồn hoặc llm metadata. JWT/schema/owner/session/rate/concurrency giữ nguyên. `QuestionAnswerView` hiển thị nhãn Trò chuyện cho lượt mới và lịch sử, không báo Không đủ nguồn. Không nới quy tắc COMPLETED phải có nguồn và không thêm chat kiến thức chung bằng LLM.
- `MongoChatRepository.findLatestBySession` bỏ CONVERSATION khi tự tìm anchor tài liệu cùng owner/session/expiry, tránh lời cảm ơn làm mất tham chiếu. Lịch sử trả nguyên lời chào tĩnh không phụ thuộc nguồn tài liệu; các lịch sử tài liệu vẫn lọc quyền như trước.
- File code của lượt này: `apps/api/src/domain/rag/{socialReplies,RagService,types}.ts`, `infrastructure/mongodb/ragRepository.ts`, `packages/contracts/src/index.ts`, `apps/web/src/components/QuestionAnswerView.tsx`. Thêm `tests/unit/socialReplies.test.ts`; mở rộng unit RagService/HistoryService/ragRepository và integration documentAgent/rag. Không thêm dependency, biến môi trường, collection, index hoặc reindex tài liệu. Mọi thay đổi Agent/Ollama/Audio/UI chưa commit được giữ nguyên.
- Test bao gồm lời chào nhiều dạng, lời xã giao/giới thiệu, mixed document requests/injection/Unicode, không gọi embeddings/retrieval/LLM kể cả kho rỗng, lịch sử source-free, mất quyền tài khoản, auth/strict schema/anchor không tồn tại và rate limit; chuỗi hỏi tài liệu → cảm ơn → hỏi “tài liệu đó” vẫn resolve đúng nguồn.
- Đã chạy `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (610 tests/63 suites); `npm run test:integration` PASS (224 tests/14 suites); `npm run build` PASS (20 trang). Hai integration suite trọng tâm cũng PASS (81 tests). OpenAPI parse xác nhận CONVERSATION ở RagResponse/Chat; `git diff --check` PASS.
- Cập nhật SCOPE, F07/F07.1, OpenAPI, Data Model, AI_ROLE, CODEBASE_MAP và HANDOFF. Status mới là enum bổ sung, không cần migration record cũ; cập nhật web/backend cùng phiên bản. Chưa kiểm tra trực quan bằng browser; chưa deploy/restart môi trường vận hành, commit hoặc push. Không đọc/ghi dữ liệu tài liệu thật hoặc gọi Ollama cho phép thử xã giao.

## F07.1 — Agent tra cứu tài liệu chỉ đọc — 2026-11-08

- Theo yêu cầu mới nhất, đã triển khai Agent Ollama vào luồng Hỏi đáp hiện có cho USER/ADMIN: tự chọn tìm tài liệu, đọc nội dung/metadata và quan hệ nội bộ chính thức, tìm bổ sung/tổng hợp/so sánh bằng evidence. `ReadOnlyDocumentAgent` có allowlist bốn công cụ, Zod strict args và budget/deadline; `LlmProvider.callTools` dùng native Ollama `/api/chat`, không SDK/framework mới. Bật mặc định và `.env` local `RAG_AGENT_ENABLED=true`; có thể tắt để dùng fixed RAG.
- Giữ fast path metadata/catalog và anchor cùng owner/session trước Agent. Cả tool và model turn/final answer đều kiểm tra lại actor ACTIVE/token version, READY, ACL và filter gốc; tab một tài liệu không mở rộng scope qua relation. Không công cụ ghi/xóa/cấp quyền/tạo relation, không shell/Internet/URL ngoài. Chỉ relation nội bộ hai đầu có quyền được xuất; bỏ note/anchor/hidden-target placeholders. Model text của planner không được trả trực tiếp.
- Citation phân biệt CHUNK/METADATA/RELATION; nguồn quản lý/quan hệ dùng chunk_id null, không tạo chunk giả. Backend dựng toàn bộ source DTO, lưu đủ answer_document_ids gồm nguồn không trích dẫn và hai đầu quan hệ. Mongo adapter đọc/ghi nguồn cấp tài liệu; HistoryService lọc cả related_document_id, ẩn answer khi bất kỳ nguồn nào mất quyền. Câu hỏi nội dung cần CHUNK thật và phải trích dẫn CHUNK. Clarification dùng câu cố định; source/relation đổi giữa tác vụ trả NO_CONTEXT. Native/provider/JSON lỗi hoặc hết budget trả lỗi an toàn; budget một yêu cầu không làm mở circuit provider chung.
- Nguồn sửa: `apps/api/src/domain/rag/{ReadOnlyDocumentAgent,RagService,types}.ts`, `domain/search/types.ts`, `domain/history/HistoryService.ts`, `infrastructure/ollama/LlmProvider.ts`, `infrastructure/mongodb/{searchRepository,ragRepository}.ts`, `app.ts`, `config/env.ts`; `packages/contracts/src/index.ts`; `apps/web/src/components/QuestionAnswerView.tsx` (nhãn nguồn và lỗi 403); `.env.example`, `.env` ignored và `tests/setupEnv.ts`. Không sửa các thay đổi Audio/UI/Ollama có sẵn hoặc khôi phục nút reindex đã gỡ; không reindex hoặc thao tác dữ liệu tài liệu thật.
- Tests mới: helper `tests/helpers/documentAgentFixture.ts`, unit `tests/unit/readOnlyDocumentAgent.test.ts`, integration `tests/integration/documentAgent.test.ts`. Tăng suite env, Ollama LLM, chat repository/history cho native protocol, source persistence, clarification, auth/ACL/READY/scope, revoke/lock/token invalidation, không execute tool ghi/URL kể cả prompt injection, pagination/query validation, budget/timeout/hung provider, invalid citations, rate limit và circuit isolation.
- Lượt kiểm tra cuối: `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (569 tests/62 suites); `npm run test:integration` PASS (215 tests/14 suites); `npm run build` PASS (20 trang). `git diff --check` PASS; OpenAPI parse bằng js-yaml thành công, Citation nullable/source_kind và các response RAG đúng. Cảnh báo Camelot fallback trong sandbox của parser PDF là cảnh báo đã có, không làm test thất bại.
- Smoke Ollama thật với dữ liệu tổng hợp (không đọc/ghi Mongo tài liệu): model tự chọn search_documents → hai read_document → get_document_relations → dừng và final JSON. Trả đúng 12/14 ngày và NP.02 REPLACES NP.01; citation CHUNK/RELATION, tổng khoảng 165 giây. Sau cải thiện final prompt/code/version, phép thử generation thật khoảng 24 giây trả đúng mã NP.01/NP.02 và không đưa database IDs vào answer. Đây là kiểm tra cơ chế native tools/grounding tổng hợp, không phải acceptance chất lượng/hiệu năng trên tài liệu doanh nghiệp.
- Cập nhật SCOPE, ADR-036, feature F07.1/F07, OpenAPI, Data Model, Security, Architecture, AI_ROLE, CODEBASE_MAP và HANDOFF. Không dependency/collection/index mới hoặc migration lịch sử. Chưa kiểm tra giao diện trực quan trong lượt này; chưa deploy/restart server vận hành, commit hoặc push. Cần cập nhật web/backend cùng phiên bản để dùng Citation nullable trên website đang triển khai.

## F03 — Gỡ nút Tạo lại chỉ mục sau migration — 2026-11-08

- Theo xác nhận mới nhất của người dùng, toàn bộ tài liệu đã lập lại chỉ mục; người dùng yêu cầu gỡ nút. Đây là trạng thái do người dùng xác nhận, không phải kết quả kiểm tra lại database trong lượt này.
- Gỡ nút, hướng dẫn, live message, handler POST và state/ref/effect riêng của reindex khỏi `apps/web/src/app/admin/documents/[documentId]/page.tsx`. Không còn tham chiếu reindex trong trang này. Giữ polling xử lý/Summary chung, tải lại nội dung khi READY và thông báo lỗi có role alert.
- Giữ nguyên API reindex Admin, các kiểm thử backend và mọi thay đổi Ollama/Audio/UI có sẵn. Không đọc/ghi lại dữ liệu tài liệu, không xóa vector hoặc chạy lại reindex. Không thêm module, dependency, endpoint hoặc schema; không cần cập nhật CODEBASE_MAP/API_CONTRACT/DATA_MODEL.
- File sửa trong lượt này: trang chi tiết Admin ở trên, `docs/features/F03-document-management.md`, `docs/HANDOFF.md`, `docs/CURRENT_STATE.md`. Các mục về nút ở phía dưới là lịch sử và được yêu cầu gỡ mới nhất này thay thế.
- Validation: `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (534 tests/61 suites); `npm run test:integration` PASS (206 tests/13 suites); `npm run build` PASS (20 trang); `git diff --check` PASS. Không thêm test cho việc gỡ UI; tiếp tục chạy toàn bộ test hiện có. Chưa deploy/commit/push.

## F03 — Nút Tạo lại chỉ mục cho Admin — 2026-11-08

- Thêm nút cạnh `Tải bản gốc` tại `apps/web/src/app/admin/documents/[documentId]/page.tsx`, dùng `POST /documents/{id}/process/reindex` sẵn có. Chỉ bật khi READY, không đang chỉnh sửa/gửi tác vụ; dùng ref chống click trùng trước khi React render trạng thái khóa. Thông báo lỗi 401/403/404/409/dependency/network, trạng thái chờ/đang xử lý/hoàn tất qua live region; tự polling 3 giây và tải lại nội dung/tóm tắt sau khi READY. Tránh tiếp tục hiển thị preview/tóm tắt cũ ngay sau khi queue thành công. Báo cập nhật danh sách qua event hiện có.
- Giữ nguyên quyền backend Admin, không có nút mới cho USER/public share. Không thêm API/schema/dependency/module hoặc tự chạy migration/reindex dữ liệu thật. Các thay đổi Ollama và Audio/UI chưa commit được giữ nguyên.
- `apps/api/tests/integration/structuredDocumentEditing.test.ts`: thêm ca thiếu canonical content trả 404 và không enqueue; tăng kiểm tra duplicate 409 chỉ enqueue đúng một lần. Các ca hợp lệ, dữ liệu/path sai, chưa xác thực, không đủ quyền và không tìm thấy đã có trong cùng suite và tiếp tục đạt.
- Đã chạy `npm run lint`, `npm run typecheck`, `npm run test` (534 tests/61 suites), `npm run test:integration` (206 tests/13 suites), `npm run build` (20 trang): tất cả PASS. `git diff --check` PASS. Cảnh báo Camelot EPERM dùng fallback trong sandbox không làm test thất bại.
- Cập nhật feature F03 và HANDOFF cho cách dùng nút. Không cần sửa API_CONTRACT/DATA_MODEL/CODEBASE_MAP vì không đổi hợp đồng/schema hoặc thêm entry point. Chưa kiểm tra trực quan: công cụ trình duyệt không khởi tạo được (`failed to write kernel assets`, os error 3); không có thao tác giả lập hoặc reindex thật nào được thực hiện. Chưa deploy/commit/push; bản web đang chạy cần cập nhật để thấy nút.

## AI runtime — Chuyển toàn bộ Gemini về Ollama — 2026-11-08

- Yêu cầu mới nhất: embedding truy vấn/tài liệu, OCR, AI Summary và RAG dùng Ollama. `app.ts` khởi tạo qua `createOllamaProviders`; không gọi hoặc fallback Gemini. Summary/RAG provider chỉ nhận `ollama`; giữ các adapter Gemini cũ ngoài runtime và lịch sử đã lưu.
- Cập nhật `env.ts`, `.env.example`, `.env` local; dùng các model đã cài `qwen3.5:4b` (completion/vision) và `nomic-embed-text-v2-moe:latest` (768 chiều). Model lấy từ env, không hard-code trong nghiệp vụ. Thêm context cấu hình và `think:false` cho text/JSON/OCR. OCR kiểm tra MIME ảnh và giới hạn size trước gửi. Giữ mọi thay đổi Audio/UI có sẵn, không thêm dependency, không đổi API/schema, không commit/push.
- Test mới: `ollamaRuntime.test.ts` kiểm tra host/model cho cả bốn capability, JSON, vision, context, OCR disabled và không fallback khi lỗi 404. `env.test.ts` cập nhật provider/validation model/URL/timeout/context; `ocrAndDocumentMedia.test.ts` thêm MIME không hợp lệ. Các integration hiện có kiểm tra hợp lệ/400/401/403/404/409/retry/rate limit và lọc quyền.
- Validation: `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (534 tests, 61 suites); `npm run test:integration` PASS (205 tests, 13 suites); `npm run build` PASS; `git diff --check` PASS. Parser PDF có cảnh báo Camelot EPERM và dùng fallback trong sandbox, test vẫn đạt.
- Kiểm tra thật: Ollama trả vector 768 chiều, JSON RAG có C1/đáp án đúng, tóm tắt giữ dữ kiện và OCR đọc chính xác ảnh thử tiếng Việt “QUY TRÌNH NGHỈ PHÉP / Nhân viên được nghỉ 12 ngày mỗi năm.”. Tổng smoke khoảng 379 giây có cold load/retry: embedding khoảng 89 giây, chat model nạp khoảng 105 giây. Chưa nghiệm thu hiệu năng/chất lượng trên tài liệu thật.
- Nomic v2 cần `search_query: ` và `search_document: `: cấu hình qua `OLLAMA_QUERY_PREFIX`/`OLLAMA_DOCUMENT_PREFIX` (giữ khoảng trắng bằng dấu nháy), adapter query/document riêng dùng cùng model. `truncate:false` báo lỗi khi vượt context thay vì âm thầm cắt. Phải reindex cả chunk nomic cũ nếu khác prefix/chunk config, không chỉ chunk Gemini. Tham chiếu model card Nomic: https://huggingface.co/nomic-ai/nomic-embed-text-v2-moe .
- Sau cập nhật prefix, đã chạy lại đủ 5 lệnh bắt buộc: tất cả PASS (534 unit/205 integration, build production đủ 20 trang). Smoke bằng bản build mới xác nhận query/document prefix được nạp đúng, cả hai adapter trả vector 768 chiều; query đầu khoảng 13 giây.
- File của lượt này: `.env.example`, `.env` local (ignored), `apps/api/src/app.ts`, `apps/api/src/config/env.ts`, `apps/api/src/infrastructure/ollama/{createOllamaProviders,EmbeddingProvider,LlmProvider,OcrProvider}.ts`, `apps/api/tests/setupEnv.ts`, `apps/api/tests/unit/{ollamaRuntime,env,ocrAndDocumentMedia}.test.ts`; tài liệu cập nhật `SCOPE_DEMO_1`, `DECISIONS`, `ARCHITECTURE`, `AI_ROLE`, `DATA_MODEL` (mô tả, không đổi schema), `CURRENT_STATE`, `HANDOFF`, `CODEBASE_MAP`, feature F04/F06/F07. Không thay API contract trong lượt này. File Audio/UI/API_CONTRACT và các thay đổi khác có sẵn từ trước được giữ nguyên.
- Read-only Atlas: 5 tài liệu READY, 399 chunk `gemini-embedding-001`, 16 chunk `nomic-embed-text-v2-moe:latest`; vector index READY/cosine/768/document_id. Chưa reindex dữ liệu thật, chưa thay cấu hình production hoặc restart server đang dùng. Cần chuyển backend vận hành sang Ollama rồi hoàn tất migration từng tài liệu và nghiệm thu semantic/RAG; đổi vector trước khi deploy có thể làm bản Gemini đang chạy mất nguồn. Không báo đã chuyển toàn bộ dữ liệu.

## F03.3 — Đổi icon replay/repeat và gỡ đọc bằng trình duyệt — 2026-11-06

- Validation: lint PASS; typecheck PASS; integration PASS (205 tests/13 suites); build PASS; diff check PASS. `npm run test` mặc định FAIL 1/525 do test parser PDF có sẵn vượt timeout 5s (Camelot nay chạy thật khi sandbox được tắt); chạy lại toàn bộ unit bằng `npm run test --workspace @document-rag/api -- --testTimeout=30000` PASS (525 tests/60 suites). Không sửa parser/test config để xử lý ngoài phạm vi. Chưa nghiệm thu bằng browser; frontend cần cập nhật để thấy thay đổi.

- Phát lại từ đầu dùng SVG replay mũi tên vòng ngược; nút Lặp lại nội dung bên phải dùng SVG repeat hai mũi tên nối vòng, kế thừa màu/nét của bộ icon hiện hành. Giữ tooltip, aria-label, aria-pressed và hành vi phát/lặp. Player dùng chung nên nội bộ/public đều nhận icon mới.
- Theo yêu cầu bổ sung của người dùng, gỡ phần Đọc bằng trình duyệt khỏi tab Âm thanh ở cả User/Admin và bỏ truyền rawText/structuredDocument vào DocumentAudioPlayer. Tab giữ Audio Version, lịch sử, quản lý và tiến độ tạo. Không xóa tiện ích Web Speech hay thay đổi ngoài phần UI được yêu cầu.
- File sửa trong lượt: `apps/web/src/components/{AnimatedIcon.tsx,StoredDocumentAudioPlayer.tsx,DocumentAudioPlayer.tsx}`, `apps/web/src/app/documents/[documentId]/page.tsx`, `apps/web/src/app/admin/documents/[documentId]/page.tsx`, `docs/{CURRENT_STATE.md,HANDOFF.md,CODEBASE_MAP.md,SCOPE_DEMO_1.md}`, `docs/features/F03-document-audio.md`. Không đổi API/data model/dependency/env. Không thêm test mô phỏng icon/markup; chạy lại kiểm tra hiện có. Giữ các thay đổi chưa commit khác; chưa commit/push/deploy.

## F03.3 — Thanh tiến độ tạo âm thanh — 2026-11-06

- Build cuối PASS (chạy ngoài sandbox sau lỗi Next spawn EPERM; đã sửa kiểu timer browser rồi chạy lại lint/typecheck/build). Cả năm lệnh kiểm tra bắt buộc đều PASS.

- Khu vực tạo Audio Version của Admin có thanh tiến độ native, số phần đã lưu/tổng phần, phần trăm và nhãn hỗ trợ trình đọc màn hình; dùng token theme sáng/tối và bố cục responsive. Khi lưu đủ section, hiển thị 99%/đang hoàn tất cho đến READY; READY/FAILED bỏ thanh và giữ trạng thái/error/partial hiện có. Không giả lập theo thời gian; record cũ thiếu tổng phần dùng trạng thái không xác định phần trăm. Polling tuần tự 3 giây tránh chồng request, hủy khi rời trang; quay lại đọc dữ liệu từ server.
- Backend lưu `document_audio.total_sections?` khi claim generation; DTO Admin trả `generation_progress?: { completed_sections, total_sections }` trong PENDING/PROCESSING còn lease. Số hoàn thành lấy từ section đã persist, không trả transcript khi đang tạo; USER/public không nhận tiến độ. Cleanup/xóa bỏ total; retained_versions không lưu total. Optional nên không migration, dependency hoặc env mới; cần triển khai API/contracts/Web đồng bộ.
- File sửa trong lượt: `apps/web/src/components/DocumentAudioPlayer.tsx`, `apps/web/src/app/styles.css`, `apps/api/src/domain/documentAudio/{DocumentAudioService.ts,types.ts}`, `packages/contracts/src/index.ts`, `apps/api/tests/unit/documentAudioService.test.ts`, `apps/api/tests/integration/publicDocumentShare.test.ts`, `docs/API_CONTRACT.yaml`, `docs/DATA_MODEL.md`, `docs/features/F03-document-audio.md`, `docs/HANDOFF.md`, `docs/CURRENT_STATE.md`. Giữ nguyên các thay đổi VieNeu/browser speech/partial audio có sẵn; không thêm module hoặc entry point nên không sửa CODEBASE_MAP trong lượt này.
- Thêm 2 unit cases cho 0/N → 1/N sau persist, tái tạo service, tạo lại reset 0, READY, legacy và lease hết hạn; thêm integration case cho tiến độ Admin, 400/401/403/404/409, USER không nhận và GET/status không gọi thêm provider. Lint/typecheck PASS; unit PASS (525 tests/60 suites); integration PASS (205 tests/13 suites); parse OpenAPI và diff check PASS. Parser unit vẫn cảnh báo Camelot spawn EPERM rồi fallback. Chưa nghiệm thu trực quan bằng browser hoặc tạo audio thật; chưa deploy/commit/push.

## F03.3 — Hoàn thiện VieNeu v3 Nano CPU local — 2026-11-06

- Tiếp tục phần ADR-034 đang dở: nối `VieNeuSpeechProvider` vào Audio Version qua catalogue `vieneu__vi-nano`, thêm cấu hình/validation VIENEU_* và `.env.example`. Runtime/model/preset/threads/steps/timeout được cấu hình backend; không đổi endpoint/data model, không thêm npm dependency. Constructor/catalogue/status/play không spawn; chỉ Admin tạo/tạo lại mới chạy CLI ONNX CPU offline qua stdin, một tiến trình/Node, kill timeout chờ close trước nhả slot và dọn file tạm. Không fallback tới ElevenLabs.
- Local đã có venv `vieneu==3.8.3`/ONNX Runtime CPU; tải đủ sáu file model khoảng 269 MB ở `var/tts/vieneu-nano`, revision `aba295eb96a6fa6003ebe417cc1f2802a7adc1dc`. `runner.py --check` PASS với `model_loaded=false`, không Torch/CUDA; ONNX có CPUExecutionProvider. `.env` chỉ cập nhật VIENEU_*: bật local, Minh Quân, 4 threads/8 steps, timeout 120s; kiểm tra config đã build PASS và lease lớn hơn timeout. Chưa nạp model/sinh giọng/nghe thử; cần restart API để nhận env mới rồi Admin tự bấm tạo. Cloud vẫn mặc định tắt.
- File sửa/thêm: `apps/api/src/app.ts`, `config/env.ts`, `infrastructure/vieneu/VieNeuSpeechProvider.ts`, `.env.example`, `scripts/vieneu/{runner.py,requirements.txt,README.md}`; test adapter mới và test env/catalogue/integration tại `vieneuSpeechProvider.test.ts`, `env.test.ts`, `audioSpeechProvider.test.ts`, `publicDocumentShare.test.ts`. Giữ các thay đổi browser speech/partial ElevenLabs có sẵn. Cập nhật Scope/F03/CODEBASE_MAP/HANDOFF; không commit/push/deploy.
- Validation: lint PASS; typecheck PASS; test PASS (523 tests/60 suites); test:integration PASS (204 tests/13 suites); build PASS; diff check PASS. Thêm 16 unit cases và một integration case cho VieNeu (input/voice/runtime sai, timeout/concurrency/cleanup/retry/no-fallback, 401/403/404/409 và status/playback/reuse không synthesize). Parser test vẫn có cảnh báo Camelot spawn EPERM rồi fallback như trước. Chưa nghiệm thu inference/độ trễ/chất lượng nghe bằng dữ liệu thật hoặc browser.

## F03.3 — ElevenLabs tạo được bao nhiêu nghe bấy nhiêu — 2026-11-06

- `DocumentAudioService.ts` công bố phần đã lưu thành READY với `is_partial: true` khi tạo phần tiếp theo lỗi (quota/provider/storage/audio không hợp lệ), sau kiểm tra lại ACL/tài liệu READY/revision/hash và CAS/lease. Nếu chưa có section hoặc kiểm tra không đạt thì không công bố. Rollback section chưa lưu metadata, timing và file tương ứng khi persist lỗi.
- `documentAudio/types.ts`, contract `DocumentAudioDto`, OpenAPI và Data Model thêm field tùy chọn `is_partial`; dữ liệu cũ không cần migration. `StoredDocumentAudioPlayer.tsx` hiển thị thông báo bản chưa đầy đủ ở cả nội bộ/public; chỉ phát/transcript phần đã lưu, không gọi provider. Tạo lại giữ bản dở trong lịch sử và không tái sử dụng nó như bản đầy đủ. Đã cập nhật scope, feature, quyết định ADR-033 và handoff.
- Thêm 8 unit cases tại `documentAudioService.test.ts` cho quota/giữ lịch sử/retry/xóa, provider/storage/invalid audio và nguồn/quyền/lease mất hiệu lực; thêm integration case tại `publicDocumentShare.test.ts` cho phát prefix, không có phần tiếp theo, input sai, 401/403/404 và public grant. Toàn bộ lint/typecheck/test (507 unit tests / 59 suites)/test:integration (203 tests / 13 suites)/build PASS; diff check PASS. Parser test có cảnh báo Camelot spawn EPERM dùng fallback như trước.
- Chưa gọi ElevenLabs thật hoặc dùng credit; chưa triển khai API/frontend, commit hoặc push. Record FAILED cũ chưa được tự khôi phục; sửa này áp dụng cho generation mới. Không tự tiếp tục generation hoặc tạo thêm chi phí.

## F03.3 — Bật lại đọc bằng trình duyệt — 2026-11-06

- Tab Âm thanh của tài liệu READY tại User/Admin có Đọc bằng trình duyệt, độc lập với trạng thái/config Audio Version; ưu tiên structured content rồi raw text đã được cấp quyền. Có Đọc/Tạm dừng/Tiếp tục/Dừng, thông báo thiếu text/không hỗ trợ/lỗi và hủy khi rời tab hoặc đổi nội dung. Không xuất file, không thay đổi API/data model/ACL/public share hoặc ElevenLabs.
- File triển khai: `DocumentAudioPlayer.tsx`, `SpeechControls.tsx`, module mới `browserSpeechPlayback.ts`. Thêm 3 unit tests trong `browserSpeechPlayback.test.ts` cho đọc dài tuần tự, dừng/đọc lại với callback cũ, text rỗng và synthesis failure. Các integration test hiện có tiếp tục kiểm tra xác thực/quyền/tài nguyên/lifecycle Audio Version.
- Validation: `npm run lint`, `npm run typecheck`, `npm run test` (499 tests / 59 suites), `npm run test:integration` (202 tests / 13 suites), `npm run build` đều PASS. Parser test có cảnh báo Camelot spawn EPERM và dùng fallback; suite vẫn PASS. Chưa nghiệm thu nghe thực tế trên browser/OS; cần triển khai frontend để bản website đang host nhận thay đổi. Không thêm dependency, không commit/push.

## BUG00004 — Bổ sung XLSX vào bộ lọc Kho tài liệu — 2026-10-27

- Dropdown `Loại tệp` dùng chung cho Admin/User nay hiển thị rõ `Tất cả`, `PDF`, `DOCX`, `XLSX`. Nhãn được khai báo tại catalog contract dùng chung; UI không còn ghép nhãn khó nhận biết `XLS/XLSX`.
- Chọn `XLSX` vẫn gửi cả `XLS` và `XLSX`, chọn `DOCX` vẫn gửi cả `DOC` và `DOCX` để lọc được dữ liệu cũ mà không đổi API hay data model. Bổ sung test hồi quy cho ba nhãn hiển thị; test query bảng tính hiện có tiếp tục xác nhận đủ hai giá trị.
- Validation: `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (496 tests/58 suites); `npm run test:integration` PASS (202 tests/13 suites); `npm run build` PASS. Không thêm dependency và chưa commit/push/deploy.

## F01 — Không để form đăng nhập treo vô hạn — 2026-10-27

- Request đăng nhập phía browser tự hủy sau 50 giây, mở khóa lại nút và hiển thị cảnh báo timeout. Cảnh báo dùng `role=alert`, live region và nhận focus sau submit lỗi; nút submit khai báo `aria-busy` trong lúc chờ.
- Identifier vẫn theo contract username hoặc email; `invalidemail` là username hợp lệ về mặt định dạng nên được gửi xác thực, nhưng request treo đã có điểm kết thúc hữu hạn. Thêm unit test cho response bình thường, request treo/abort và giới hạn timeout.
- Validation: `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (495 tests/58 suites); `npm run test:integration` PASS (202 tests/13 suites); `npm run build` PASS. Không đổi API/data model/dependency và chưa commit/push/deploy.

## Hỏi đáp trong trang nội dung tài liệu — 2026-10-26

- Thêm tab `Hỏi đáp` vào trang chi tiết tài liệu của User và Admin khi tài liệu `READY`. Giao diện dùng lại `QuestionAnswerView` ở chế độ nhúng, bỏ sidebar lịch sử, có câu hỏi gợi ý theo tài liệu, trạng thái đang trả lời/lỗi, citation và hội thoại nhiều lượt.
- Mọi lượt hỏi trong tab luôn gửi `filters.document_ids` với đúng ID tài liệu đang mở, kể cả lượt hỏi tiếp theo trong cùng session. Backend F07 tiếp tục kiểm tra JWT, trạng thái và ACL tại mọi ranh giới; không đổi API/data model/dependency và không mở rộng phạm vi sang tài liệu khác.
- Bổ sung helper dựng request cùng unit test cho workspace không filter, câu hỏi nhúng đầu tiên và follow-up vẫn giữ document scope. CSS bổ sung panel responsive, theme Sáng/Tối và vùng bấm nút gửi 44px theo hướng dẫn UI/UX; màn hình hẹp không tạo cuộn ngang.
- File chính: hai trang `documents/[documentId]`, `QuestionAnswerView.tsx`, `questionAnswerRequest.ts`, styles/theme, unit test và tài liệu F03/F07/CODEBASE_MAP. Giữ nguyên các thay đổi khởi động local và `.gitignore` có sẵn; không commit/push/deploy.
- Validation: `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (492 tests/57 suites); `npm run test:integration` PASS (202 tests/13 suites); `npm run build` PASS; `git diff --check` PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa chạy acceptance trực quan trong phiên đăng nhập thật; build đã render thành công cả hai route chi tiết động.

## Khôi phục lệnh khởi động local đồng thời — 2026-10-26

- Nối lại script root `npm run dev` với `scripts/dev.mjs` để API và Web được khởi động song song; trước đó lệnh dùng `npm run dev --workspaces --if-present`, nên tiến trình watch API chạy vô hạn đã chặn npm chuyển sang Web. Trình điều phối gọi npm CLI qua Node executable thay vì spawn trực tiếp `npm.cmd`, tránh lỗi `spawn EINVAL` trên Node 24/Windows.
- Không thêm dependency, không đổi API/schema/environment. Khi cổng `API_PORT` hoặc `WEB_PORT` đang bị tiến trình khác giữ, service tương ứng vẫn dừng và báo `EADDRINUSE`; cần đóng tiến trình cũ trước khi chạy lại.
- File sửa trong lượt này: `package.json`, `scripts/dev.mjs`, `docs/CURRENT_STATE.md`, `docs/HANDOFF.md`. Giữ thay đổi `.gitignore` có sẵn; không commit/push/deploy.
- Validation: smoke `npm run dev` với cổng thử API 4100/Web 3100 PASS (health API `ok`, Web HTTP 200, Ctrl+C dừng sạch); `npm run lint` PASS; `npm run typecheck` PASS; `npm run test` PASS (489 tests/56 suites); `npm run test:integration` PASS (202 tests/13 suites); `npm run build` PASS; `git diff --check` PASS. Unit còn cảnh báo Camelot fallback có sẵn.

## Rút gọn nhãn chọn thời gian Dashboard — 2026-10-22

- Bỏ chữ gần nhất trong ba option của dropdown thời gian, còn 7 ngày, 30 ngày và 1 năm. Không đổi giá trị query, cách tính khoảng hoặc dòng mô tả Top 10.
- File sửa trong lượt này: apps/web/src/app/admin/metrics/page.tsx, docs/CURRENT_STATE.md. Giữ các thay đổi có sẵn; không đổi API/schema/dependency/vận hành và không thêm test mô phỏng nhãn.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (489 tests/56 suites); npm run test:integration PASS (202 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan vì phiên không có trình duyệt khả dụng. Không commit/push/deploy.

## Đổi icon tải lại thành chữ Làm mới — 2026-10-22

- Dashboard dùng nút chữ Làm mới cạnh bộ chọn thời gian; đang tải hiển thị Đang tải… và disabled. Bỏ import icon không dùng, tăng chiều rộng nút cho nhãn chữ, giữ chiều cao tối thiểu 44px và hành vi tải lại theo khoảng hiện tại.
- File sửa trong lượt này: apps/web/src/app/admin/metrics/page.tsx, apps/web/src/app/styles.css, docs/features/F08-history-feedback.md, docs/CURRENT_STATE.md. Không đổi API/schema/dependency/vận hành; giữ các thay đổi có sẵn, không thêm test mô phỏng markup/CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (489 tests/56 suites); npm run test:integration PASS (202 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan vì phiên không có trình duyệt khả dụng. Không commit/push/deploy.

## Khoảng thời gian Dashboard và vị trí nút làm mới — 2026-10-22

- Chuyển nút icon làm mới sang cạnh bộ chọn thời gian ở góc phải bảng tài liệu được xem nhiều nhất. Có 7 ngày, 30 ngày, 1 năm (365 ngày), mặc định 30; chọn tự tải lại, nút làm mới giữ khoảng hiện tại. Bộ chọn và nút vẫn dùng được sau lỗi tải ban đầu, hỗ trợ theme/bàn phím/vùng bấm 44px.
- GET `/admin/metrics` nhận query days=7|30|365, mặc định 30. API kiểm tra allowlist/field lạ/tham số lặp trước truy vấn và truyền khoảng qua HistoryService tới MongoMetricsRepository. Chỉ lọc số người đọc, số tài liệu được đọc và Top 10; tổng hệ thống/biểu đồ giữ nghĩa cũ. Không đổi schema lưu trữ hoặc dependency/vận hành.
- Hủy request cũ khi đổi khoảng; giữ bố cục thẻ thống kê và không hiển thị dữ liệu của khoảng cũ dưới nhãn mới. Dữ liệu vẫn đếm tài khoản nội bộ khác nhau trên tài liệu hiện READY/chưa xóa; không đo tổng lượt mở hoặc lượt xem ẩn danh.
- File sửa: trang admin/metrics, styles.css, contracts, history/types.ts, HistoryService.ts, Mongo historyRepository.ts, historyRoutes.ts, validation.ts, unit metricsRepository/historyService, integration historyFeedback, OpenAPI, Data Model, F08, SCOPE_DEMO_1, CODEBASE_MAP và CURRENT_STATE. Giữ thay đổi có sẵn, không commit/push/deploy.
- Test thêm cho cửa sổ 7/365 ngày, forwarding khoảng qua service, ba khoảng hợp lệ cùng 401/403, query không hợp lệ/lặp/field lạ; giữ test mặc định 30 ngày, no-store, xếp hạng và lọc trạng thái/xóa.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (489 tests/56 suites); npm run test:integration PASS (202 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS; parse OpenAPI YAML và kiểm tra tham chiếu query/error bằng js-yaml PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan hoặc chạy aggregation trên Atlas thực trong lượt này; unit repository dùng mock, integration dùng in-memory.

## Icon làm mới Dashboard — 2026-10-22

- Thay chữ Làm mới bằng icon reload dùng chung AnimatedIcon, giữ nguyên hành vi tải lại số liệu. Nút 44×44px có aria-label, title và aria-busy; disabled khi đang tải, thông báo tải vẫn nằm trong vùng role=status.
- File sửa trong lượt này: apps/web/src/app/admin/metrics/page.tsx, apps/web/src/app/styles.css, docs/CURRENT_STATE.md. Không đổi API/schema/dependency/vận hành; giữ các thay đổi có sẵn, không thêm test mô phỏng markup/CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (487 tests/56 suites); npm run test:integration PASS (190 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan vì phiên không có trình duyệt khả dụng. Không commit/push/deploy.

## Dashboard quản trị và tài liệu được xem nhiều nhất — 2026-10-22

- Đổi trang Số liệu thành Dashboard, đưa lên đầu menu Admin và giữ URL `/admin/metrics`. Giao diện có sáu thẻ tổng quan, biểu đồ trạng thái/đánh giá bằng tiếng Việt, bảng Top 10 có link chi tiết, trạng thái tải/rỗng/lỗi, làm mới và cuộn bảng trên điện thoại; dùng theme hiện hành.
- Mở rộng GET `/admin/metrics` với `document_readership`: 30 ngày lùi từ server, người đọc khác nhau, số tài liệu được đọc và Top 10 theo số tài khoản xem. Tổng hợp lịch sử mở hiện có; join tài liệu hiện READY/chưa xóa trước thống kê. Không đo tổng lượt mở lặp lại hoặc lượt xem ẩn danh. Endpoint chỉ Admin và no-store; không trả danh tính người đọc, nội dung, ACL hoặc storage key.
- Không đổi schema lưu trữ/dependency/cách vận hành. Cập nhật contracts, OpenAPI, Data Model, phạm vi F08 và Codebase Map theo yêu cầu trực tiếp; không thêm hệ thống phân tích chuyên sâu. Giữ các thay đổi có sẵn trong working tree.
- File chính: apps/web/src/app/admin/metrics/page.tsx, apps/web/src/components/WorkspaceLayout.tsx, apps/web/src/app/styles.css, apps/api/src/domain/history/types.ts, apps/api/src/infrastructure/mongodb/historyRepository.ts, apps/api/src/interfaces/http/historyRoutes.ts, packages/contracts/src/index.ts và tài liệu liên quan.
- Test: thêm metricsRepository.test.ts kiểm tra tổng/empty, DTO tối thiểu, khoảng thời gian và lọc READY/chưa xóa trước xếp hạng/giới hạn; cập nhật fixture HistoryService và integration historyFeedback để kiểm tra DTO, 401/403, query không hợp lệ, no-store, 404 và đọc lại không thay đổi số liệu.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (487 tests/56 suites); npm run test:integration PASS (190 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS. OpenAPI YAML parse PASS bằng js-yaml sẵn có. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan vì browser runtime trong phiên không có trình duyệt khả dụng; chưa chạy aggregation trên MongoDB Atlas thực trong lượt này (repository test dùng mock, integration dùng in-memory). Không commit/push/deploy.

## Chọn tất cả quyền trong popup chia sẻ — 2026-10-22

- Thêm nút Chọn tất cả tại nhóm Quyền của người xem trong popup Người có liên kết. Bật xem/tải bản gốc và bật nghe/tải âm thanh khi có quyền quản lý Audio cùng phiên bản hiện tại READY; giữ các quyền Audio đã được cấp nếu người thao tác không được quản lý Audio.
- Chỉ thay đổi lựa chọn, không tự lưu/tạo link hoặc thay đổi hạn dùng. Nút bị vô hiệu khi đang lưu hoặc mọi quyền khả dụng đã được chọn; không xuất hiện khi chỉ được sao chép link do người khác phát hành. Dùng màu theo theme và vùng bấm tối thiểu 44px.
- File sửa trong lượt này: apps/web/src/components/DocumentShareDialog.tsx, apps/web/src/app/styles.css, docs/features/F03-public-document-share.md, docs/CURRENT_STATE.md. Không đổi API/schema/dependency/vận hành; giữ thay đổi có sẵn. Không thêm test mô phỏng UI cho thao tác chọn checkbox; chạy lại các test phân quyền chia sẻ và Audio hiện có.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan vì browser runtime trong phiên không có trình duyệt khả dụng. Không commit/push/deploy.

## Căn tiêu đề và định dạng trong card tài liệu chia sẻ — 2026-10-22

- Chuyển h1 và định dạng từ header hệ thống xuống hàng đầu card: Chế độ chỉ đọc bên trái, tiêu đề ở giữa, đuôi tệp bên phải. Bỏ nền định dạng, đồng bộ cỡ chữ .78rem/line-height 1.4 và màu chữ theo theme với nhãn chỉ đọc (sáng trong chế độ tối).
- Header hệ thống chỉ giữ thương hiệu và nút Sáng/Tối. Dưới 600px, tiêu đề xuống hàng riêng; nhãn chỉ đọc và đuôi tệp giữ cùng hàng để không tràn trên điện thoại. Giữ nguyên quyền xem/tải và các tab.
- File sửa trong lượt này: apps/web/src/components/PublicDocumentView.tsx, apps/web/src/app/styles.css, apps/web/src/app/color-theme.css, docs/features/F03-public-document-share.md, docs/CURRENT_STATE.md. Không đổi API/schema/dependency/vận hành; không thêm test mô phỏng markup/CSS và giữ các thay đổi có sẵn.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan vì browser runtime trong phiên không có trình duyệt khả dụng. Không commit/push/deploy.

## Nút Sáng/Tối trên trang tài liệu chia sẻ — 2026-10-22

- Thêm ThemeControl vào góc phải header của PublicDocumentView, áp dụng cho cả URL `/s/{shortCode}` và `/public/documents/{shareToken}`; hiển thị khi đang tải hoặc liên kết lỗi, không cần đăng nhập.
- Dùng lại lưu lựa chọn, đồng bộ theme và hỗ trợ bàn phím của component chung. Trên điện thoại nút cùng hàng thương hiệu, tiêu đề xuống hàng riêng; desktop giữ tiêu đề ở giữa. Bản gốc/PDF và trang giấy structured giữ màu nguồn.
- File sửa trong lượt này: apps/web/src/components/PublicDocumentView.tsx, apps/web/src/app/styles.css, docs/features/F03-public-document-share.md, docs/CURRENT_STATE.md. Không đổi API/schema/dependency/vận hành; giữ các thay đổi có sẵn. Dùng bộ test themePreference hiện có, không thêm test mô phỏng markup/CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS (ngoài sandbox để tránh spawn EPERM đã gặp); git diff --check PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan vì browser runtime trong phiên không có trình duyệt khả dụng. Không commit/push/deploy.

## Mở rộng trang chủ theo màn hình — 2026-10-22

- Bỏ giới hạn 1.180px ở header, hero, khu vực tính năng, bảo mật và footer của trang chủ `/`. Nội dung giãn theo màn hình, dùng chung lề responsive 20–48px trên desktop và 14px trên điện thoại.
- Giữ giới hạn độ dài dòng của phần chữ và bố cục chuyển cột trên màn hình nhỏ. Không đổi API/schema/dependency/vận hành; giữ các thay đổi có sẵn trong working tree.
- File sửa: apps/web/src/app/styles.css, docs/CURRENT_STATE.md. Không thêm test mô phỏng CSS cho thay đổi bố cục này.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS (chạy lại ngoài sandbox sau lỗi spawn EPERM); git diff --check PASS. Unit còn cảnh báo Camelot fallback có sẵn. Chưa kiểm tra trực quan: browser runtime không có trình duyệt khả dụng. Không commit/push/deploy.


## Khôi phục khung tóm tắt nội bộ — 2026-10-20

- Làm rõ phạm vi theo người dùng: chỉ bỏ khung lồng nhau của tóm tắt tại trang chia sẻ bên ngoài. Khôi phục viền, nền và padding của khung tóm tắt cùng khung nội dung trong workspace Admin/User bằng selector .workspace; màu dùng biến theme Sáng/Tối.
- Trang chia sẻ công khai giữ bố cục tối giản, nút × ngang tiêu đề và nội dung tận dụng chiều rộng khung. Không thay đổi nút tải trong tab Bản gốc.
- File sửa trong lượt này: apps/web/src/app/styles.css, docs/CURRENT_STATE.md. Giữ các thay đổi trước; không đổi API/schema/dependency/vận hành, không thêm module hoặc test mô phỏng CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa kiểm tra trực quan vì phiên làm việc không có trình duyệt khả dụng. Không commit/push/deploy.

## Chuyển nút tải bản gốc vào tab Bản gốc công khai — 2026-10-20

- Trang chia sẻ bên ngoài bỏ nút tải ở hàng Chế độ chỉ đọc; đặt nút phía trên vùng xem trước, căn phải trong tab Bản gốc, chỉ hiển thị khi allow_download=true.
- Tab Bản gốc mở khi được xem hoặc tải. Trường hợp chỉ cho tải nhưng không cho xem trước, chỉ hiển thị nút tải và thông báo; không mount PublicOriginalDocumentViewer hoặc gọi endpoint /original. Giữ cơ chế kế thừa quyền cho link cũ và kiểm tra quyền tại backend.
- File sửa trong lượt này: apps/web/src/components/PublicDocumentView.tsx, apps/web/src/app/styles.css, docs/features/F03-public-document-share.md, docs/CURRENT_STATE.md. Giữ các thay đổi trước; không đổi API/schema/dependency/vận hành, không thêm module hoặc test mô phỏng markup/CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa kiểm tra trực quan vì phiên làm việc không có trình duyệt khả dụng. Không commit/push/deploy.

## Bỏ khoảng trống bên phải tóm tắt — 2026-10-20

- Bỏ giới hạn max-width:80ch của DocumentAiSummary và nội dung/trạng thái tóm tắt công khai để văn bản dùng hết chiều rộng khả dụng của khung. Giữ xuống dòng chuỗi dài, màu theo theme và nút × cùng hàng tiêu đề; không thay đổi nội dung tóm tắt.
- File sửa trong lượt này: apps/web/src/app/styles.css, docs/CURRENT_STATE.md. Giữ các thay đổi trước; không đổi API/schema/dependency/vận hành, không thêm module hoặc test mô phỏng CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa kiểm tra trực quan vì phiên làm việc không có trình duyệt khả dụng. Không commit/push/deploy.

## Căn nút đóng ngang tiêu đề tóm tắt — 2026-10-20

- Đưa nút × của panel Tóm tắt vào cùng hàng flex với “Tóm tắt bởi AI”, căn phải và giữa theo chiều dọc. Bỏ dòng nút đóng riêng phía trên tóm tắt; giữ vùng bấm 44×44px và nhãn “Đóng tóm tắt”.
- Header tóm tắt công khai chiếm chiều rộng panel; nội dung vẫn giới hạn 80ch để dễ đọc. DocumentAiSummary nhận headingAction tùy chọn; các trang Admin/User không truyền action vẫn dùng giao diện hiện có. Panel Âm thanh giữ vị trí nút đóng hiện tại.
- File sửa trong lượt này: apps/web/src/components/DocumentAiSummary.tsx, apps/web/src/components/PublicDocumentView.tsx, apps/web/src/app/styles.css, docs/CURRENT_STATE.md. Giữ các thay đổi trước; không đổi API/schema/dependency/vận hành hoặc thêm module; không thêm test mô phỏng markup/CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa kiểm tra trực quan vì phiên làm việc không có trình duyệt khả dụng. Không commit/push/deploy.

## Sửa tương phản tóm tắt và nút đóng — 2026-10-20

- Khắc phục phần tóm tắt công khai dùng chữ sáng theo theme Tối nhưng khung public-content-panel vẫn có nền sáng cố định. Khung dùng đồng bộ --ws-surface, --ws-text và --ws-line; giữ bố cục tóm tắt tối giản.
- Nút đóng panel Âm thanh/Tóm tắt chỉ hiển thị icon ×, bỏ chữ “Đóng”, viền và nền mặc định. Giữ vùng bấm 44×44px, focus, hover, aria-label và tooltip.
- File sửa thêm trong lượt này: apps/web/src/components/PublicDocumentView.tsx, apps/web/src/app/styles.css, apps/web/src/app/color-theme.css, docs/CURRENT_STATE.md. Giữ các thay đổi tối giản ở lượt trước; không đổi API/schema/dependency/vận hành, không thêm test mô phỏng CSS.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Kiểm tra tương phản từ token màu: chữ chính/nền panel Tối 14.59:1, Sáng 14.92:1; chữ phụ Tối 7.65:1, Sáng 6.34:1. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa kiểm tra trực quan do phiên làm việc không có trình duyệt khả dụng. Không commit/push/deploy.

## Tối giản giao diện tóm tắt tài liệu — 2026-10-20

- Bỏ hai lớp viền/nền của phần tóm tắt và tiêu đề lặp “Văn bản tóm tắt”; giữ tiêu đề “Tóm tắt bởi AI” cùng nội dung. Dùng khoảng cách, cỡ chữ 16px, giãn dòng và giới hạn chiều rộng thay cho khung lồng nhau; chuỗi dài được xuống dòng.
- Áp dụng chung cho Admin, User và trang chia sẻ công khai. Màu chữ/trạng thái dùng biến theme Sáng/Tối; bỏ các override nền và màu cũ của phần tóm tắt.
- File sửa: apps/web/src/components/DocumentAiSummary.tsx, apps/web/src/app/styles.css, apps/web/src/app/color-theme.css, docs/CURRENT_STATE.md. Không đổi API/schema/dependency/vận hành hoặc thêm module; không thêm test mô phỏng CSS cho thay đổi trình bày.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa nghiệm thu trực quan vì browser runtime không có trình duyệt khả dụng. Không commit/push/deploy.

## Bỏ vùng trống cuối Kho tài liệu — 2026-10-19

- Trang Kho tài liệu không render footer riêng. Bỏ min-height:100% của .document-list-page để vùng danh sách không tự kéo dài thêm dưới nội dung/phân trang; giữ nguyên cụm Trước/Sau theo trang Tài khoản.
- Đồng bộ nền body theo --ws-canvas ở cả Sáng/Tối, tránh lộ nền sáng gốc khi cuộn qua phần cuối workspace. Quy tắc nền body dùng chung vì vùng nền ngoài workspace thuộc body; không thay đổi nền của từng card/trang có khai báo riêng.
- File sửa trong lượt này: apps/web/src/app/styles.css, apps/web/src/app/color-theme.css, docs/CURRENT_STATE.md. Không đổi logic/API/schema/dependency/vận hành, không thêm test mô phỏng CSS. Giữ các thay đổi chưa commit trước đó.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa xác nhận trực quan vì phiên làm việc chưa có trình duyệt khả dụng; không khẳng định đã đối chiếu đúng vùng trắng trên màn hình người dùng. Không commit/push/deploy.

## Phân trang tài liệu dùng giao diện trang tài khoản — 2026-10-19

- Theo yêu cầu làm giống trang Tài khoản, đổi phân trang kho tài liệu Admin/User sang cùng markup nav.user-pagination: thông tin Trang X/Y và tổng kết quả đứng trước nhóm hai nút Trước/Sau. Dùng chung CSS hiện có của trang tài khoản, bỏ class secondary và document-pagination tại hai trang tài liệu.
- Giữ điều kiện disabled khi đang tải/đầu/cuối danh sách, callback chuyển trang và meta kết quả tìm kiếm của User. Không đổi phân trang PDF, API/schema/dependency/vận hành; không thêm module hay test mô phỏng markup/CSS.
- File sửa trong lượt này: apps/web/src/app/admin/documents/page.tsx, apps/web/src/app/documents/page.tsx, docs/CURRENT_STATE.md. Giữ các thay đổi chưa commit từ lượt trước.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa kiểm tra trực quan vì phiên làm việc chưa có trình duyệt khả dụng. Không commit/push/deploy.

## Sửa trực tiếp chữ số trang ở giữa hai nút — 2026-10-19

- Người dùng báo phần số trang vẫn trắng trên nền sáng sau lượt sửa trước. Bổ sung color trực tiếp trên span của các cụm phân trang; bỏ màu sáng cố định tại nguồn .document-pagination trong styles.css. Thanh PDF cũng dùng cặp màu chữ/nền theo theme ngay trong CSS gốc. Không chỉ dựa vào màu kế thừa từ khung ngoài.
- File sửa trong lượt này: apps/web/src/app/styles.css, apps/web/src/app/color-theme.css, docs/CURRENT_STATE.md. Không đổi logic/API/schema/dependency/vận hành; không thêm test mô phỏng CSS. Các thay đổi trước đó được giữ nguyên.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa xác nhận trực quan; browser runtime vẫn không có trình duyệt khả dụng. Đã hỏi URL đang gặp lỗi để phân biệt localhost với bản deploy; bản sửa hiện chỉ nằm trong workspace. Không commit/push/deploy.

## Sửa hiển thị phân trang — 2026-10-19

- Đồng bộ màu chữ, nền, viền và trạng thái hover/disabled của nút chuyển trang theo theme Sáng/Tối; số trang hiện tại/tổng trang dùng màu chữ chính và chữ số có độ rộng cố định. Áp dụng cho danh sách tài liệu, tài khoản, lịch sử hỏi đáp và thanh điều khiển PDF nội bộ/công khai.
- Thanh điều khiển PDF theo màu bề mặt theme và cho phép xuống dòng khi thiếu chiều ngang. Không thay đổi nội dung PDF hay logic chuyển trang.
- File sửa trong lượt này: apps/web/src/app/color-theme.css, docs/CURRENT_STATE.md. Giữ thay đổi dropdown của lượt trước; không đổi API/schema/dependency/vận hành, không thêm test mô phỏng CSS cho thay đổi trình bày.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn; chưa nghiệm thu trực quan vì phiên làm việc không có trình duyệt khả dụng. Không commit/push/deploy.

## Sửa tương phản dropdown — 2026-10-19

- Rà soát select và input có datalist trong workspace Admin/User, form tài liệu/liên kết, bộ lọc, chia sẻ, phản hồi và điều khiển âm thanh, kể cả trang chia sẻ công khai. Bổ sung quy tắc chung để màu chữ/nền/viền và color-scheme theo theme Sáng/Tối; option kế thừa màu của select, ô disabled dùng màu muted rõ chữ.
- Khắc phục input có datalist không khai báo type giữ nền trắng từ CSS gốc nhưng nhận màu chữ sáng của trình duyệt ở theme Tối; select ở bộ lọc tài khoản cũng nhận đủ cặp màu nền/chữ. Ghi đè color-scheme tối cố định của ô thời hạn chia sẻ theo theme. Thanh công cụ StructuredDocumentEditor giữ color-scheme sáng đồng bộ với nền giấy trắng và chữ tối.
- File sửa: apps/web/src/app/color-theme.css, apps/web/src/components/StructuredDocumentEditor.tsx, docs/CURRENT_STATE.md. Không đổi API/schema, module/entry point, dependency hay vận hành; không thêm test mô phỏng CSS cho thay đổi trình bày.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS; git diff --check PASS. Unit vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa nghiệm thu trực quan vì browser runtime không có trình duyệt khả dụng. Không commit/push/deploy.

## Sửa cập nhật họ tên/giới tính NKS — 2026-10-18

- Phát hiện form gửi male/female trong khi NKS API.docx quy định gender 0|1; người dùng xác nhận 0 = Nam, 1 = Nữ. Form đổi sang mã NKS; adapter chuyển male/female từ client cũ sang 0/1 và từ chối mã khác trước outbound request. API validate enum, vẫn bỏ qua chuỗi rỗng như trước.
- Parser giữ gender 0/1 khi NKS trả dạng số; radio nhận cả mã và chuỗi cũ. submitInfo xử lý promise lỗi sau khi đã hiển thị thông báo, tránh unhandled rejection.
- File sửa: apps/api/src/infrastructure/nks/NksAdminAuthProvider.ts, apps/api/src/interfaces/http/validation.ts, apps/web/src/app/profile/page.tsx, apps/api/tests/unit/nksAdminAuthProvider.test.ts, apps/api/tests/integration/auth.test.ts, docs/API_CONTRACT.yaml, docs/CURRENT_STATE.md, docs/HANDOFF.md. Không đổi Data Model, module/entry point, dependency hoặc quyền.
- Test: thêm 5 unit case cho payload họ tên + giới tính, numeric profile 0/1, invalid gender không gọi NKS. Mở rộng integration cho mã mới/chuỗi cũ, dữ liệu không hợp lệ không gọi provider và gửi lại thành công; giữ kiểm thử anonymous/LOCAL conflict hiện có.
- Validation: npm run lint PASS; npm run typecheck PASS; npm run test PASS (484 tests/55 suites); npm run test:integration PASS (189 tests/13 suites); npm run build PASS ngoài sandbox; git diff --check PASS. Unit parser vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa cập nhật thử hồ sơ tài khoản NKS thật; probe token giả xác nhận endpoint vẫn trả HTTP 500 Token is invalid và adapter hiện có xử lý thành 401. Không commit/push/deploy.


## Xóa nhãn ở chân sidebar — 2026-10-18

- Xóa dòng “Truy cập theo phân quyền” và icon khóa đi kèm khỏi WorkspaceLayout dùng chung cho Admin/User theo yêu cầu người dùng.
- File sửa: apps/web/src/components/WorkspaceLayout.tsx và docs/CURRENT_STATE.md. Không đổi hành vi/quyền/API hoặc cách vận hành; không thêm test cho việc xóa nội dung tĩnh.
- Validation: lint PASS; typecheck PASS; unit 479 tests/55 suites PASS; integration 189 tests/13 suites PASS; diff --check PASS. Build PASS ngoài sandbox (trong sandbox bị spawn EPERM). Chưa nghiệm thu trực quan trình duyệt.


## Khôi phục màu xanh dương — 2026-10-18

- Theo yêu cầu người dùng, đổi màu chủ đạo teal/xanh lá về xanh dương cũ: nút #2563eb, hover #1d4ed8; accent tối #60a5fa, sáng #2563eb. Đồng bộ menu chọn, logo, focus, nền điểm nhấn trang chủ/đăng nhập và workspace Admin/User cho cả Sáng/Tối.
- File sửa: apps/web/src/app/workspace-theme.css, apps/web/src/app/color-theme.css, docs/UI_UX_DESIGN.md và docs/CURRENT_STATE.md. Giữ màu trạng thái thành công và biểu tượng XLS. Không đổi bố cục, API/schema, dependency hoặc vận hành; không thêm test mô phỏng CSS, dùng bộ kiểm thử hiện có.
- Validation: lint PASS; typecheck PASS; unit 479 tests/55 suites PASS; integration 189 tests/13 suites PASS; build PASS; diff --check PASS. Cảnh báo Camelot spawn EPERM/fallback có sẵn. Chưa nghiệm thu trực quan trình duyệt; không commit/push/deploy.


## Sáng/Tối — Nút icon và vị trí hiển thị — 2026-10-17

- Theo yêu cầu mới nhất, ThemeControl đổi từ select sang button chỉ có SVG mặt trời/mặt trăng, tooltip, aria-label/aria-pressed, kích thước 44px. Bấm chuyển trực tiếp Sáng/Tối và giữ lưu/đồng bộ preference; mặc định theo OS nếu chưa chọn.
- Chỉ hiển thị ở trang chủ và header WorkspaceLayout (Admin/User). Bỏ import/render trên login và PublicDocumentView; các trang này vẫn kế thừa theme đã lưu. Không thay backend/API/schema/quyền hoặc dependency.
- File sửa lượt này: components/ThemeControl.tsx, app/color-theme.css, app/login/page.tsx, components/PublicDocumentView.tsx trong apps/web/src; docs/CODEBASE_MAP.md, HANDOFF.md, UI_UX_DESIGN.md và CURRENT_STATE.md. Không thêm test mô phỏng markup/CSS; dùng lại các test preference hiện có. Validation: lint PASS; typecheck PASS; unit 479 tests/55 suites PASS; integration 189 tests/13 suites PASS; build PASS ngoài sandbox; diff --check PASS. Unit parser vẫn có cảnh báo Camelot spawn EPERM/fallback có sẵn.
- Chưa nghiệm thu trình duyệt vì Browser không có phiên kết nối từ lượt trước. Không commit/push/deploy; giữ các thay đổi có trước.

## Sáng/Tối — 2026-10-17

- Thêm chọn Giao diện Theo thiết bị/Sáng/Tối tại workspace Admin/User, trang chủ, đăng nhập và header chia sẻ public. Mặc định theo OS; explicit preference lưu localStorage `document.theme`, đồng bộ giữa các tab; system theo dõi thay đổi OS. Script trong head áp dụng trước paint; storage không khả dụng có fallback.
- Module mới: `components/themePreference.ts`, `components/ThemeControl.tsx`, `app/color-theme.css` trong apps/web/src. Root layout và các entry page/header được nối control; màu inline danh mục, upload/chi tiết tài liệu, AccountIdentity, ShareManagementView đổi sang token. Chi tiết quyết định tại UI_UX_DESIGN.md; cập nhật HANDOFF/CODEBASE_MAP. Không đổi API/data model/ACL hoặc dependency.
- Thêm `apps/api/tests/unit/themePreference.test.ts`: 18 ca gồm valid/invalid/missing, explicit override OS, system hai màu, lưu/đổi/xóa/replay, storage bị chặn, script initial paint. Đây là preference phía browser, không có API xác thực/quyền/not-found/conflict mới; các trường hợp bảo mật nghiệp vụ vẫn được bộ integration hiện có kiểm tra.
- Validation: lint PASS; typecheck PASS; unit 479 tests/55 suites PASS; integration 189 tests/13 suites PASS; build PASS ngoài sandbox sau lỗi Next.js spawn EPERM trong sandbox; CSS parse và các cặp màu chính >=4.5:1 PASS. Unit parser còn cảnh báo Camelot spawn EPERM/fallback có sẵn.
- Browser runtime vẫn không có browser khả dụng: chưa xác nhận hình ảnh, tương tác thật và không chớp màu trên thiết bị. Cần nghiệm thu theo checklist HANDOFF/UI_UX_DESIGN. Không commit/push/deploy, giữ thay đổi trước lượt này.

## UI/UX — Giao diện chung bằng UI UX Pro Max — 2026-10-17

- Đã cài skill `nextlevelbuilder/ui-ux-pro-max-skill` vào skills cá nhân và áp dụng thiết kế Minimalism/enterprise navy–teal cho shell Admin/User. Phạm vi sub-feature: navigation/header, thẻ, bảng, bộ lọc, modal và đồng bộ màu trang chủ/đăng nhập; không thay API/schema/nghiệp vụ.
- Thêm WorkspaceLayout dùng chung; mobile có disclosure menu, aria-current, skip link, focus rõ và reduced motion. Tiêu đề thẻ hiển thị hai dòng, nút icon shell có vùng bấm 44px. Tách inline CSS sang stylesheet, vô hiệu quy tắc shell cũ riêng của Hồ sơ/Hỏi đáp khi dùng workspace mới.
- File mã nguồn: app/layout.tsx, app/styles.css, app/workspace.css, app/workspace-theme.css, components/WorkspaceLayout.tsx, components/AdminLayout.tsx, components/UserLayout.tsx (dưới apps/web/src). Tài liệu: UI_UX_DESIGN.md, CODEBASE_MAP.md, HANDOFF.md và CURRENT_STATE.md.
- Không thêm test mô phỏng CSS cho thay đổi giao diện; chạy bộ kiểm thử nghiệp vụ hiện có, bao gồm hợp lệ/invalid/401/403/404/409 và replay. Lint PASS; typecheck PASS; unit 461 tests/54 suites PASS; integration 189 tests/13 suites PASS; build PASS. Unit parser có cảnh báo Camelot spawn EPERM và dùng fallback đã có sẵn.
- Browser runtime trả không có browser khả dụng, chưa nghiệm thu ảnh/thao tác thực tế desktop/mobile. Danh sách nghiệm thu còn lại tại UI_UX_DESIGN.md. Không thêm dependency, commit/push/deploy; giữ nguyên thay đổi .gitignore có trước lượt này.

## F07 — Tắt đọc TTS ở trang hỏi đáp — 2026-10-10

- Theo yêu cầu người dùng, bỏ import và cả hai vị trí render SpeechControls trong QuestionAnswerView: câu trả lời mới và câu trả lời lịch sử, áp dụng USER/ADMIN. Không thêm dependency hoặc đổi API/data model.
- Không thêm test mới cho thay đổi UI đơn giản; kiểm tra không còn SpeechControls trong component, lint/typecheck và bộ hiện có: 461 unit/54 suites, 189 integration/13 suites PASS. Build contracts/API/Web và diff --check PASS. Chưa kiểm tra trực quan bằng Browser; chưa deploy/commit/push.

## F07 — Rà soát toàn luồng hỏi đáp — 2026-10-10

- Sửa routing danh mục/metadata/nội dung, lọc theo tên/mã/phòng ban/người đăng, định dạng/phiên bản, “do tôi đăng”/“phòng ban của tôi”, câu hỗn hợp, so sánh và tham chiếu tài liệu ở lượt trước. Chấp nhận JSON NO_CONTEXT tối thiểu của Gemini; từ chối mọi citation key không hợp lệ; không gửi candidate ngoài tập quyền vào model.
- Hỏi tiếp từ lịch sử dùng context_chat_id cùng owner/session và chưa hết hạn. Kiểm tra mọi nguồn context, lưu answer_document_ids nội bộ; lịch sử cũ tái dựng nguồn bằng metadata chunk, không đủ nguồn/mất quyền thì ẩn answer. Sửa UI chọn phiên, chặn thao tác chồng nhau và Enter IME; giữ khoảng cách ô nguồn từ lượt trước. Các sửa F08/repository/UI phục vụ trực tiếp tính đúng và quyền của hỏi đáp.
- Lint, typecheck, unit 461 tests/54 suites, integration 189 tests/13 suites, build contracts/API/Web và diff --check PASS trên mã cuối. Thêm 43 unit/46 integration so với đầu lượt; riêng integration hỏi đáp 63 cases. Build ngoài sandbox theo quyền đã cấp; không thêm dependency.
- Live read-only MongoDB/Atlas: 10/10 PASS. Lần Gemini trước 14/14 tổng ca PASS; sau build cuối kiểm tra lại gặp HTTP 429, 5 ca Gemini cuối chưa xác nhận lại (gồm so sánh mới bổ sung). Không ghi database hoặc gửi tài liệu thật vào LLM. Chưa tuyên bố accuracy corpus thật vì 16 câu demo UNVERIFIED; chưa browser/load/p95, chưa deploy/commit/push.
- Bàn giao chi tiết: [QA_AUDIT_2026-10-10.md](QA_AUDIT_2026-10-10.md). Cập nhật F07/F08, SCOPE, API_CONTRACT, DATA_MODEL, CODEBASE_MAP, HANDOFF; context_chat_id optional và provenance internal không cần index/migration mới. Deploy API trước/đồng thời Web.

## F07 — Sửa đếm loại tài liệu của hệ thống — 2026-10-10

- Phản hồi người dùng cho thấy “có bao nhiêu loại tài liệu” và câu đính chính “ý của tôi là hệ thống này có bao nhiêu loại tài liệu” bị trả số documents. Thêm nhánh đọc categories trước truy vấn documents; tính cả loại chưa có tài liệu và chạy được khi không có tài liệu. USER chỉ ACTIVE như API categories; ADMIN thấy toàn bộ, trả rõ số đang/ngừng hoạt động. Liệt kê loại dùng cùng nguồn. Câu hỏi số tài liệu thuộc loại X giữ luồng đếm tài liệu theo ACL.
- Sửa `metadataQuestions.ts`, `RagService.ts`, unit/integration RAG; cập nhật SCOPE, F07, OpenAPI (không trả total_documents cho số loại), DATA_MODEL (không đổi schema), CODEBASE_MAP và HANDOFF. Giữ các thay đổi chưa commit của lượt trước.
- Thêm 7 unit cases và 2 integration cases với câu thực tế, loại chưa dùng, danh mục rỗng, không có documents, gửi lại câu hỏi, User/Admin, loại INACTIVE, authentication và invalid filter; xác nhận không gọi retrieval/embedding/LLM cho danh mục loại. Lint, typecheck, unit 418 tests/51 suites, integration 143 tests/13 suites, build và diff --check PASS. Build ngoài sandbox theo quyền đã cấp. Chưa nghiệm thu database thật/trình duyệt, chưa deploy hoặc commit/push.

## F07 — Ưu tiên metadata database trong hỏi đáp — 2026-10-10

- Trả trực tiếp loại tài liệu, phòng ban và người đăng bằng quan hệ category/department/created_by của tài liệu READY được phép xem, trước catalog cũ và RAG nội dung. Hỗ trợ tên/mã, filters, câu hỏi nhiều trường, liệt kê/đếm theo metadata và các giá trị hiện có trong tài liệu được xem. Metadata thiếu báo rõ; không gọi embedding/LLM hoặc đoán. Câu hỏi nội dung vẫn dùng RAG.
- Thêm `metadataQuestions.ts`, nối masterData/users trong `app.ts`, mở rộng projection và kiểu nội bộ SearchDocument, kiểm tra lại ACL trước trả answer/document links. Không thêm dependency, biến môi trường, schema lưu trữ hoặc yêu cầu reindex. Lịch sử chỉ lưu thông báo chung.
- Bổ sung 6 unit cases và 2 integration cases (nhiều câu hỏi/assertion), gồm hợp lệ, không dấu, nhiều trường, metadata thiếu, thu hồi quyền, luồng RAG nội dung, validation, chưa xác thực, tài liệu ngoài quyền/không tồn tại và gửi lại câu hỏi đọc dữ liệu.
- Lint, typecheck, unit 411 tests/51 suites, integration 141 tests/13 suites, build và diff --check PASS. Build chạy ngoài sandbox theo quyền đã cấp; cảnh báo Camelot fallback có sẵn trong unit. Cập nhật SCOPE, F07, OpenAPI, DATA_MODEL (ghi chú không đổi schema), CODEBASE_MAP và HANDOFF. Chưa thử database thật hoặc trình duyệt; nhận diện dựa trên mẫu tiếng Việt, không tự tham chiếu tài liệu của lượt trước. Chưa commit/push. Giữ thay đổi khoảng cách nguồn từ lượt trước.

## F07 — Khoảng cách các ô nguồn trích dẫn — 2026-10-10

- Thêm margin-top 12px trực tiếp cho từng ô nguồn trong Hỏi đáp, gồm câu trả lời mới và lịch sử, để các ô không dính sát nhau và cách dòng mở nguồn. Bỏ grid/gap trên details vì nội dung thu gọn không nhận khoảng cách như mong muốn.
- Sửa `apps/web/src/app/styles.css`; không thêm test cho chỉnh CSS đơn giản, dùng bộ kiểm thử hiện có. Lint, typecheck, unit (405 tests/51 suites), integration (139 tests/13 suites), build và diff --check PASS. Build chạy lại ngoài sandbox sau lỗi spawn EPERM. Chưa kiểm tra trực quan trong Browser; chưa commit/push.

## F03.2 — Hover nút Đóng chỉ đổi màu viền — 2026-10-08

- Nút Đóng dùng chung cho panel Âm thanh/Tóm tắt chỉ đổi viền sang xanh khi hover; giữ nền #f8fafc và chữ/icon #334155. Selector hover đủ ưu tiên để ghi đè nền xanh của button toàn cục.
- Chỉ sửa `apps/web/src/app/styles.css` và CURRENT_STATE. Không thêm test cho chỉnh CSS; dùng bộ kiểm thử có sẵn. Lint PASS; typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS; diff --check PASS. Chưa kiểm tra trực quan bằng Browser. Chưa commit/push.

## F03.2 — Đồng bộ thương hiệu trang chia sẻ với trang chủ — 2026-10-08

- Bỏ dòng mô tả/câu mặc định Tài liệu được chia sẻ ở chế độ chỉ đọc khỏi header card; mô tả vẫn có trong tab Thông tin. Thương hiệu Hệ thống Tài liệu dùng chung lớp landing-brand, font/size/weight/khung icon và AnimatedIcon document động 22px như trang chủ; chữ màu tối trên nền sáng. Hover/focus và reduced motion dùng cơ chế có sẵn.
- Sửa `apps/web/src/components/PublicDocumentView.tsx`, `apps/web/src/app/styles.css`; cập nhật đặc tả F03.2, CURRENT_STATE và ghi chú phạm vi icon động trong CODEBASE_MAP, HANDOFF, README asset để thay quy tắc cũ chỉ trang chủ dùng icon động. Không thêm module/dependency hoặc đổi API/schema.
- Không thêm test cho chỉnh hiển thị; lint PASS, typecheck PASS, unit 405 tests/51 suites PASS, integration 139 tests/13 suites PASS, build PASS, diff --check PASS. Chưa kiểm tra trực quan bằng Browser; cảnh báo Camelot fallback có sẵn không chặn unit. Chưa commit/push.

## F03.2 — Căn giữa tiêu đề và chuyển nút tải lên hàng chỉ đọc — 2026-10-08

- Theo yêu cầu tiếp theo, nhóm loại tệp và tiêu đề căn giữa header; loại tệp đứng ngay trước tiêu đề. Nút Tải bản gốc chuyển lên bên phải cùng hàng với Chế độ chỉ đọc, tiếp tục phụ thuộc allow_download. Trên màn hình hẹp, nhóm loại tệp/tiêu đề xuống hàng riêng và vẫn căn giữa.
- Sửa `apps/web/src/components/PublicDocumentView.tsx`, `apps/web/src/app/styles.css`, cập nhật `docs/features/F03-public-document-share.md` và CURRENT_STATE. Không thêm dependency/module hoặc đổi API/schema/cách vận hành; giữ các thay đổi có sẵn.
- Không thêm test cho chỉnh bố cục; lint PASS, typecheck PASS, unit 405 tests/51 suites PASS, integration 139 tests/13 suites PASS, build PASS và diff --check PASS. Chưa kiểm tra trực quan bằng Browser. Cảnh báo Camelot fallback có sẵn không chặn unit. Chưa commit/push.

## F03.2 — Sắp xếp header trang tài liệu chia sẻ — 2026-10-08

- Chuyển tiêu đề tài liệu lên header ngang với Hệ thống Tài liệu; chuyển nhãn Chế độ chỉ đọc về vị trí tiêu đề cũ trong card. Nút Tải bản gốc nằm bên phải hàng tab Thông tin/Nội dung/Bản gốc và tiếp tục chỉ hiện khi allow_download=true. Màn hình hẹp cho tiêu đề xuống dòng và cuộn hàng tab ngang.
- Sửa `apps/web/src/components/PublicDocumentView.tsx`, `apps/web/src/app/styles.css` và `docs/features/F03-public-document-share.md`; cập nhật CURRENT_STATE. Không thêm module/dependency hoặc đổi API/schema/cách vận hành. Giữ các thay đổi có sẵn trong working tree.
- Không thêm test cho chỉnh bố cục; dùng bộ kiểm thử hiện có. Lint PASS; typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS; diff --check PASS. Chưa kiểm tra trực quan bằng Browser. Cảnh báo Camelot fallback có sẵn trong unit không chặn kiểm thử. Chưa commit/push.

## Giao diện — Dùng SVG thông thường ngoài trang chủ — 2026-10-07

- Theo yêu cầu mới nhất, icon mặc định trong `AnimatedIcon.tsx` dùng SVG nét đơn với currentColor, thay bộ PNG Flaticon trên mọi trang ngoài trang chủ và thành phần dùng chung. Đủ 30 loại icon hiện có; giữ kích thước, hướng mũi tên, gạch chéo ẩn mật khẩu, nhãn truy cập và trạng thái disabled/bookmark. SVG không có nền trắng của ảnh. Chỉ trang chủ vẫn dùng PNG/GIF qua prop animated theo yêu cầu trước.
- Sửa `apps/web/src/components/AnimatedIcon.tsx`, `apps/web/src/app/styles.css`; cập nhật CODEBASE_MAP, HANDOFF, README asset và CURRENT_STATE. Không thêm module/dependency/API/schema. Không thêm test cho đổi hình icon; chạy bộ kiểm thử hiện có.
- Lint PASS; typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS; diff --check PASS. Chưa kiểm tra trực quan bằng Browser do không có kết nối khả dụng. Chưa commit/push.

## F03.2 — Gộp tab trang chia sẻ công khai — 2026-10-07

- Trang `/s/{shareToken}` và `/public/documents/{shareToken}` dùng ba tab Thông tin, Nội dung, Bản gốc. Danh sách liên kết nằm dưới mô tả trong Thông tin; vẫn giữ thông báo chung/đăng nhập cho target private. Nội dung có nút Âm thanh/Tóm tắt mở panel phía trên văn bản, mặc định đóng; mở một panel tại một thời điểm, bấm lại hoặc Đóng để ẩn, rời tab Nội dung đóng panel. Audio vẫn dùng player có sẵn và chỉ hiện khi allow_audio cùng audio READY; tóm tắt DISABLED không có nút.
- Sửa `apps/web/src/components/PublicDocumentView.tsx`, `apps/web/src/app/styles.css`, cập nhật `docs/features/F03-public-document-share.md` và CURRENT_STATE. Không thay API/schema/quyền/dependency/cách vận hành; các icon tiếp tục dùng dạng tĩnh. Không thêm module hoặc entry point.
- Không thêm test cho chỉnh bố cục; dùng các test public-share hiện có để kiểm tra validation/auth/ACL/not-found/expired/revoked/grants/idempotency. Lint PASS; typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS; diff --check PASS. Chưa nghiệm thu trực quan và thao tác panel bằng Browser do không có kết nối khả dụng. Chưa commit/push.

## Giao diện — Chỉ trang chủ dùng icon động — 2026-10-07

- `AnimatedIcon` mặc định hiển thị PNG tĩnh và không đăng ký listener animation; chỉ `apps/web/src/app/page.tsx` truyền `animated` để giữ GIF khi hover/focus. Toàn bộ trang khác, menu và thành phần dùng chung dùng icon tĩnh. Giữ hướng icon, kích thước, trạng thái disabled/bookmark và fallback; trang chủ tiếp tục tôn trọng reduced motion.
- Sửa `apps/web/src/components/AnimatedIcon.tsx`, `apps/web/src/app/page.tsx`; cập nhật README asset, CODEBASE_MAP và HANDOFF. Không thêm dependency/API/schema hoặc module. Không thêm test cho thay đổi hiển thị này; kiểm tra chỉ trang chủ bật `animated`, chạy bộ kiểm thử hiện có.
- Lint PASS; typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS sau khi chạy lại ngoài sandbox vì spawn EPERM; diff --check PASS. Chưa kiểm tra trực quan do Browser chưa có kết nối khả dụng. Chưa commit/push.

## F01 — Lời chào và chuyển tài khoản tại trang đăng nhập — 2026-10-07

- `/login` hiện avatar, “Xin chào” và tên tài khoản đã ghi nhớ gần nhất; ẩn ô identifier khi dùng tài khoản đã lưu, không hiển thị email. Icon hai mũi tên tĩnh mở danh sách tài khoản đã lưu và lựa chọn “Đăng nhập bằng tài khoản khác”; đã khôi phục icon cũ theo yêu cầu mới nhất. Chọn tài khoản khác mở lại ô username/email; đổi/xóa tài khoản đang chọn xóa mật khẩu, tắt hiện mật khẩu và chuyển focus tới ô phù hợp.
- Sửa `apps/web/src/app/login/page.tsx` và cập nhật `docs/features/F01-auth.md`, tài liệu trạng thái này. Giữ cơ chế ghi nhớ tùy chọn hiện có; vẫn yêu cầu mật khẩu để xác thực. Không thay API/schema/dependency/cách vận hành.
- Không thêm test cho chỉnh giao diện này; chạy bộ kiểm thử auth/navigation và toàn bộ quality gates hiện có. Lint PASS; typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS. Browser không có kết nối khả dụng nên chưa kiểm tra trực quan và tương tác thực tế. Cảnh báo Camelot fallback có sẵn trong unit; không chặn kiểm thử. Chưa commit/push.

## Giao diện — Bỏ dòng ghi nguồn icon — 2026-10-06

- Bỏ dòng Animated icons designed by Freepik / Magnific from Flaticon khỏi root layout và CSS liên quan theo yêu cầu người dùng; cập nhật CODEBASE_MAP/HANDOFF/README asset cho đúng trạng thái. Catalog nguồn và giấy phép vẫn lưu cùng asset.
- Lint, typecheck, unit (405 tests/51 suites), integration (139 tests/13 suites), build và diff --check PASS. HTML production đã kiểm tra không còn dòng attribution; không thêm test cho thao tác xóa nội dung tĩnh. Đã thông báo yêu cầu ghi nguồn của giấy phép miễn phí; chưa xác minh giấy phép cho phép bỏ attribution khi triển khai. Chưa commit/push.

## Giao diện — Animated icons Flaticon — 2026-10-06

- Thay icon SVG/ký tự ở trang chủ, menu Admin/User, đăng nhập, tài liệu, chia sẻ, hỏi đáp, profile và Audio bằng component `AnimatedIcon` và asset Flaticon local. Giữ nhãn, quyền, trạng thái button và metadata loại tệp.
- PNG khi nghỉ; GIF chỉ tải lúc hover/focus, tôn trọng reduced motion, fallback PNG khi GIF lỗi. Không thêm dependency, API hoặc schema. Ghi nguồn tác giả hiển thị trong root layout; cập nhật CODEBASE_MAP/HANDOFF và catalog nguồn/giấy phép trong public/icons/flaticon.
- 30 bộ GIF/PNG được kiểm tra định dạng và nhiều frame, thu nhỏ 96×96 giữ timing; tổng GIF giảm từ 23,2 MB xuống 3,3 MB. Runtime chỉnh các page/layout/toolbar dùng icon, root layout và styles; không đổi backend. Không thêm test mới cho thay icon; chạy bộ kiểm thử hiện có.
- Lint không warning, typecheck, unit (405 tests/51 suites), integration (139 tests/13 suites), build và diff --check PASS. Build chạy ngoài sandbox theo quyền đã cấp; cảnh báo Camelot/fallback đã có trong unit. Browser không có phiên khả dụng; đã xem contact sheet từng asset, chưa nghiệm thu toàn trang trực quan. Chưa commit/push.

## F01 — Bỏ footer trang chủ — 2026-10-06

- Xóa phần cuối trang `/` gồm tên Hệ thống Tài liệu, mô tả Kho tri thức nội bộ dành cho doanh nghiệp và liên kết Đăng nhập theo yêu cầu người dùng.
- Chỉnh `apps/web/src/app/page.tsx`; không đổi API, mô hình dữ liệu hoặc dependency. Không thêm test cho thao tác xóa nội dung tĩnh; dùng bộ kiểm thử hiện có.
- Lint, typecheck, unit (405 tests), integration (139 tests), build và diff --check đều PASS. Build chạy lại ngoài sandbox vì spawn EPERM; cảnh báo Camelot/fallback đã có trong unit. Chưa kiểm tra trực quan bằng trình duyệt; chưa commit/push.

## F03.3 — Catalogue nhiều giọng Piper — 2026-10-06

- Thêm cấu hình PIPER_VOICES JSON cho các model/giọng bổ sung, hỗ trợ speakerId trong model nhiều người đọc. Validate id/name/path/JSON/duplicate/speaker và phạm vi num_speakers; provider chọn model/speaker theo voice_id đã allowlist. API chỉ trả id/name. Model identity hash catalogue để generation cache không dùng nhầm cấu hình.
- Giữ Audio Version lưu file, quản lý/chia sẻ ADMIN và player hiện tại. Dropdown có sẵn nhận catalogue backend; không đổi API/schema/database/dependency. Thay `PiperSpeechProvider.ts`, `config/env.ts`, `app.ts`, `.env.example`, hai file test provider/env và docs feature/HANDOFF/CURRENT_STATE.
- Đang chờ người dùng xác nhận demo hay thương mại trước khi tải/bật giọng khác: VIVOS model card ghi phi thương mại, 25hours_single ghi Unknown. VAIS1000 hiện tại vẫn hoạt động; chưa có giọng mới được kích hoạt trong local .env. Catalogue Piper đã kiểm tra cùng bộ kiểm thử provider đa engine hiện hành.

## F03.3 — Audio Version bằng engine nội bộ — 2026-10-06

- Người dùng làm rõ Audio Version là phiên bản đi kèm tài liệu do người quản lý tạo/quản lý/quyết định chia sẻ; thay thế luồng browser-only vừa triển khai. Khôi phục nút Tạo phiên bản/Tạo lại/Retry/Xóa, status poll và player file đã lưu. ADMIN là role quản lý hiện tại, USER chỉ nghe ACL.
- Production dùng Piper native/model trên host API thay ElevenLabs, không thêm npm dependency hoặc API/database khác. Nguồn canonical, private playlist, Mongo metadata, lease/CAS/revision/hash giữ nguyên. WAV duration đo thật; provider không bịa alignment từng từ. Direct speech route không được đăng ký với Piper production.
- Chỉ ADMIN thay đổi grant Audio, kể cả link do USER tạo; USER giữ nguyên grant khi sửa cài đặt khác. Share nghe/tải riêng chỉ được bật khi Audio hiện tại READY; public chỉ phát/download file và không gọi TTS engine. Giữ bố cục navy, footer Lưu cài đặt/Ngừng chia sẻ/Đóng và khung Liên kết đã chỉnh.
- Runtime chỉnh: API `app.ts`, `config/env.ts`, `SpeechProvider.ts`, `DocumentAudioService.ts`, `PublicDocumentShareService.ts`, thêm `infrastructure/piper/PiperSpeechProvider.ts`; Web `DocumentAudioPlayer.tsx`, `DocumentShareDialog.tsx`, `PublicDocumentAudioPlayer.tsx`, `PublicDocumentView.tsx`. Xóa controller/test browser-only không còn dùng; chat SpeechControls độc lập giữ nguyên. Cập nhật `.env.example`, scope/features/ADR-028/contracts/data/architecture/security/map/handoff/kế hoạch.
- Cài local Piper 2023.11.14-2 và model vi_VN-vais1000-medium trong `var/tts` (gitignored); cập nhật riêng nhóm TTS/Piper của `.env`, giữ biến khác. Host production cần cài binary/model riêng và restart API theo HANDOFF. Model có nguồn/license/attribution kèm MODEL_CARD.
- Test thêm: 6 provider tests (WAV duration/cleanup, stdin injection, model/voice missing, malformed/oversize, timeout, spawn error), 1 service test duration không alignment, 1 integration case chỉ Admin thay đổi grant Audio trên link USER; cập nhật env và integration audio share. Piper thật đã xuất WAV câu thử 4.660861678 giây/205588 bytes tại `var/tts/audio-version-smoke.wav`; sandbox chặn native spawn nên smoke chạy bằng command được duyệt.
- Kết quả cuối: lint PASS, typecheck PASS, unit 363 tests/50 suites PASS, integration 136 tests/13 suites PASS, build PASS; OpenAPI YAML/378 refs và diff --check PASS. Chưa nghiệm thu UI/nghe trong Browser (không có phiên runtime), chưa chạy pipeline Atlas/private storage thật. Camelot EPERM/fallback trong unit là cảnh báo đã có. Chưa commit/push hoặc deploy host ngoài local.

## F03.3 — Trở lại giọng đọc trình duyệt — 2026-10-06

Mục này là lịch sử, đã được thay thế bởi Audio Version/ADR-028 ở trên sau khi người dùng xác nhận lại yêu cầu.

- Theo yêu cầu mới, DocumentAudioPlayer dùng Web Speech API, không fetch ElevenLabs/speech/audio generation. Public dùng cùng player theo allow_audio, không cần file READY. Giữ giao diện navy, chọn giọng, pause/resume/stop, loop, speed/volume, transcript/click-to-read; duration/±5s là ước tính theo nội dung.
- BrowserSpeechController chia utterance ngắn và fencing callback để stop/seek/unmount không tiếp tục phiên cũ. Backend default không khởi tạo provider, TTS_ENABLED cũ không bật lại ElevenLabs. Không tạo/lưu/xuất file Audio mới hoặc thêm dependency; dữ liệu/API Audio legacy giữ tương thích.
- Popup cấp nghe browser mà không kiểm tra stored Audio, bỏ tải Audio mới. Grant tải file legacy vẫn cần allow_audio và Audio hiện tại READY. JWT/ACL, quản lý share, READY/expiry/revoke giữ nguyên.
- File runtime chỉnh: `DocumentAudioPlayer.tsx`, `PublicDocumentAudioPlayer.tsx`, `browserSpeech.ts` (mới), `PublicDocumentView.tsx`, `DocumentShareDialog.tsx`, API `app.ts`, `config/env.ts`, `PublicDocumentShareService.ts`, `.env.example`. Cập nhật scope, feature Audio/share, ADR-027, OpenAPI, data model, kiến trúc, bảo mật, CODEBASE_MAP, HANDOFF và kế hoạch ban đầu để ghi nhận yêu cầu thay thế.
- Test thêm: `browserSpeech.test.ts` (5 lifecycle cases); integration public share (1 case nghe không có file/provider, auth, validation, ACL/owner, idempotency, tắt grant/revoke); điều chỉnh test env và grant legacy. Browser không có phiên khả dụng nên chưa nghe thật trên thiết bị. Giọng local/online phụ thuộc browser/OS; không cam kết offline.
- Kiểm tra cuối: lint PASS, typecheck PASS, unit 360 tests/50 suites PASS, integration 135 tests/13 suites PASS, build PASS, OpenAPI parse/378 local refs PASS và git diff --check PASS. Browser runtime vẫn trả danh sách rỗng nên chưa nghiệm thu nghe thật. Cảnh báo Camelot EPERM/fallback trong unit là cảnh báo đã có. Chưa commit/push.

## F03.3 — Footer popup và khung tài liệu liên kết — 2026-10-06

- Đưa nút Lưu cài đặt/Tạo liên kết xuống footer cùng Ngừng chia sẻ và Đóng, giữ kiểm tra quyền quản lý hiện tại.
- Tab Liên kết trên trang public có khoảng cách nội dung, tiêu đề và danh sách thẻ đồng bộ. Trạng thái chưa có liên kết nằm trong khung riêng; thẻ yêu cầu đăng nhập dùng nút phù hợp nền sáng và không hiển thị metadata ngoài quyền.
- Chỉnh `DocumentShareDialog.tsx`, `PublicDocumentView.tsx`, `styles.css` và tài liệu này; không đổi API, thêm dependency hoặc test mới cho thay đổi bố cục. Lint, typecheck, unit (355 tests), integration (134 tests), build và diff --check đều PASS. Chưa kiểm tra trực quan trên browser; cảnh báo Camelot EPERM/fallback đã có vẫn xuất hiện trong unit test.

## F03.3 — Chỉnh giao diện Audio và chia sẻ — 2026-10-06

- Khôi phục player navy và toolbar như giao diện cũ; thêm âm lượng/tắt tiếng, giữ phát file Audio đã lưu. Bản ghi mở bằng nút trên toolbar; phần quản lý Audio nằm dưới player và thu gọn khi đã sẵn sàng.
- Popup chia sẻ có thẻ chọn đối tượng, nhóm quyền, hàng liên kết/sao chép riêng và khung xem trước mở trang công khai. Nút tải bản gốc trên trang public và tải từng phần Audio có biểu tượng, màu và trạng thái focus đồng bộ; vẫn hiển thị theo grant hiện tại.
- File chỉnh: `DocumentAudioPlayer.tsx`, `StoredDocumentAudioPlayer.tsx`, `DocumentShareDialog.tsx`, `PublicDocumentView.tsx`, `styles.css` và tài liệu này. Không đổi API/data model hoặc thêm dependency; dùng bộ test hiện có cho thay đổi giao diện.
- Kiểm tra: lint PASS, typecheck PASS, unit 355 tests/49 suites PASS, integration 134 tests/13 suites PASS, build PASS; git diff --check PASS. Browser runtime vẫn trả danh sách rỗng, chưa xác nhận bằng ảnh chụp giao diện thực tế. Cảnh báo Camelot EPERM/fallback trong unit test là cảnh báo đã có.

## F03.3 — Phiên bản Audio được lưu và Public Share — 2026-10-06

- Đã triển khai DocumentAudio/Mongo repository/private storage playlist, revision/source hash, PENDING/PROCESSING/READY/FAILED, generation lease/CAS, retry/regenerate/delete. Public không phát Web Speech; Play chỉ đọc file đã lưu, không gọi provider.
- Admin quản lý Audio ở tab tài liệu. USER chỉ nghe theo ACL. Player có play/pause/stop, seek xuyên playlist, ±5s, replay/loop, speed, transcript click-to-seek và highlight theo section. Admin chọn voice trước generation; người đọc không cấu hình lại source voice.
- Modal share có grant nghe/tải Audio, xem/tải bản gốc riêng; Admin list hiển thị Audio allowed. Public có tab Liên kết và metadata danh mục; PDF/Office original view dùng grant xem riêng. USER mất ACL không còn thấy metadata share mình từng tạo trong list.
- Đã thêm tests service/repository/seek helper, mở rộng integration public share/audio và test lifecycle xóa document; cập nhật API/Data Model/feature/ADR/HANDOFF/CODEBASE_MAP/SECURITY.
- Không thêm dependency, không đổi RAG hay user roles. Chưa commit/push. Working tree đã có nhiều thay đổi public/share trước lượt này, được giữ lại.
- Nghiệm thu browser chưa xác nhận: Browser runtime trả danh sách rỗng. Chưa gọi ElevenLabs/Atlas/private storage thật; test dùng provider/storage fixture và Mongo adapter assertions. Audio tóm tắt, generate chọn một số phần, timing từng từ/xuyên tab không được triển khai ở vòng này. Không bổ sung target_element_id vì quy tắc chỉ liên kết toàn tài liệu.
- Kết quả cuối: `npm run lint` PASS (không warning mới); `npm run typecheck` PASS; `npm run test` PASS (355 tests/49 suites); `npm run test:integration` PASS (134 tests/13 suites); `npm run build` PASS. OpenAPI YAML parse và mọi local $ref resolve PASS; git diff --check PASS. Unit extractor có cảnh báo Camelot spawn EPERM và dùng fallback đã có, không liên quan Audio.
- Test mới: `documentAudioService.test.ts` (9 trường hợp generation/playback/cache/revision/failure/retry/lease/cleanup/parent-delete lock), `documentAudioRepository.test.ts` (2 trường hợp BSON/unique index và generation fencing), `audioPlayback.test.ts` (seek boundaries). Mở rộng `documentService.test.ts` (1 trường hợp cleanup trước xóa) và `publicDocumentShare.test.ts` (5 trường hợp audio API/grants/ACL và bản gốc/Office conversion).

## F01 — Làm mới trang vào hệ thống — 2026-10-05

- Trang giới thiệu `/` dùng tên trung tính `Hệ thống Tài liệu` và biểu tượng tài liệu, bỏ thương hiệu NKS khỏi header, nội dung, minh họa và footer.
- Điều chỉnh tiêu đề, khoảng cách, khung xem trước, thẻ tính năng và lời gọi đăng nhập theo tông navy/xanh dương. Khung xem trước ghi rõ dữ liệu minh họa; nội dung bảo mật dùng ngôn ngữ dành cho người dùng.

## F01 — Avatar tài khoản đã lưu — 2026-10-05

- Avatar tài khoản được chọn nằm trong ô tên đăng nhập. Nút mở dropdown chỉ hiển thị nhãn, số lượng tài khoản và biểu tượng mũi tên. Từng dòng trong dropdown hiển thị avatar, tên hiển thị và tên đăng nhập; ảnh lỗi hoặc chưa có ảnh dùng chữ cái đầu.
- Sau đăng nhập thành công với tùy chọn ghi nhớ, lưu tên đăng nhập, tên hiển thị và URL avatar trong trình duyệt. Tài khoản lưu từ trước vẫn dùng được và cập nhật avatar ở lần đăng nhập tiếp theo; thao tác xóa loại bỏ cả tên và thông tin avatar đã lưu.

## F01 — Dropdown tài khoản đã lưu — 2026-10-05

- Form đăng nhập gom tên tài khoản đã lưu vào dropdown có giới hạn chiều cao và cuộn. Chọn tài khoản điền tên, xóa mật khẩu đang nhập và đóng dropdown; mỗi dòng có nút xóa riêng. Dropdown đóng khi mất focus hoặc nhấn Escape.
- Xóa tài khoản cuối cùng lưu danh sách rỗng và loại bỏ khóa lưu cũ, tránh tài khoản đã xóa xuất hiện lại khi tải trang.

## F01 — Căn nút hỗ trợ đăng nhập — 2026-10-05

- Nút `Quên mật khẩu?` dùng chiều rộng theo nội dung, khắc phục CSS toàn cục `form button { width: 100% }` làm tràn hàng tùy chọn. Hàng tùy chọn có thể xuống hàng trên màn hình hẹp để giữ nút trong form.

## Giao diện âm thanh — 2026-10-05

- Trình phát âm thanh trong trang tài liệu dùng nền navy/slate, nút và thanh tiến độ xanh dương đồng bộ với website. Bản ghi nội dung dùng nền tối, chữ sáng và đánh dấu đoạn đang đọc màu xanh dương.
- Thay đổi chỉ ở CSS trong `apps/web/src/app/styles.css`.
- Kiểm tra: lint, typecheck, 340 unit tests, 129 integration tests và production build đều PASS.

## F01 — Landing page trước đăng nhập — 2026-10-05

- `/` là trang giới thiệu public responsive với tổng quan tính năng, bảo mật và lời gọi đăng nhập; khách truy cập không còn bị đưa thẳng vào form xác thực.
- Form đăng nhập hiện ở `/login`. Mọi route nội bộ chưa xác thực chuyển tới `/login?returnTo=...`, giữ đúng path/query/hash sau khi đăng nhập và tiếp tục chặn open redirect, route lạ cùng route Admin đối với User thường.
- Không thêm API, dependency hoặc cơ chế đăng ký công khai; xác thực và phân quyền backend giữ nguyên.
- Validation toàn repository: lint, typecheck, 340 unit tests, 129 integration tests và production build PASS. Build sinh riêng landing page static `/` và form đăng nhập static `/login`.

## F03.2 — Đồng bộ tab của public viewer — 2026-10-05

- Link chia sẻ public hiển thị các tab `Thông tin`, `Nội dung`, `Âm thanh`, `Bản gốc`, `Tóm tắt` theo trải nghiệm trang xem của User. Thông tin public bổ sung kích thước tệp và tóm tắt AI nhưng không trả ACL, storage key, checksum hoặc danh sách relation.
- Âm thanh public dùng Web Speech API tại trình duyệt, không mở ElevenLabs/TTS backend cho anonymous. Bản gốc chỉ xem trực tiếp với PDF khi share bật `allow_download`; kiểm tra quyền download tại backend giữ nguyên.
- Hover hoặc focus vào liên kết inline trong nội dung public hiển thị thẻ thông tin gồm loại quan hệ, tên, mô tả/tóm tắt, định dạng, phiên bản và ngày cập nhật của tài liệu đích đã được chia sẻ public. Hover card không hiện mã tài liệu hoặc dòng “Mở tài liệu liên kết”; target yêu cầu đăng nhập vẫn không được dựng link và không lộ metadata.
- Trang quản lý chia sẻ chỉ hiện `Ngừng chia sẻ` khi share còn `ACTIVE`; liên kết đã hết hạn, đã thu hồi hoặc có tài liệu không khả dụng không còn thao tác.
- Validation toàn repository: lint, typecheck, 339 unit tests, 129 integration tests và production build PASS.

- Cập nhật: 2026-10-02.
- Giai đoạn: Implementation.
- Branch: `main`.
- Commit: Xem lịch sử Git.
- Feature hiện tại: User Management/UX Phase 1 đã hoàn tất ở mức source/test; các Phase 2–6 còn lại được liệt kê trong bàn giao. Index MongoDB mới cần được xác nhận khi khởi động ở môi trường vận hành.

## User Management/UX — Phase 1 — 2026-09-29

- `GET /users` hỗ trợ search tên/email/username, filter phòng ban/role/status, sort tên hoặc hoạt động gần nhất và pagination; toàn bộ query được validate, endpoint vẫn chỉ dành cho Admin. UI hiển thị 10 người dùng mỗi trang.
- Allowlist NKS vận hành chọn `xuanthanghhd@gmail.com` làm Admin nguồn duy nhất; có thêm tài khoản local `admin_test` tạm thời để kiểm thử khi NKS gián đoạn. Chạy lại `sync:nks-admins` sẽ reconcile Admin ngoài allowlist, gồm tài khoản test, thành USER thuộc phòng `Tài chính` (mã `TC`) và thu hồi token cũ.
- `/admin/users` hiển thị avatar/identity/phòng ban/role/trạng thái/hoạt động, có loading/empty/error, filter responsive và điều hướng tới `/admin/users/{id}`.
- User Detail phân biệt nguồn LOCAL/NKS và phòng ban inactive. Mọi vị trí hiển thị trạng thái tài khoản chỉ dùng hai nhãn `Hoạt động` hoặc `Bị khóa`; thông tin đồng bộ không xuất hiện trong bảng hoặc chi tiết tài khoản. Admin có thể sửa họ tên, email, role, phòng ban, đặt mật khẩu mới và khóa/mở khóa tài khoản LOCAL; thao tác với trạng thái tài khoản NKS được ẩn vì nguồn NKS quản lý.
- User Detail hiển thị tối đa 8 tài liệu mở gần đây qua endpoint chỉ dành cho Admin; backend lọc lại theo ACL hiện tại của chính user đích trước khi trả metadata.
- Sync NKS cache tên/email/avatar an toàn, `last_synced_at` và `account_sync_status`; failure không xóa snapshot hay tự khóa/mở local. Chưa có upstream API Admin get-by-id/status/department để sync hàng loạt.
- `NKS_DEFAULT_USER_DEPARTMENT_NAME` chỉ áp dụng lúc provision User NKS mới. Tài khoản NKS đã tồn tại vẫn đăng nhập bình thường khi biến trống hoặc phòng ban cấu hình không còn tồn tại. Tài khoản mới trong allowlist nhận `ADMIN`; ngoài allowlist mặc định nhận `USER` và phòng ban active theo biến này (vận hành hiện tại: Tài chính). Nếu phòng ban không tồn tại/inactive thì không tạo record mới.
- Validation sau thay đổi đăng nhập NKS: lint, typecheck, 332 unit tests, 129 integration tests và production build PASS.
- Layout dùng chung của Admin và User co về một cột dưới 760px: sidebar thành thanh điều hướng ngang có thể cuộn, header/search xếp gọn, nội dung dùng toàn chiều rộng, bảng cuộn ngang và modal vừa khung nhìn điện thoại.
- Trang `/admin/users` hiện chỉ phục vụ tra cứu và quản lý tài khoản hiện có; thao tác tạo tài khoản LOCAL đã được ẩn khỏi giao diện. API backend chưa thay đổi.
- Hộp thoại chia sẻ tài liệu dùng portal và bộ style độc lập với Admin layout, nên hiển thị đúng dạng popup phủ màn hình trên cả trang User và Admin; hỗ trợ đóng bằng nút, click nền hoặc phím Escape.

## F03 — Phạm vi danh sách chia sẻ — 2026-09-29

- User có trang `/shares` và API chỉ trả public share do chính user tạo; Admin tại `/admin/shares` xem tối đa 200 share mới nhất toàn hệ thống cùng tên, username/email của người tạo.
- Backend phân nhánh theo user hiện hành đã xác thực; popup User có cùng luồng internal/public như Admin cho tài liệu `READY` trong ACL. User chỉ đổi cấu hình/thu hồi share do mình tạo; share của tài khoản khác chỉ được sao chép. Admin vẫn quản lý mọi share.
- Validation sau thay đổi: lint, typecheck, 311 unit tests, 122 integration tests và production build PASS.

## F03.2 — Mở và chia sẻ đúng tài liệu — 2026-09-24

- Trang chi tiết tài liệu User/Admin có tab `Âm thanh` riêng cho tài liệu `READY`, với player kiểu talk, các nút icon đồng kích thước, thanh tiến độ kéo để tua, nút bật/tắt tiếng, nút mở bản ghi và bộ chọn các giọng ElevenLabs trong allowlist backend. Transcript giữ cấu trúc heading/đoạn/danh sách/hàng bảng như tab `Nội dung`; hàng bảng kết hợp normalized cells với raw cells để không làm mất các cột chưa chuẩn hóa. Các marker danh sách đứng riêng (`1.`, `a)`, `II.`...) được ghép với dòng nội dung kế tiếp trước khi đọc. Nhấn một dòng sẽ đọc ngay từ dòng đó. Backend kiểm tra ACL, voice ID và xác minh dòng yêu cầu thuộc raw text hoặc structured document hiện tại trước khi gửi sang ElevenLabs bằng model cố định, language code `vi` và text normalization; API key không xuống browser. Player dùng audio thật và character alignment để highlight, tua ±5 giây chính xác, đổi tốc độ/âm lượng và lặp. Kết quả được cache RAM có giới hạn theo document revision, voice, model và nội dung; cache không được xem là persistent giữa các lần deploy.

- URL public mới dùng `/s/{shortCode}` ngẫu nhiên 144-bit và mở không cần đăng nhập; route cũ vẫn tương thích. Modal giữ URL ổn định, cấu hình expiry/download và revoke. Public view read-only không có sidebar quản trị; download và relation target đều được backend kiểm tra share grant.
- Public viewer dùng cùng structured content presentation với tab `Nội dung` của trang tài liệu: heading, đoạn, bảng, style và ảnh. Media public đi qua share validation trước khi đọc storage. Hover relation/link được chèn trong nội dung hiển thị tên tài liệu đích nếu target được phép lộ metadata.
- Không hiển thị danh sách relation ở cuối public document. Tooltip inline chỉ hiện tên tài liệu liên kết. Admin có trang `/admin/shares` để xem trạng thái, hạn dùng, download grant, copy và thu hồi các share.
- Link tài liệu nội bộ khi chưa đăng nhập hoặc hết phiên mang `returnTo`; sau đăng nhập quay lại đúng path/query/hash thay vì về Dashboard. Bộ kiểm tra chặn open redirect, route không thuộc hệ thống và route Admin đối với User thường.
- Relation giữ mô hình cấp tài liệu; field optional `target_element_id` chỉ là hint điều hướng do Admin cung cấp. Internal viewer dùng hint để cuộn/focus/highlight element đã có ID. Public relation chỉ trả hint khi target có public share hợp lệ; target private chỉ hiện thông báo generic.
- Validation toàn repository: lint, typecheck, 308 unit tests, 119 integration tests và production build PASS. Build sinh cả route `/s/[shareToken]` và route tương thích `/public/documents/[shareToken]`.

## F08 — Lịch sử hỏi đáp theo tài khoản — 2026-09-21

- `GET /chats` và `GET /chats/{chatId}` chỉ trả lịch sử của tài khoản đăng nhập, kể cả Admin. Tham số `user_id` trả 403; ID chat của người khác trả 404. Lịch sử nằm trong `/ask` hoặc `/admin/ask`; route `/history` và `/admin/history` redirect tương thích. Lượt đọc của Admin vẫn được audit.
- Unit và integration test kiểm tra phân tách lịch sử của User/Admin, truy cập sai quyền và audit. Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07 — Câu trả lời danh mục trong chatbox — 2026-09-21

- Câu trả lời mới và câu trả lời trong lịch sử có điều khiển TTS phía trình duyệt: đọc, tạm dừng, tiếp tục và dừng; ưu tiên voice `vi-VN`/`vi`, không gửi nội dung sang dịch vụ TTS bên ngoài.

- Câu trả lời đếm/liệt kê chỉ nói “tài liệu”, không hiện trạng thái kỹ thuật `READY`. Backend vẫn chỉ lấy tài liệu `READY` và còn quyền đọc.
- Integration test kiểm tra câu chữ cho cả câu hỏi đếm và liệt kê. Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07/F08 — Hỏi đáp và lịch sử cho Admin — 2026-09-21

- Admin có mục `Hỏi đáp` tại `/admin/ask`, tích hợp lịch sử của chính Admin qua API đã xác thực và audit; Admin không có thao tác feedback thay User.
- Liên kết danh mục/citation trong hội thoại và lịch sử Admin mở trang `/admin/documents/{id}`. Không thay API hoặc data model; backend vẫn kiểm tra quyền tài liệu và lọc lại citation khi đọc lịch sử.
- Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07 — Mở rộng hội thoại và đoạn tham chiếu — 2026-09-21

- Màn hình chào chatbox chỉ còn hai câu hỏi mẫu về số lượng và danh sách tài liệu; bỏ hai câu hỏi mẫu về tóm tắt quy trình và liên quan hồ sơ.
- Chatbox toàn màn hình dùng toàn bộ chiều ngang cho vùng hội thoại và ô nhập. Vùng nhập không có khung ngoài riêng; nút gửi là icon nằm bên trong ô nhập.
- Icon gửi hiển thị trực tiếp trên nền ô nhập, không có hình tròn bao quanh; vùng bấm và nhãn truy cập vẫn được giữ.
- Citation trả trọn nội dung từng chunk còn quyền đọc thay vì cắt ở 500 ký tự; giao diện giữ xuống dòng và cho mở rộng toàn bộ nguồn. Bỏ biến `RAG_CITATION_EXCERPT_CHARS` vì không còn giới hạn ký tự hiển thị.
- Thêm unit test cho đoạn nguồn dài hơn 500 ký tự. Validation toàn repository: lint, typecheck, 304 unit tests, 117 integration tests và production build PASS.

## F07 — Tinh chỉnh giao diện chatbox — 2026-09-21

- Chế độ toàn màn hình giữ vùng đọc trong cột 820px; scrollbar hội thoại dùng màu Dark Mode và khóa cuộn trang nền khi mở toàn màn hình.
- Header dùng icon mở rộng/thu nhỏ có nhãn và tooltip, cùng nút đóng `X` ở góc trên phải. Nút tròn góc dưới chỉ hiện khi chatbox đóng. Đoạn trích dẫn tăng line-height lên 1.65.
- Chỉ thay đổi giao diện, không đổi API hoặc data model. Validation toàn repository: lint, typecheck, 303 unit tests, 117 integration tests và production build PASS.

## F07 — Mở rộng chatbox trong phạm vi tài liệu — 2026-09-21

- Chatbox có chế độ toàn màn hình, bốn câu hỏi mẫu tĩnh và nguồn trích dẫn đóng mặc định, mở bằng thao tác người dùng. Prompt RAG yêu cầu câu trả lời đầy đủ hơn khi context có bằng chứng, vẫn từ chối khi không đủ nguồn.
- `POST /rag/query` trả thêm `CATALOG` cho câu hỏi đếm/liệt kê metadata tài liệu `READY` trong quyền, có `total_documents` và tối đa 30 mục liên kết toàn tài liệu. Không gọi LLM cho nhánh này; hỏi nội dung vẫn cần citation. Lịch sử danh mục chỉ giữ thông báo chung để không giữ lại tên/số lượng sau khi quyền đổi.
- Câu hỏi thời tiết và một số chủ đề ngoài phạm vi phổ biến được từ chối trước retrieval; các chủ đề khác vẫn phải qua quy tắc chỉ trả lời từ tài liệu trong prompt. Bộ nhận diện ý định và bộ lọc chủ đề hiện là quy tắc từ khóa, chưa hiểu mọi cách diễn đạt.
- Validation: lint, typecheck, 303 unit tests, 117 integration tests và production build PASS. Acceptance với dữ liệu/model thật vẫn chờ reindex corpus như ghi ở phần Gemini.

## Chuyển AI runtime sang Gemini — 2026-09-21

- Theo ADR-022, embedding cho chunk và truy vấn, AI Summary, RAG generation và OCR tùy chọn đều dùng Gemini; runtime không khởi tạo Ollama. Cần cấu hình `GEMINI_API_KEY` trong backend để dùng các tác vụ AI. Thiếu key không làm API/đăng nhập ngừng khởi động; tác vụ AI sẽ báo lỗi phụ thuộc cho tới khi có key hợp lệ.
- `gemini-embedding-001` trả vector 768 chiều với `RETRIEVAL_DOCUMENT` cho chunk và `RETRIEVAL_QUERY` cho truy vấn; đã kiểm tra hợp đồng bằng câu thử vô hại. API hiện tại dùng trường `taskType` và `outputDimensionality` trong từng request của `batchEmbedContents` vì thử nghiệm live cho thấy cấu hình batch-level bị bỏ qua.
- Dữ liệu cũ vẫn cần reindex có kiểm soát trước khi semantic/RAG hoạt động đầy đủ: kiểm tra read-only tại môi trường hiện tại thấy 6 tài liệu `READY`, 344 chunk có `embedding_model=nomic-embed-text-v2-moe:latest`. Chưa gửi nội dung thật sang Gemini hoặc thay đổi vector hiện có. Mỗi document cần xác nhận chủ dữ liệu chấp thuận chuyển nội dung chunk ra Google, rồi reindex/đối chiếu theo `docs/HANDOFF.md`.
- Validation toàn repository: lint, typecheck, 303 unit tests, 115 integration tests và production build PASS. Chưa chạy end-to-end Search/RAG với corpus đã reindex hoặc kiểm chứng OCR thật.

## F03 — Chế độ xem tài liệu cá nhân trong bộ lọc — 2026-09-21

- Trang danh sách User/Admin không còn hiển thị sẵn khu vực `Tài liệu của bạn`. Trong `Bộ lọc` > `Hiển thị`, chọn `Tài liệu gần đây` hoặc `Tài liệu đã đánh dấu` rồi `Áp dụng` để thay danh sách thường bằng view tương ứng; `Xóa bộ lọc` quay lại tất cả tài liệu.
- Các điều kiện metadata/tìm kiếm khác tạm khóa khi chọn view cá nhân vì hai endpoint hiện có chỉ hỗ trợ giới hạn số dòng, chưa hỗ trợ phối hợp filter/phân trang. Giữ giới hạn hiện hành: 8 tài liệu gần đây và 20 bookmark; quyền vẫn do backend kiểm tra.
- Không đổi API/data model; thêm unit test cho hai view trong trạng thái bộ lọc. Validation toàn repository: lint, typecheck, 298 unit tests, 115 integration tests và production build PASS.

## F08 — Điều chỉnh bố cục lịch sử hỏi đáp — 2026-09-21

- Danh sách lịch sử chiếm toàn bộ chiều rộng khi chưa chọn lượt hỏi. Sau khi chọn, danh sách vẫn rộng hơn trước và khung câu trả lời/nguồn mới xuất hiện; bỏ placeholder chi tiết hiển thị sẵn.
- Không đổi API/data model; kiểm tra lại toàn repository: lint, typecheck, 297 unit tests, 115 integration tests và production build PASS.

## F03.2 — Public document read-only — 2026-09-21

- Admin có thể tạo/cập nhật/thu hồi một URL public read-only ổn định cho document `READY`; record có `allow_download`, `expires_at`, `revoked_at`, short code và hash.
- Khách xem không cần đăng nhập. Response có metadata tối thiểu, raw text và relation đã sanitize; download chỉ được cấp khi record cho phép. Không trả ID nội bộ, ACL, storage key, checksum, preview bytes hoặc media.
- Thu hồi idempotent; share bị vô hiệu ngay khi thu hồi, document bị xóa hoặc rời `READY`. UI Admin hiển thị trạng thái, tự copy URL mới và cho phép thu hồi.
- Validation toàn repository: lint, typecheck, 297 unit tests, 115 integration tests và production build PASS. Build sinh thành công route động `/public/documents/[shareToken]`.
- Sửa hồi quy khởi động API: MongoDB Atlas từ chối partial index dùng `$exists: false`; chuyển share active sang `active: true`, xác nhận startup tạo index thành công, `/api/v1/health` trả 200 và login qua web proxy trả 401 đúng cho credential kiểm tra sai. Kiểm tra lại toàn repository: lint, typecheck, 297 unit tests, 115 integration tests và production build PASS.

## F08 — Lịch sử, phản hồi và số liệu — 2026-09-20

- Bổ sung `GET /chats` và `GET /chats/{chatId}`; hiện cả User và Admin chỉ đọc lịch sử của mình, lượt xem Admin được audit. Citation snapshot được lọc lại theo ACL/trạng thái tài liệu hiện tại; response/UI báo khi nguồn không còn khả dụng mà không làm mất câu hỏi/câu trả lời.
- Bổ sung `POST /feedback` upsert theo `chat_id + user_id`, validation reason/comment, cấm Admin phản hồi thay User và chống race bằng unique index; feedback không tự trở thành prompt hoặc dữ liệu fine-tune.
- Bổ sung `GET /admin/metrics` chỉ trả count tài liệu chưa xóa, user, query và feedback; trang `/history` và `/admin/metrics` cung cấp UI tương ứng.
- Chat và feedback có TTL theo `CHAT_RETENTION_DAYS` (mặc định 90 ngày); startup backfill hạn cho chat cũ. Demo 1 không thêm API xóa lịch sử.
- Validation toàn repository: lint, typecheck, 297 unit tests, 111 integration tests và production build PASS. Build sinh thành công route `/history` và `/admin/metrics`.

## F07 — RAG có trích dẫn, Gemini/Ollama — 2026-09-20

- `POST /api/v1/rag/query` xác thực JWT, validate question/session/filter và dùng hybrid retrieval sau ACL/`READY`; `document_ids` ngoài quyền được xử lý như không tồn tại. Backend kiểm tra quyền lại trước khi dựng context và sau model call, nên thay đổi quyền trong lúc sinh câu trả lời không làm lộ answer/citation.
- `RagService` giới hạn candidate/Top K/context/concurrency/output bằng environment, loại chunk trùng, không gọi chat model khi thiếu bằng chứng, chống prompt injection bằng system rule và chỉ nhận JSON có citation key thuộc context. Citation DTO do backend dựng từ chunk; `COMPLETED` luôn có nguồn, còn thiếu nguồn trả câu cố định `NO_CONTEXT`.
- `RAG_LLM_PROVIDER=gemini|ollama` chọn generation qua `LlmProvider`; môi trường hiện tại đã cấu hình Gemini và có thể quay lại Ollama bằng environment/redeploy. Embedding truy vấn và hybrid retrieval vẫn dùng Ollama + Atlas. Gemini key chỉ ở backend environment/header, không nằm trong URL/log/DTO.
- Mỗi lượt được lưu vào `chats` cùng retrieval config, provider/model, chunk IDs, latency và citation snapshot; startup tạo index user/session. Provider/retrieval lỗi lưu mã an toàn và trả `503`; rate limit cùng circuit breaker không trả câu trả lời giả.
- Trang `/ask` cho User đặt câu hỏi, phân biệt câu trả lời có nguồn/không đủ nguồn và mở toàn tài liệu từ citation; không tạo anchor cấp câu/đoạn. API/UI lịch sử và feedback được triển khai tiếp ở F08.
- Hỏi đáp có workspace riêng tại `/ask` và `/admin/ask`: lịch sử cá nhân/phân trang nằm bên trái, hội thoại nhiều lượt theo `session_id`, citation và feedback nằm bên phải. Menu User/Admin dùng nhãn `Hỏi đáp`; chatbox nổi đã được bỏ để không trùng trải nghiệm. `/history` và `/admin/history` redirect sang workspace tương ứng. Đây là thay đổi UI, không bổ sung streaming hoặc thay đổi hợp đồng RAG/history.
- Validation sau khi chuyển sang chatbox nổi: lint, typecheck, 297 unit tests, 111 integration tests và production build PASS.
- Test mới bao phủ hợp lệ, body sai, chưa xác thực, document ngoài quyền/không tồn tại, `NO_CONTEXT` không gọi LLM, prompt injection, JSON/citation lỗi và retry, ACL bị thu hồi trong lúc sinh, provider/embedding lỗi, circuit breaker và rate limit. Acceptance với dữ liệu/model thật chưa chạy vì blocker dataset/index hiện có.
- Validation toàn repository: lint, typecheck, 291 unit tests, 101 integration tests và production build PASS. Build trong sandbox bị chặn `spawn EPERM` khi Next.js tạo worker; chạy lại ngoài sandbox hoàn tất và sinh route `/ask` thành công.

## F03/F05 — Trang View Document có URL riêng — 2026-09-17

- Trang User `/documents/{documentId}` là trang View Document riêng, tải trực tiếp document theo ID sau khi backend kiểm tra JWT, trạng thái và ACL; URL có nút sao chép để chia sẻ cho người dùng có quyền mà không tạo URL public hoặc bỏ qua phân quyền.
- Trang View User tách tab `Thông tin`, `Nội dung`, `Bản gốc` (PDF) và `Tóm tắt`; trang chi tiết Admin cũng giữ chế độ `Thông tin` để xem metadata trước khi quản lý nội dung/liên kết. Nội dung có liên kết toàn tài liệu click được, danh sách liên kết có preview khi hover/focus, và nút `Tải bản gốc` tiếp tục gọi endpoint download đã kiểm tra quyền.
- Phạm vi lượt này không thay API/data model và không triển khai anchor cấp câu/đoạn. UI `Thêm liên kết` của Admin và P2 vẫn là phần việc riêng.

## Điều chỉnh hiển thị xóa bộ lọc — 2026-09-16

- Nút `Xóa bộ lọc` trên kho tài liệu User/Admin được ẩn khi cả draft và bộ lọc đang áp dụng ở trạng thái mặc định; nút xuất hiện ngay khi người dùng nhập/chọn điều kiện hoặc đổi sắp xếp, và biến mất lại sau khi reset.
- Unit test bao phủ trạng thái mặc định, draft có điều kiện và bộ lọc đã áp dụng có điều kiện.
- Validation toàn repository: lint, typecheck, 281 unit tests, 90 integration tests và production build PASS.

## Cập nhật UX danh sách tài liệu — 2026-09-14

- Trang chi tiết User/Admin có nút quay lại đúng kho tài liệu tương ứng. Nút bookmark được hiển thị trên từng card, từng hàng danh sách và trang chi tiết, đồng thời đồng bộ trạng thái với khu vực `Tài liệu của bạn`; API hiện có tiếp tục kiểm tra JWT và ACL trước khi thêm/xóa bookmark.
- Khu vực `Tài liệu của bạn` tự tải lại sau upload/retry/xóa tài liệu trong trang Admin, khi người dùng quay lại tab/cửa sổ và theo chu kỳ 30 giây lúc trang đang hiển thị. Vì API recent/bookmark luôn áp lại ACL và trạng thái tài liệu, tài liệu đã xóa hoặc mất quyền được loại khỏi khu vực này mà không cần tải lại toàn trang.
- Bảng ở chế độ Danh sách của cả User/Admin hiển thị tên danh mục và tên phòng ban, không kèm mã; dữ liệu được ánh xạ từ `category_id`, `department_id` và danh mục/phòng ban mà API đã cho phép client tải. Card ở chế độ Lưới giữ bố cục gọn và không hiển thị hai trường này.
- Khi dữ liệu tham chiếu không có danh mục hoặc phòng ban tương ứng, UI chỉ hiện `Không xác định`, không suy đoán hoặc tự phân loại tài liệu bằng AI.
- Khu vực tài liệu cá nhân được chuyển xuống dưới danh sách/phân trang theo bố cục dạng danh sách như Word, có hai tab `Gần đây` và `Đã đánh dấu`. Bookmark lưu theo tài khoản qua API, thao tác thêm/xóa idempotent và danh sách luôn được lọc lại theo ACL hiện tại.
- Trên trang chi tiết Admin, biểu mẫu tạo liên kết mặc định được ẩn và chỉ mở khi Admin nhấn `Thêm liên kết`; biểu mẫu có thể đóng mà không gửi và tự đóng sau khi tạo liên kết thành công.

## Cập nhật AI Summary — 2026-09-14

- Trang chi tiết User/Admin có chế độ `Xem văn bản tóm tắt do AI tạo` ngang hàng với `Xem văn bản có liên kết`; chế độ này hiển thị toàn bộ kết quả trong khung `Tóm tắt bởi AI` sau khi summary đạt `READY`, và trạng thái thiếu dữ liệu không còn bị mô tả như một job đang chạy.
- Trong lúc document hoặc summary còn `PENDING/PROCESSING`, trang chi tiết tự đọc lại trạng thái theo chu kỳ và dừng khi có kết quả cuối, nên văn bản tóm tắt xuất hiện mà không cần người dùng tải lại trang.
- Upload mới tiếp tục tự tạo summary trong pipeline. Khi API khởi động với AI Summary được bật, tài liệu cũ `READY` chưa có summary hoặc từng `DISABLED` được đưa vào re-index từ canonical `document_contents` và enqueue bằng state machine hiện có; summary `READY`/`FAILED` không bị tự động ghi đè hoặc retry lặp.
- Tài liệu cũ không có canonical content giữ trạng thái tài liệu `READY` nhưng summary chuyển `FAILED/SUMMARY_NO_CANONICAL_CONTENT`; cần Admin re-extract từ tệp gốc thay vì hiển thị chờ vô hạn.
- Validation toàn repository: lint, typecheck, 280 unit tests, 90 integration tests và production build PASS.

## Backlog P0–P2 đã bàn giao

| Ưu tiên | Hạng mục | Bằng chứng hiện hành |
|---|---|---|
| P0 | Tài khoản lấy trạng thái/hồ sơ từ NKS | NKS login + profile sync; account `auth_source=NKS` không cho khóa/mở local; không giả lập bulk sync khi upstream chưa có contract |

| P0 | Sort tài liệu | API sort `title` asc/desc trước phân trang; UI có A→Z/Z→A và contract tách field/order để mở rộng |
| P0 | Multi-filter AND và nhóm định dạng | Các chiều filter dùng AND; DOC/DOCX và XLS/XLSX dùng catalog nhóm chung, OR trong nhóm |
| P1 | UX Filter | Panel đóng/mở, đếm điều kiện, áp dụng và reset/clear responsive |
| P1 | Search tên + nội dung | Keyword Search hợp nhất metadata và chunk sau ACL/READY; semantic/hybrid vẫn có ở API |
| P1 | Grid/List | User/Admin chuyển view; lưới hiện đúng PDF/DOC/DOCX/XLS/XLSX; list có loại, kích thước và ngày cập nhật |
| P1 | Recently opened | Ghi idempotent theo user/document và lọc lại ACL hiện tại trước khi trả |
| P2 | AI Summary khi upload | Summary dẫn xuất từ canonical content, trạng thái/fallback riêng và hiển thị sau ACL |
| P2 | Vai trò AI toàn hệ thống | `AI_ROLE.md` chốt hành trình, ranh giới, trạng thái thật, UX, fallback và tiêu chí đo lường |

## Đã hoàn thành

### F01 — Ưu tiên đăng nhập MongoDB, fallback NKS — 2026-09-12

- Login khi bật driver NKS nay luôn so sánh bcrypt trong MongoDB trước, gồm cả alias Admin và record `auth_source=NKS`; chỉ khi credential nội bộ không khớp mới gọi NKS.
- Identifier Admin thuộc allowlist nhưng chưa có record được provision idempotent thành `ACTIVE/ADMIN/NKS` sau khi NKS xác thực thành công. Identifier ngoài allowlist không được gọi NKS hoặc tự tạo record.
- Test integration bao phủ local-first không gọi upstream, fallback NKS, provision allowlist và từ chối identifier ngoài allowlist.
- Validation toàn repository: lint, typecheck, 272 unit tests, 89 integration tests và production build PASS.

### F01 — Sửa regression đăng nhập NKS sau khi bổ sung hồ sơ — 2026-09-12

- Đối chiếu `NKS API.docx` và kiểm tra trực tiếp endpoint hồ sơ xác nhận các API tài khoản NKS nhận `POST multipart/form-data`. Với cùng token chẩn đoán, form-data được đọc và trả `Token is invalid`, còn JSON bị coi là thiếu body và trả `Token not found`.
- Commit bổ sung hồ sơ ngày 2026-09-11 đã gọi `POST /api/nks/user` bằng JSON ngay sau khi login NKS thành công; phản hồi từ chối hồ sơ sau đó bị ánh xạ thành sai username/password. Adapter nay gửi form-data cho login, lấy hồ sơ, cập nhật thông tin, mật khẩu, avatar và CCCD; không tự đặt `Content-Type` để runtime sinh đúng multipart boundary. Unit test kiểm tra method, encoding và toàn bộ body field của chuỗi proxy NKS. Validation toàn repository: lint, typecheck, 271 unit tests, 87 integration tests và production build PASS.
- Next development trong workspace không tự nạp `.env` ở root monorepo, nên route login trước đây coi local API là chưa cấu hình dù Express vẫn khỏe. Khi không có URL ở development, proxy nay dùng mặc định `http://localhost:4000/api/v1`; production không có fallback này và vẫn bắt buộc cấu hình HTTPS.
- Startup API ghi `auth_driver` và revision Git không nhạy cảm; adapter NKS ghi stage/reason/status khi xác thực bị từ chối hoặc thành công nhưng tuyệt đối không ghi identifier, password, access token hay body upstream. Log này phân biệt lỗi cấu hình/local record với lỗi login/profile NKS trên môi trường triển khai.

### F01 — Sửa đăng nhập khi triển khai Web trên Vercel — 2026-09-12

- Trang đăng nhập gọi route cùng origin `POST /api/auth/login` của Next.js thay vì đóng cứng URL API public trong browser bundle. Route validate body, lấy Express base URL từ `API_BASE_URL` (fallback tương thích `NEXT_PUBLIC_API_BASE_URL`), bắt buộc HTTPS ở production, giới hạn thời gian chờ và chuyển nguyên trạng mã/body phản hồi đăng nhập.
- Luồng credential trên Vercel không còn phụ thuộc CORS hoặc fallback `localhost`; lỗi thiếu/sai URL backend trả thông báo dịch vụ chưa cấu hình thay vì bị hiển thị nhầm thành sai mật khẩu. Các request tài liệu vẫn gọi Express trực tiếp để không đưa upload lớn qua giới hạn body của Vercel.
- Frontend chỉ hiển thị sai username/password khi Express thực sự trả `401`; lỗi route/API `404`, `5xx`, lỗi mạng và response hỏng đều hiển thị dịch vụ xác thực không khả dụng, còn validation/rate limit có thông báo riêng. Proxy cho phép HTTP tới loopback để `next start` local không bị nhận nhầm là cấu hình thiếu, nhưng vẫn bắt buộc HTTPS với backend bên ngoài. Timeout proxy cấu hình 1–60 giây, mặc định 45 giây và function tối đa 60 giây để không cắt sớm login sau Render cold start. Unit test bao phủ URL HTTPS, loopback production, timeout, cấu hình thiếu/không an toàn, body strict và ánh xạ lỗi. Validation toàn repository: lint, typecheck, 269 unit tests, 87 integration tests và production build PASS.

### F01 — Chỉnh ảnh hồ sơ và hiển thị CCCD — 2026-09-11

- Khối tóm tắt hồ sơ có nút `Đổi mật khẩu` và nút chỉnh trực tiếp trên avatar. Hai form tương ứng được ẩn khỏi luồng trang, chỉ mở trong hộp thao tác khi người dùng bấm nút và chỉ đóng sau khi cập nhật thành công; form mật khẩu có thanh kéo chọn độ dài 8–32 ký tự cho mật khẩu tự tạo. Nhãn `Thông tin nhạy cảm` ở khối CCCD đã được bỏ theo yêu cầu giao diện.
- Popup ảnh/mật khẩu có nút đóng rõ ràng và vùng chọn ảnh đại diện được căn giữa. File picker CCCD kiểm MIME, dung lượng cấu hình và khả năng giải mã ảnh trước khi đưa dữ liệu vào state; preview dùng Object URL có thu hồi để tránh treo hoặc vỡ trang với tệp lớn/hỏng.
- Form thông tin và CCCD được cố định toàn chiều rộng sau khi tách hai popup, nên preview không làm co trang khi xuất hiện. Lỗi cập nhật CCCD hiển thị ngay trong form, nút có trạng thái đang gửi; proxy NKS coi phản hồi cập nhật HTTP 204 hoặc 2xx không có JSON là thành công rồi tải lại hồ sơ thay vì báo nhầm dependency lỗi.
- Luồng CCCD chỉ giữ `File` và Object URL nhẹ khi chọn; base64 chỉ được tạo lúc người dùng bấm cập nhật, tránh re-render trang với hai chuỗi ảnh lớn. Canvas avatar dùng revision sau `image.onload` và trạng thái popup để vẽ đúng thời điểm, tránh lớp nền tối xuất hiện nhưng ảnh chưa được vẽ.
- Khối CCCD hiện tại có nút `Thay đổi thông tin CCCD`; form ảnh và metadata được chuyển hoàn toàn vào popup rộng, có nút đóng và tự đóng sau khi cập nhật thành công.
- Upload avatar/CCCD dùng timeout NKS riêng `NKS_ACCOUNT_UPLOAD_TIMEOUT_MS` (mặc định 60 giây). Provider đọc lỗi JSON trước khi phân loại HTTP, nên lỗi token mà NKS trả sai dưới HTTP 500 được ánh xạ thành phiên hết hạn/yêu cầu đăng nhập lại; HTTP 413 được trả thành lỗi giới hạn ảnh thay vì báo dịch vụ không khả dụng.
- Giao diện hồ sơ rút gọn nhãn/hướng dẫn thừa trong popup avatar; nút bỏ/chọn lại ảnh CCCD nằm cùng hàng; nút lưu thông tin nằm cùng hàng tiêu đề; giới tính dùng radio Nam/Nữ. Trang đăng nhập có icon con mắt hiện/ẩn mật khẩu được căn giữa trong ô nhập và không lưu giá trị mật khẩu.
- Mật khẩu do công cụ tự tạo phải được copy thành công trước khi nút đổi mật khẩu được bật; mật khẩu người dùng tự nhập hoặc chỉnh sửa không chịu điều kiện copy. Hàm submit kiểm tra lại cùng quy tắc để không thể bỏ qua bằng phím Enter.
- Trang hồ sơ NKS có editor Canvas không thêm dependency cho avatar: kéo vị trí, zoom, xoay trái/phải 90°, lật ngang, reset và crop vuông. Hai mặt CCCD dùng file picker thông thường và gửi ảnh gốc qua API hiện có.
- Provider ánh xạ số/ngày/nơi cấp và ảnh `cccd_front|front`, `cccd_back|back`; URL tương đối dùng `NKS_ACCOUNT_MEDIA_BASE_URL`, scheme ngoài HTTP(S) bị loại. Trang hồ sơ hiển thị metadata và hai mặt CCCD hiện tại.
- Dữ liệu CCCD chỉ có trong response `/auth/profile*` đã xác thực, bị loại khỏi login response và không lưu `sessionStorage`; backend vẫn kiểm MIME/decoded-size.
- Profile rộng tối đa 1240px, chuyển một cột ở tablet và đổi sidebar thành thanh điều hướng ngang trên mobile. Form mật khẩu có sinh an toàn, tạo lại, copy và chuẩn hóa khoảng trắng nhưng không lưu credential trong browser storage. Validation toàn repository: lint, typecheck, 245 unit tests, 87 integration tests và production build PASS. Browser runtime không có instance trong phiên nên responsive đã được audit bằng CSS/build nhưng chưa thể visual smoke test tự động.
- Profile dùng duy nhất vùng `.content` để cuộn trong viewport; `body` và shell không còn tạo scroll lồng nhau hoặc lộ nền sáng sau form CCCD. Mobile dùng `100dvh`, khóa overflow ở shell và chặn overscroll cuối danh sách.

### P2 — Vai trò AI toàn hệ thống — 2026-09-10

- `docs/AI_ROLE.md` xác định chuỗi giá trị AI từ OCR, embedding, semantic/hybrid retrieval, AI Summary đến RAG có nguồn và feedback; mỗi bước nêu lợi ích người dùng, output kiểm chứng, fallback và trạng thái triển khai thật.
- Ranh giới được chốt rõ: NKS/JWT, ACL, validation, trạng thái xử lý, sort/filter, RRF, relation chính thức và canonical content không do AI quyết định. History/feedback F08 đã được triển khai nhưng không tự biến phản hồi thành ground truth.
- ADR-017 và các tài liệu phạm vi/kiến trúc/bảo mật/bàn giao dẫn chiếu cùng chính sách. Sub-feature chỉ thay đổi tài liệu, không đổi API/data model/runtime. Validation toàn repository: source/status audit, lint, typecheck, 223 unit tests, 87 integration tests và production build PASS.

### F04 — AI Summary sau upload — 2026-09-10

- Worker tạo tóm tắt tiếng Việt từ canonical semantic blocks sau extraction/chunking, dùng `LlmProvider` và model/timeout/giới hạn input-output từ environment. Prompt coi nội dung tài liệu là dữ liệu không đáng tin cậy và không đưa metadata quyền, tệp gốc hoặc secret vào model.
- `AI_SUMMARY_PROVIDER` cho phép chọn Ollama (mặc định) hoặc Gemini REST. Gemini key chỉ đọc từ environment, gửi bằng header và không nằm trong URL/log; model mặc định cấu hình là `gemini-2.5-flash` nhưng có thể đổi bằng `GEMINI_SUMMARY_MODEL`.
- Summary lưu như dữ liệu dẫn xuất cùng model/content revision/status; không sửa raw extraction, canonical content hoặc chunk và không trở thành nguồn Search/RAG. Lỗi chat model được làm sạch, đặt summary `FAILED` nhưng không chặn document `READY`; reindex/reextract thử lại.
- Trang chi tiết User/Admin hiển thị trạng thái hoặc bản tóm tắt sau khi API đã kiểm tra ACL; API không trả nội dung summary cũ khi tài liệu đang xử lý lại. Validation toàn repository: lint, typecheck, 223 unit tests, 87 integration tests và production build PASS.

### F03 — Tài liệu mở gần đây — 2026-09-10

- Trang chi tiết User/Admin ghi nhận lần mở bằng endpoint idempotent; collection chỉ có một bản ghi cho mỗi cặp user/document và cập nhật `opened_at` khi mở lại.
- Kho tài liệu hiển thị tối đa 8 tài liệu gần đây theo tài khoản. MongoDB join lại document và áp ACL/trạng thái hiện tại trước khi trả nên tài liệu đã xóa hoặc bị thu hồi quyền không bị lộ; link Admin/User giữ đúng không gian điều hướng.
- Trang chi tiết nay tải trực tiếp `GET /documents/{id}` thay vì tìm trong trang đầu của danh sách, tránh lỗi không mở được tài liệu ở trang phân trang sau. Validation toàn repository: lint, typecheck, 210 unit tests, 86 integration tests và production build PASS.

### F01 — NKS là nguồn đăng nhập và hồ sơ — 2026-09-10

- Đối chiếu code tham chiếu `bansaoprofile`: sau login, backend dùng access token NKS gọi `POST /api/nks/user`, ưu tiên payload `User Info` và trả snapshot đã lọc gồm tên/avatar/email/điện thoại/giới thiệu/giới tính/ngày sinh/nơi sinh. Token NKS không đi xuống frontend, không lưu MongoDB và không ghi log.
- Login NKS thành công đánh dấu record `auth_source=NKS`, đồng bộ tên và phục hồi `ACTIVE` nếu trạng thái local cũ mâu thuẫn. Từ đó tài khoản không fallback mật khẩu local; Admin API/UI không cho khóa/mở riêng mà hiển thị `NKS quản lý` (`409` nếu gọi trực tiếp).
- Alias local `NKS_LOCAL_ADMIN_USERNAME` được đổi ngược thành `NKS_ADMIN_IDENTIFIER` trước khi gọi endpoint NKS; Admin có thể đăng nhập bằng email NKS hoặc alias local mà không gửi nhầm username MongoDB sang upstream.
- Header mở trang `/profile` responsive. Người dùng NKS có thể làm mới/cập nhật thông tin, avatar, CCCD và đổi mật khẩu qua proxy backend theo bốn endpoint của code tham chiếu; tài khoản LOCAL nhận `409`. Ảnh được giới hạn MIME và decoded bytes, còn đổi mật khẩu thu hồi JWT và buộc đăng nhập lại.
- Access token NKS không đi xuống frontend, không lưu MongoDB hoặc log; nó chỉ nằm trong RAM backend với TTL bằng JWT. Sau API restart hoặc khi request sang instance không giữ phiên, người dùng phải đăng nhập lại. Dự án tham chiếu vẫn không cung cấp contract quản trị tài khoản hàng loạt nên không giả lập đồng bộ danh sách.
- Bổ sung toàn bộ config URL profile/update và giới hạn ảnh, field dữ liệu/API `auth_source`, unit test mapping/proxy/token/failure và integration test đủ luồng profile cùng thu hồi phiên. Validation toàn repository: lint, typecheck, 210 unit tests, 85 integration tests và production build PASS.

### F03 — Grid/List cho kho tài liệu — 2026-09-10

- Kho tài liệu User và Admin có nút chuyển Grid/List, lưu lựa chọn trong localStorage. List hiển thị tên/mã, loại tệp, kích thước, ngày cập nhật và đúng thao tác theo vai trò; không thay đổi ACL, filter, sort hoặc phân trang.
- Bổ sung helper/test độc lập cho parse lựa chọn, format kích thước và ngày. Validation toàn repository: lint, typecheck, 210 unit tests, 85 integration tests và production build PASS.

### F06 — Tìm theo tên và nội dung tài liệu — 2026-09-10

- Ô tìm kiếm tại Kho tài liệu chuyển sang Search keyword khi có truy vấn: tìm `document_code`/`title`/`description` và chunk nội dung, hiển thị excerpt cùng mục/trang/loại match; khi xóa truy vấn, trang trở lại danh sách tài liệu và sort tên/ngày hiện có.
- Search tiếp tục lấy tập document `READY` trong quyền trước candidate retrieval. Bộ lọc phòng ban/danh mục/loại tệp chỉ thu hẹp tập này; nhóm `DOC/DOCX` và `XLS/XLSX` dùng `file_types` với OR trong nhóm, AND với các chiều còn lại. `file_type` cũ vẫn tương thích và xung đột hai kiểu tham số trả `400`.
- Unit test bao phủ query UI keyword và nhóm spreadsheet; integration test bao phủ nhóm định dạng, ACL/READY, input sai, unauthenticated, dependency failure và rate limit. Validation toàn repository: lint, typecheck, 206 unit tests, 83 integration tests và production build PASS.

### F03 — Làm lại UX bộ lọc — 2026-09-10

- Filter User/Admin giữ tìm kiếm và sort ở hàng chính; filter metadata đóng/mở không làm mất draft, badge hiển thị số chiều đang áp dụng và thông báo trạng thái dùng `aria-live`.
- Các thao tác `Bộ lọc` và `Áp dụng` luôn truy cập được; `Xóa bộ lọc` được ẩn khi cả draft lẫn bộ lọc đang áp dụng ở mặc định, xuất hiện khi người dùng bắt đầu nhập/chọn điều kiện hoặc đổi sắp xếp. Reset xóa cả filter/sort và thu gọn panel. Toolbar có breakpoint desktop/tablet/mobile riêng, wrap theo grid có kiểm soát nên không còn dựa vào số cột ít hơn số control.
- Unit test bao phủ đếm điều kiện, bỏ qua query chỉ có khoảng trắng, gộp khoảng ngày thành một chiều và nhận biết sort khác mặc định.
- Validation toàn repository: lint, typecheck, 201 unit tests, 79 integration tests và production build PASS. Browser tích hợp không có instance trong phiên nên chưa chụp visual regression tự động; cần smoke test desktop/mobile khi có browser runtime.

### F03 — AND filter và nhóm định dạng tương đương — 2026-09-10

- List tài liệu AND các chiều query/phòng ban/danh mục/trạng thái/nhóm loại tệp/quyền/khoảng ngày với ACL trước count và phân trang; các định dạng trong cùng `file_types` dùng OR bằng truy vấn MongoDB `$in`.
- UI User/Admin dùng catalog chung từ `@document-rag/contracts`: `PDF`, `DOC/DOCX`, `XLS/XLSX`; không còn lặp danh sách extension riêng trong component. Client cũ dùng `file_type` đơn vẫn tương thích, còn gửi đồng thời `file_type` và `file_types` bị từ chối `400` để tránh semantics mơ hồ.
- OpenAPI và đặc tả F03 đã cập nhật; integration test bao phủ XLS/XLSX, AND giữa nhiều chiều, ACL, client cũ, input sai và unauthenticated.
- Validation toàn repository: lint, typecheck, 200 unit tests, 79 integration tests và production build PASS.

### F03 — Sắp xếp danh sách tài liệu — 2026-09-10

- API danh sách tài liệu nhận `sort_by=created_at|title` và `sort_order=asc|desc`, validate strict và giữ mặc định tài liệu mới tạo trước để tương thích client cũ.
- Trang tài liệu User/Admin có lựa chọn `Tên A → Z` và `Tên Z → A`; việc sắp xếp chạy tại MongoDB trước phân trang, sau ACL/filter, dùng collation tiếng Việt, numeric ordering và tie-break `_id` ổn định.
- OpenAPI và đặc tả F03 đã được cập nhật theo hợp đồng mới; cấu trúc field/order cho phép bổ sung `updated_at` sau này mà không đổi cách biểu diễn chiều sắp xếp.
- Validation toàn repository: lint, typecheck, 199 unit tests, 78 integration tests và production build PASS.

### F03 — Thu gọn kết quả tìm trong XLS/XLSX — 2026-09-08

- Kết quả tìm trong tài liệu XLS/XLSX ở trang chi tiết User/Admin luôn dùng đoạn trích thu gọn và không còn hiển thị nút `Mở rộng`/`Thu gọn`; PDF/DOC/DOCX giữ nguyên khả năng mở rộng toàn đoạn.
- Validation toàn repository: lint, typecheck, 199 unit tests, 77 integration tests và production build PASS.

### F03 — Sửa lỗi hiển thị XLSX — 2026-09-08

- Trang chi tiết User/Admin không còn truy cập bảng trước khi bảng đầu tiên của workbook được thêm vào danh sách trình bày; XLSX bắt đầu bằng phần tử bảng không còn gây client-side exception.
- Thêm regression test cho trạng thái chưa có bảng trước và các trạng thái ghép/không ghép hợp lệ.
- Validation toàn repository: lint, typecheck, 192 unit tests, 77 integration tests và production build PASS.

### F01 — Căn phải định danh tài khoản — 2026-09-08

- Avatar và tên hiển thị của tài khoản được căn về mép phải header trên cả giao diện User và Admin, kể cả khi header không có nội dung tìm kiếm.
- Validation toàn repository: lint, typecheck, 191 unit tests, 77 integration tests và production build PASS.

### F01 — Sửa biểu mẫu tạo tài khoản — 2026-09-08

- Form Admin dùng `select` cho vai trò và phòng ban thay vì cho nhập tự do; khi tạo `USER`, phòng ban hoạt động là bắt buộc đúng với validation backend. Giới hạn username, password và tên hiển thị được đồng bộ với API.
- UI đọc mã/trạng thái/thông tin lỗi từ API để phân biệt dữ liệu sai, tài khoản trùng, hết phiên, thiếu quyền và lỗi hệ thống; nút gửi có trạng thái chờ và chặn gửi lặp.

### F03 — Tìm kiếm và lọc danh sách tài liệu — 2026-09-07

- Trang `/documents` và `/admin/documents` mặc định chỉ hiện ô tìm tương đối theo tên tài liệu; nút `Thêm` mới mở phòng ban, danh mục, loại tệp và trạng thái dành cho Admin. UI không hiển thị bộ lọc quyền truy cập hoặc khoảng ngày.
- `GET /documents` validate toàn bộ query, ghép bộ lọc với ACL trước count/phân trang; User vẫn chỉ nhận tài liệu `READY` có quyền. `query` chỉ khớp một phần `title`, không tìm mã hoặc mô tả.
- UI hiển thị tổng kết quả, trạng thái rỗng, áp dụng/xóa lọc và phân trang; polling trạng thái ở Admin giữ nguyên bộ lọc đang dùng.
- Thanh tìm nội dung đã được bỏ khỏi header; `/search` và `/admin/search` cũ chuyển hướng về kho tương ứng. Trang chi tiết tài liệu READY của User/Admin mở mặc định ở `Xem văn bản có liên kết` và chỉ tại chế độ này mới hiện form tìm keyword tương đối/tuyệt đối ở phía trên. Trước khi tìm chỉ hiện nội dung toàn chiều rộng; sau khi submit mới chia danh sách kết quả 45% và nội dung 55%. Kết quả có tổng vị trí, tên mục, trang, excerpt và nút mở rộng toàn đoạn, không hiện tổng tài liệu. Chỉ PDF có thêm nút `Xem văn bản gốc`; các định dạng khác không hiện nút này.
- Phân trang ở danh sách tài liệu User/Admin được neo cuối vùng nội dung để nằm ngang đáy với nút đăng xuất khi danh sách ngắn. Nút phân trang, nút bộ lọc, ô nhập và ô chọn dùng chung chiều cao 44px cùng bảng màu xanh dương/xám đậm.
- Trang chi tiết Admin ẩn biểu mẫu `Thêm liên kết` khi chuyển sang `Xem văn bản gốc`; danh sách liên kết hiện có vẫn được giữ để tham khảo. Biểu mẫu tạo liên kết chỉ xuất hiện trong `Xem văn bản có liên kết`.
- Integration test bao phủ tổ hợp filter hợp lệ, query/ID/khoảng ngày sai, chưa xác thực, tài liệu ngoài quyền, tập rỗng và request lặp lại ổn định. Validation: lint, typecheck, 191 unit tests, 77 integration tests và production build PASS.

### F03 — Viewer PDF.js và PDF rendition — 2026-09-07

- Trang chi tiết User/Admin dựng PDF bằng PDF.js với text layer, phân trang và zoom; không còn phụ thuộc PDF iframe của trình duyệt.
- Next.js 14 dùng exact alias `pdfjs-dist$` tới bundle minify để tránh biến nội bộ `__webpack_require__` của PDF.js xung đột với development wrapper; deep import worker không bị alias nên vẫn được bundle riêng và không còn lỗi `Object.defineProperty called on non-object`.
- PDF dùng byte gốc; DOC/DOCX/XLS/XLSX được LibreOffice headless chuyển thành PDF rendition tạm và cùng hiển thị qua PDF.js. ONLYOFFICE và grant tải riêng đã được loại bỏ.
- Endpoint `/documents/{documentId}/preview` bắt buộc JWT, READY và ACL; converter dùng tên/profile tạm do server sinh, timeout/giới hạn đầu ra cấu hình qua môi trường và không sửa tệp gốc.
- `StructuredDocument` tiếp tục phục vụ nội dung ngữ nghĩa, Search/RAG và chỉnh sửa canonical; không còn là nguồn duy nhất cho bản trình bày trung thực. Quan hệ chính thức vẫn ở cấp toàn tài liệu và hiển thị cạnh trang chi tiết.
- Chế độ `Nội dung trích xuất (AI/Search)` được chuẩn hóa riêng: hierarchy dựa trên type/`heading_level`, typography 16px nhất quán, bỏ source geometry dễ vỡ, bảng không còn regex hành chính hoặc tỷ lệ 38/62 theo một mẫu và chỉ gộp continuation khi hai header liền kề trùng hoàn toàn. Bản trình bày PDF có liên kết không thay đổi bởi chỉnh sửa này.
- Validation toàn repository: lint, typecheck, 186 unit tests, 76 integration tests, production build và OpenAPI YAML parse đều PASS.

### F01 — Driver xác thực Admin NKS — 2026-09-03

- `ADMIN_AUTH_DRIVER=local` giữ đăng nhập MongoDB/bcrypt cũ; `nks` ánh xạ Admin allowlist và xác thực ngoài qua endpoint cấu hình bằng multipart form-data. Tài khoản `ACTIVE` khác dùng bcrypt trước và thử NKS bằng username/email nếu mật khẩu local không khớp; response NKS phải có `access_token` mới được chấp nhận. Kiểm tra trực tiếp ngày 2026-09-03 xác nhận `/api/nks/user/login` trả đăng nhập hợp lệ, còn `/api/user/login` trong DOCX trả 404.
- Backend không trả hoặc log credential/upstream response; thành công vẫn phát JWT nội bộ để giữ nguyên middleware phân quyền và thu hồi token.
- Form và API login nhận cả username/email cùng mật khẩu NKS ngắn hơn 8 ký tự; việc tạo/cập nhật mật khẩu nội bộ vẫn giữ tối thiểu 8 ký tự.
- Tên hiển thị và avatar trên header lấy từ profile response NKS, lưu theo phiên trình duyệt; thiếu field hoặc ảnh lỗi thì fallback về tên/chữ cái từ tài khoản nội bộ.
- Hỗ trợ allowlist nhiều Admin qua `NKS_ADMIN_IDENTIFIERS` và lệnh idempotent `npm run sync:nks-admins`; ngày 2026-09-03 đã đồng bộ 13 identifier từ tài liệu NKS thành `ACTIVE/ADMIN` trên Atlas (lần đầu tạo 13, lần hai giữ nguyên 13).
- Validation: `npm run lint`, `npm run typecheck`, `npm run test` (170 test), `npm run test:integration` (72 test) và `npm run build` đều PASS. Kiểm tra trực tiếp endpoint NKS mẫu trả 200/có token; API cục bộ đăng nhập `user_tchc` trả 200 và tài khoản NKS mẫu trả 200/role `ADMIN`.

### F06 — Thanh tìm kiếm trên header — 2026-09-03

- Thanh tìm kiếm của User/Admin nằm trên header, cùng hàng với định danh tài khoản; mục Tìm kiếm không còn nằm ngang cấp với các chức năng trong menu dọc.
- Tìm từ trang bất kỳ điều hướng đến trang Search đúng vai trò và tự chạy truy vấn; tại trang Search, nút mở bộ lọc và nút tìm kiếm vẫn nằm cùng thanh header.
- Validation: `npm run lint`, `npm run typecheck`, `npm run test` (158 test), `npm run test:integration` (69 test) và `npm run build` đều PASS.

### F03/F04 — Viewer PDF/DOC/DOCX bám trái — 2026-09-03

- Viewer văn bản có liên kết của User/Admin ép text, table cell, caption và ảnh/trang scan của PDF, DOC, DOCX sang trái; không sửa canonical/source alignment trong MongoDB.
- XLS/XLSX tiếp tục giữ cách trình bày và alignment nguồn hiện có.
- Validation toàn repository: lint, typecheck, 158 unit tests, 69 integration tests và production build đều PASS.

### F03 — Local/Google Drive storage abstraction — 2026-09-03

- Upload, download, media extraction, cleanup và processing dùng chung `StorageService`; domain không phụ thuộc filesystem hoặc Google SDK.
- `STORAGE_DRIVER=local` giữ hành vi cũ. `STORAGE_DRIVER=google_drive` xác thực OAuth refresh token của tài khoản vận hành độc lập và lưu Drive file ID trong `documents.storage_key`, không lưu local path/public URL.
- Google Drive adapter tạo tên lưu ngẫu nhiên, đặt file trong đúng folder cấu hình, hỗ trợ Shared Drive flags, kiểm tra opaque file ID và coi delete 404 là idempotent.
- Validation toàn repository: lint, typecheck, 151 unit tests, 69 integration tests và production build đều PASS.

### F04 — OCR cơ bản và ảnh trong tài liệu — 2026-09-02

- Khi bật `OCR_ENABLED`, PDF page dưới ngưỡng text được render JPEG và chép lại nguyên văn qua model ảnh Ollama; có giới hạn số trang, timeout và retry hữu hạn. Ảnh nhúng DOCX được giữ thành element `image` gần block nguồn và OCR text đi qua semantic/chunk như nội dung có provenance.
- Viewer User/Admin tải ảnh bằng Bearer token qua endpoint media. Backend kiểm tra ACL tài liệu trước, chỉ giải mã opaque DOCX reference trong `word/media` hoặc số trang PDF hợp lệ; ảnh vẫn nằm trong tệp gốc, không nhúng base64 vào MongoDB.
- OCR nâng cao, handwriting, deskew và nhận dạng bảng từ ảnh vẫn ngoài phạm vi.
- Parser mới là PDF `4.2.0-ocr-media` và DOCX `2.3.0-ocr-media`; validation toàn repository: lint/typecheck/build PASS, 143 unit tests và 69 integration tests PASS.

### F04/F06 — Structure-first PDF pipeline và Search workspace — 2026-09-02

- PDF layout reconstruction tách các segment cùng baseline theo khoảng trống, nhận diện column/region và spanning boundary trước khi gán reading order; các baseline có từ ba vùng lặp lại được giữ thành table row thay vì bị đọc theo cột. Parser `4.2.0-ocr-media` giữ logic layout `4.1.1`, dùng đúng legacy `getViewport(scale)` của pdf.js để page width/height luôn hữu hạn và nhận diện alignment theo cả page center lẫn column lane. Canonical giữ union `bbox` cùng `source_bboxes`, `source_line_ids`, `region_id`, `column_index` và alignment để không mất hình học nguồn.
- DOCX parser `2.1.0-structured-lines` bảo toàn paragraph/explicit break trong table cell. Document `6a97984da2a8246ce9ccb17b` đã re-extract từ tệp gốc, trở lại `READY` ở attempt 2 và header hai cột giữ đúng các dòng thay vì flatten ngang.
- Viewer văn bản có liên kết User/Admin dùng chung presentation component: giữ nguyên mỗi canonical block và line break thay vì tự nối paragraph bằng heuristic; bỏ qua source font-size PDF bất thường dưới 7pt/trên 36pt; phân loại bảng theo hình dạng thành layout header/footer, key-value hoặc data. Khi bảng có `headers/normalized_rows`, viewer dựng từ canonical cells thay vì `rows` raw/debug, hỗ trợ group row/rowspan/colspan, sticky header và page provenance; nhờ vậy repair cột và repeated-header removal được phản ánh đúng trên UI. Bảng key-value không viền, label in đậm; data table có header và zebra rows; header hành chính 38/62 vẫn responsive. Style bold/italic/underline/alignment có trong canonical được bảo toàn và block căn giữa/phải không còn thừa first-line indent.
- Với XLS/XLSX nhiều sheet, viewer văn bản có liên kết của User/Admin hiển thị tab theo `sheet_name`, chỉ render và merge bảng trong sheet đang chọn; khi mở kết quả tìm kiếm, viewer tự chọn sheet chứa `element_id` nguồn nên không dồn hoặc ghép nhầm dữ liệu giữa các sheet.
- XLS/XLSX parser `2.0.1-used-range` bỏ các hàng/cột chỉ kéo dài `!ref` do định dạng nhưng không có giá trị hoặc formula, vẫn mở rộng tới biên merged cell có nội dung và không nhân bản master text sang các ô bị merge phủ. Viewer đồng thời cắt trailing empty columns và dựng lại colspan từ rich cells để dữ liệu canonical cũ như document `6a97ad25ad2c949847c51806` không còn 17 cột J–Z rỗng.
- Canonical source formatting hỗ trợ `runs` cho inline bold/italic/underline và block style gồm line spacing, space before/after, left/right/first-line indent. DOCX parser `2.3.0-ocr-media` giữ OOXML paragraph/run properties của `2.2.0` và bổ sung ảnh/OCR; PDF giữ emphasis/alignment cùng khoảng cách và indent suy ra từ layout; XLS/XLSX truyền cell style khi SheetJS cung cấp. Viewer User/Admin áp dụng cùng guard giới hạn, còn DOC cũ giữ fallback an toàn.
- Document PDF `6a8c5a7d4375e9d783360280` (`dkmh.pdf`) đã được đối chiếu bằng render bản gốc và re-extract từ private storage; hiện `READY` ở attempt 5 với parser `4.1.1-layout-physical+structure-2`, page geometry `594.95996 × 841.91998`, title/subtitle căn giữa, bảng thông tin `3 × 4` và bảng môn học `11 × 7` tách biệt.
- Document PDF `6a97a991300808d6827396fb` (`D22KTPM01.pdf`) đã được render/đối chiếu đủ hai trang và re-index; hiện `READY` ở attempt 3. Viewer projection có đúng 1 header, 1 group row, 55 data rows, không repeated header; row 11/55 lần lượt là `Trần Thanh Phương` và `Nguyễn Văn Cường`, row 55 giữ provenance page 2. Normalizer loại whitespace trước Unicode combining mark và nhánh re-index force-normalize từ raw rows để các rule migration mới áp dụng được cho canonical cũ.
- PDF extractor phát physical line riêng cùng bbox/font thay vì coi parser block là logical paragraph. `StructureNormalizer` chạy ngay sau extraction, chỉ nối continuation khi source order/type, trạng thái kết câu, chữ mở đầu và layout tương thích; không nối qua heading/list marker/table/page hoặc list item đã kết thúc. Khi nối dòng, gạch nối dính vào từ được coi là word-break, còn dấu gạch có khoảng trắng dùng nối hai vế được giữ khoảng trắng phía sau kể cả vế sau viết hoa. Marker cấp con `+`, `->`, `=>`, `➔`, `→` và ký tự mũi tên PDF U+F0E2 được nhận là list; tiêu đề dạng `a- ...:` được nhận đúng. Parser logical được nâng lên `structure-4`.
- Tài liệu Atlas `6a99a09e959461ce22d788b6` đã được audit ở trạng thái `READY` (4 trang/20 chunks): phát hiện câu bị tách tại dấu `–`, `a- ...:` sai loại, marker `+`/arrow sai loại và tên multipart mojibake. Tên metadata đã được sửa có điều kiện thành `NGƯỜI LÁI ĐÒ SÔNG ĐÀ.pdf`; canonical cần re-extract sau khi deploy parser mới.
- Validation sau thay đổi phân biệt dấu gạch/marker và filename UTF-8: lint, typecheck và production build PASS; 181 unit tests và 73 integration tests PASS.
- Physical IDs được giữ trong canonical `source_element_ids`; SemanticConverter và chunk tiếp tục mang các ID này để Search viewer định vị nguồn mà không dựa vào `chunk_index`.
- `document_extractions` lưu thêm `raw_structured_document` để audit physical output; `document_contents` giữ logical canonical output; `document_chunks` và embedding vẫn là dữ liệu dẫn xuất.
- Chunker hiện tại đã đúng structure-first: heading/table tạo boundary, paragraph ngắn chỉ gom trong semantic group, whole-block overlap được ưu tiên, fixed word windows chỉ dùng cho block quá giới hạn và mỗi normalized table row là atomic chunk. `CHUNK_SIZE_WORDS=700` là max word budget, không phải target/minimum/model tokens.
- Có CLI developer `npm run inspect:pipeline -- <file> [maxWords] [overlapWords]` xuất raw/physical/logical/semantic/chunk mà không ghi DB hoặc gọi embedding.
- Search UI giữ kết quả trái/viewer phải, collapse/expand theo document, excerpt mở rộng theo canonical source và mở viewer theo `document_id + element_ids`; query/nội dung highlight chỉ ở session storage.
- Validation gần nhất trước bổ sung hanging-indent: 106 unit tests và 67 integration tests PASS; kết quả gate cuối được ghi ở bàn giao.
- Bổ sung hanging-indent normalization theo tỷ lệ font cho wrapped list, continuation viết hoa có full-column evidence, numeric-hyphen subheading và grouping parent/child heading để tránh orphan chunk.
- Reprocess kiểm chứng document `6a965ad3cd58c02389d90cda`: `READY`, processing attempt 2, chunk count giảm 41 xuống 20; chunk đầu 175 từ giữ trọn title/author/section `I. TÁC GIẢ` và ba list item cùng provenance.
- Validation của mốc structure/search trước OCR: lint, typecheck, 134 unit tests, 68 integration tests và production build toàn workspace PASS.

### F04 — Chuẩn hóa bảng hậu extraction

- Thêm `TableNormalizer` giữa extractor và `document_contents`: NFC, normalize header, phân loại `group_header`/`data`, biểu diễn cell column/text/rowspan/colspan và giữ raw cells để đối chiếu.
- Repair rule 13-digit ID chỉ kích hoạt khi header có cột mã sinh viên/họ tên; text tên bị chia cell được nối trước NFC. Row mơ hồ không bị đoán và được đánh dấu `needs_review`.
- Sparse row có nhãn group hoặc span thật được biểu diễn bằng một merged cell; empty value thật vẫn là cell `1x1`.
- Bảng ở trang kế tiếp có cùng normalized header/schema được merge thành logical table; repeated header bị loại khỏi data rows, mỗi row có stable ID/page/source element/source row index.
- `SemanticConverter` chỉ đọc `normalized_rows` khi có và phát một `table_row` semantic block cho mỗi data row. `Chunker` giữ mỗi row thành một atomic chunk, không overlap row trước/sau, đồng thời lưu `table_id` và `source_row_ids`.
- Re-index từ nội dung cũ ghi lại normalized canonical `document_contents` bằng lease guard trước khi tạo embedding; Admin edit cũng tái-normalize trước compare-and-set.
- Geometry repair PDF chưa bật: PDF.js có word coordinates nhưng pipeline hiện loại word trong bbox bảng, còn bridge Camelot chỉ trả `table.data` và bbox toàn bảng, không trả cell boundary/word bbox/span.

### F06 — Tìm kiếm

- Search mã chữ-số có nhánh literal an toàn bên cạnh Mongo `$text`, nên truy vấn prefix như `D22` tìm được chunk chứa `D22KTPM01`; response đếm `occurrence_count` theo chunk và `meta.total_occurrences` thay vì giả mỗi lần xuất hiện là một kết quả độc lập.
- Chunk dẫn xuất lưu `element_ids`, `content_type`, `heading_path`, số/tên mục, `token_count`, document version và content revision; Search API/UI đưa provenance này ra sau khi lọc quyền.
- `document_contents` là source of truth cho nội dung có cấu trúc. Chỉnh sửa hoặc `POST /documents/{id}/process/reindex` chuyển document sang `PENDING`, rồi worker tái tạo chunk/embedding từ content revision hiện hành trước khi trả lại `READY`.
- Thêm `GET /api/v1/search` với validation strict, phân trang, filter phòng ban/danh mục/loại tệp và rate limit theo user.
- `MongoSearchRepository` lấy tập document `READY` có quyền bằng `DocumentAccessService` trước, sau đó mới chạy text query hoặc `$vectorSearch` với pre-filter `document_id`.
- Hỗ trợ `KEYWORD`, `SEMANTIC`, `HYBRID`; hybrid dùng RRF theo `SEARCH_RRF_K`, tie-break ổn định và loại trùng theo candidate key.
- Keyword tìm cả metadata document và nội dung chunk; một tài liệu có thể trả nhiều excerpt theo các vị trí khớp và `meta.total` đếm số match.
- Semantic/hybrid validate số lượng, dimensions và finite embedding; tập quyền rỗng không gọi Ollama; lỗi dependency trả 503 và keyword không bị phụ thuộc Ollama.
- Response không trả embedding/chunk đầy đủ/ACL/storage key; excerpt được làm sạch, giới hạn độ dài, ưu tiên trọn câu/mệnh đề, không cắt đôi từ và React render escaped.
- Chuẩn hóa readable text sửa các ranh giới parser làm dính trong excerpt hiện có và semantic text mới, đồng thời bảo toàn version/số thập phân/ngày/URL.
- Dấu ngoặc kép phân biệt ý định ở mọi mode: `"Sông Đà"` tìm tuyệt đối theo nguyên cụm và không trộn vector candidate, còn `Sông Đà` giữ cách tìm tương đối của mode đã chọn; HYBRID hợp nhất keyword/semantic theo RRF cho truy vấn không bao ngoặc.
- UI tìm kiếm nhiều tài liệu cũ tại `/search` và `/admin/search` đã được thay bằng redirect theo yêu cầu ngày 2026-09-07. Contract backend ba mode vẫn còn để không phá consumer API; giao diện hiện chỉ tìm nội dung keyword trong tài liệu đang mở.
- Khi mở từ Search, tài liệu xuất hiện trong panel phải nên form và kết quả Search không mất; bố cục desktop chia danh sách/viewer theo tỷ lệ 45/55 và màn hình hẹp xếp dọc. Panel embedded chỉ render bản văn bản có liên kết, không mang theo layout/metadata/thao tác/relation UI của trang chi tiết; viewer tìm element nguồn theo `element_ids` (fallback theo trang), rồi cuộn tới cụm khớp được tô nổi bật. Context mở kết quả và cụm highlight chỉ lưu tạm trong `sessionStorage`, không tạo relation/anchor chính thức và không đưa truy vấn lên URL.
- Search response trả định danh/chỉ số chunk an toàn sau lọc quyền và `total_matches`/`total_documents`; không giả metadata match thành chunk và vẫn không trả chunk đầy đủ hoặc embedding.
- Unit/integration test bao phủ ranking/RRF, nhiều chunk cùng document, provenance, invalid query, unauthenticated, ACL giữa phòng ban, trạng thái/deleted, filter, Ollama lỗi/embedding sai và rate limit.
- Validation toàn repository sau khi hoàn thiện P0 Search: lint/typecheck/build PASS; 99 unit test và 67 integration test PASS.

### Sửa thao tác trạng thái phòng ban — 2026-08-25

- Trang Admin cập nhật trực tiếp bản ghi sau khi `PATCH /departments/{departmentId}` thành công và chặn gửi lặp trong lúc yêu cầu đang chạy.
- Lỗi validation/conflict từ API được hiển thị trên trang, gồm trường hợp phòng ban còn User active hoặc tài liệu chưa xóa; không còn tình trạng thao tác thất bại nhưng không có phản hồi.
- Bổ sung integration test cho khóa/mở khóa thành công, trạng thái sai, User không đủ quyền và giữ nguyên conflict khi phòng ban đang được sử dụng.
- Validation toàn repository: lint, typecheck và build PASS; 96 unit test và 67 integration test PASS.

### Cải thiện chunking F04 — 2026-08-23

- Chunker gom các paragraph ngắn trong cùng section, giữ dấu ngắt đoạn trong `content` và tổng hợp provenance trang/element thay vì tạo một chunk cho từng element.
- Heading mở section mới và được lặp lại khi một section dài phải chia nhiều chunk; list và bảng giữ ranh giới cấu trúc riêng.
- Overlap ưu tiên paragraph hoàn chỉnh; block đơn lẻ quá dài vẫn dùng cửa sổ cố định để bảo đảm giới hạn.
- Bảng quá dài được chia theo hàng và lặp nhãn `Bảng dữ liệu:`; không ghép bảng với paragraph xung quanh.
- `SemanticConverter` giữ nguyên chữ của heading, truyền `heading_path` vào chunk và loại header/footer ngắn lặp y hệt ở vùng biên trên đủ nhiều trang; raw extraction không bị thay đổi.
- Bổ sung unit test cho paragraph merging, heading boundary/repetition, overlap nguyên đoạn, table boundary/row split và repeated-margin cleanup.
- Validation: lint, typecheck, 65 unit test, 42 integration test và production build đều PASS.

### F05 — Quản lý liên kết tài liệu
- Đã thêm model/DTO cho relations.
- Đã thêm `RelationService` (có logic chống vòng lặp cho loại quan hệ REPLACES) và `MongoRelationRepository`.
- Đã thêm endpoints `/api/v1/documents/:documentId/relations` (tạo/liệt kê quan hệ), DELETE `/api/v1/document-relations/:id`.
- Đã cập nhật workflow trích xuất nội dung PDF để xuất cấu trúc (`StructuredDocument`) với các phần tử `heading`, `paragraph`, `table` qua toạ độ X/Y bằng thư viện `pdf.js` (`pdf-parse`).
- Chuyển cấu trúc tài liệu sang các đoạn nội dung ngữ nghĩa (`SemanticConverter`) giúp cải thiện chất lượng embedding.
- Relation chính thức chỉ do Admin tạo; pipeline xử lý không tự phát hiện hoặc tự tạo liên kết.
- API/model/UI relation hỗ trợ đích là một tài liệu nội bộ hoặc URL tài liệu công khai HTTP(S); hệ thống không tải hay lập chỉ mục URL ngoài.
- Audit tạo/xóa relation lưu source ID, target ID và loại relation trong metadata.
- Tích hợp access control (chỉ xem được nếu user có quyền đọc).
- UI: đã tạo trang quản trị `/admin/documents/[documentId]` và trang cho user `/documents/[documentId]` để hiển thị chi tiết và quản lý các quan hệ tài liệu (REFERENCES, REPLACES, RELATED, ATTACHMENT).
- Typecheck, unit test và integration test PASS cho F05.

### Kiểm tra và sửa lỗi 2026-08-21

- Sửa viewer Admin/User để từ khóa của relation URL ngoài và mục relation trong danh sách mở đúng URL HTTP(S) ở tab mới với `noopener noreferrer`.
- Bổ sung trình chỉnh sửa bản văn bản có liên kết cho Admin: sửa nhiều trang, đoạn/tiêu đề/danh sách/bảng, định dạng block, sắp xếp và lưu/hủy.
- Điểm vào chỉnh sửa hiện được ẩn trên UI theo yêu cầu trực tiếp ngày 2026-08-21; implementation và API được giữ lại để có thể bật lại nhanh khi được yêu cầu.
- API `PATCH /documents/{documentId}/structured-document` validate body nghiêm, chặn User, kiểm tra document ID và dùng revision để trả `409` khi lưu từ phiên cũ.
- Bản chỉnh sửa cập nhật `document_contents.structured_document` và content revision; tệp gốc/raw extraction không đổi, còn chunk/embedding được tái tạo bất đồng bộ từ nội dung mới trước khi tài liệu trở lại `READY`.
- Kết quả sau sub-feature chỉnh sửa văn bản: lint/typecheck/build PASS; 58 unit test và 42 integration test PASS.
- Đồng bộ `ProcessingRepository` test double với contract structured-document mới.
- Sửa các lỗi lint trong extractor và dependency của React Hook tải danh sách tài liệu.
- Loại bỏ luồng tự tạo relation; bổ sung relation URL ngoài theo yêu cầu đã xác nhận và cập nhật `SCOPE_DEMO_1.md`, F05, Data Model, OpenAPI.
- Kết quả: lint/typecheck/build PASS; 58 unit test và 36 integration test PASS.

- Worker claim `PENDING` bằng lease/attempt, xác minh checksum, trích xuất PDF/DOCX/DOC/XLSX, lưu bản raw có checksum, chuẩn hóa tối thiểu và tạo chunk overlap kèm provenance/hash.
- Ghi đè phương thức chunking hỗ trợ cấu trúc theo element (`table` không bị cắt tùy ý nếu không cần thiết).
- Adapter Ollama gửi batch với timeout/backoff/retry hữu hạn; pipeline kiểm tra count, dimensions và số hữu hạn trước khi ghi.
- Chunk mang `processing_attempt`; repository kiểm tra lease trước/sau write, dọn attempt cũ, chống trùng bằng unique index và chỉ commit `READY` khi đầy đủ.
- Startup phục hồi lease hết hạn thành `FAILED/PROCESSING_STALE` và enqueue tài liệu `PENDING`; queue trong process khử trùng job cùng document.
- Metrics/log tối thiểu không chứa nội dung; parser, normalization, chunk, queue, embedding và recovery có unit test.

### F03

- Đã thêm model/DTO tài liệu, private local storage, MongoDB repository/index và đầy đủ endpoint list/detail/upload/download/update/delete/retry.
- Upload multipart stream vào tệp tạm có giới hạn bằng Multer; kiểm tra role Admin, extension/MIME/magic bytes, PDF mã hóa, cấu trúc/macro DOCX, kích thước, checksum SHA-256 và metadata trước khi tạo `PENDING`.
- Tên tệp UTF-8 trong multipart được sửa decode latin1 một cách lossless trước validation/lưu metadata; tên tiếng Việt không còn bị mojibake trên Node/Render.
- User list/detail/download dùng `DocumentAccessService`; Admin có thể quản lý mọi trạng thái chưa xóa.
- Audit đủ năm sự kiện F03; retry `FAILED` dùng compare-and-set nguyên tử, enqueue lỗi đưa tài liệu về `FAILED` an toàn.
- Soft-delete ẩn tài liệu ngay; cleanup storage/chunk/relation cập nhật `cleanup_pending`, giữ lỗi an toàn và hỗ trợ maintenance retry.
- UI `/admin/documents` hỗ trợ upload, trạng thái và retry; UI `/documents` chỉ list/download tài liệu trong quyền.
- Storage contract test và integration test bao phủ upload, validation/role, READY access, download, đổi quyền tức thì, retry đồng thời và cleanup lỗi.
- Worker trích xuất/chunk/embedding đã được nối ở phần mã nguồn F04.

### F02

- API phòng ban/danh mục hỗ trợ liệt kê, tạo, xem chi tiết và cập nhật; mã được trim/uppercase và giữ unique kể cả khi bản ghi inactive.
- User đã xác thực chỉ đọc được master data `ACTIVE`; Admin đọc cả inactive và backend độc lập chặn mọi thao tác ghi của User.
- Cây phòng ban kiểm tra parent tồn tại/active, tự tham chiếu và chu trình; không cho deactivate khi còn User active hoặc tài liệu chưa xóa.
- `DocumentAccessService` là nguồn logic chung cho `CONSUME`/`MANAGE`, bao phủ `PUBLIC`, `DEPARTMENT`, `RESTRICTED`, trạng thái User, `READY` và soft-delete.
- MongoDB filter adapter chuyển ID sang `ObjectId` và tạo filter quyền trước retrieval/count; relation target dùng lại đúng query builder này.
- Luồng list tài liệu production đã nối trực tiếp MongoDB ACL adapter, bảo đảm `department_id` và allowlist dùng BSON `ObjectId` thay vì chuỗi.
- Upload/update tài liệu kiểm tra category và owner department đang active; allowlist được khử trùng, kiểm tra department active/user tồn tại và giữ đúng invariant theo access level.
- MongoDB adapter bảo đảm index unique code và index danh sách phòng ban khi API khởi động.
- UI quản trị tối thiểu tại `/admin/departments` và `/admin/categories`; thao tác Admin chỉ hiện sau khi `/auth/me` xác nhận role, còn API vẫn kiểm quyền độc lập.
- OpenAPI bổ sung operation xem chi tiết theo yêu cầu F02; contracts dùng chung có DTO master data và enum quyền/trạng thái tài liệu.
- Test hiện có 39 unit và 24 integration, không cần kết nối Atlas để chạy lặp lại.

### F01

- API `POST /auth/login`, `GET /auth/me`, `GET|POST /users`, `GET|PATCH /users/{userId}` và `PATCH /users/{userId}/status` đúng contract.
- Username được trim/lowercase; body/query/path được validate strict và field thừa bị từ chối.
- Mật khẩu hash bằng bcrypt; JWT có `sub`, `role`, `token_version`, `iat`, `exp`, `jti` và `department_id` khi có.
- Mỗi request bảo vệ tải lại User, kiểm tra `ACTIVE` và `token_version`; thay password/role/department hoặc status thu hồi token cũ.
- Backend chặn User thường khỏi `/users*` và bảo vệ Admin hoạt động cuối cùng khỏi bị khóa/hạ role.
- MongoDB adapter cho `users`, `departments`, `audit_logs`; tạo unique/index theo Data Model khi API khởi động.
- Có tùy chọn `MONGODB_DNS_SERVERS` để xử lý môi trường Node không phân giải được DNS SRV của Atlas; giá trị được validate là danh sách địa chỉ IP.
- Rate limit login lấy từ environment; audit không chứa password hoặc JWT.
- UI có màn hình đăng nhập và trang Admin tối thiểu để liệt kê, tạo, khóa/mở khóa tài khoản.
- Test dùng repository in-memory, không phụ thuộc Atlas hoặc thứ tự chạy: 10 unit và 13 integration tests (gồm 4 integration tests nền F00).
- Có lệnh `npm run seed:demo-users` để nạp idempotent `admin` và `user_tchc`/phòng `TCHC`; mật khẩu bắt buộc lấy từ environment. Hai credential đã được xác minh đăng nhập thành công qua `AuthService` với Atlas.

### F00

- Khởi tạo npm workspaces cho `apps/web`, `apps/api` và `packages/contracts`.
- Cấu hình TypeScript strict, ESLint không warning, Prettier, Jest và build theo dependency order.
- API production/dev chạy được; Web và API được khởi động đồng thời qua `npm run dev`.
- Validate environment tập trung ngay khi API khởi động, không hard-code secret/model/timeout/Top K trong source.
- Có request ID, structured logging không ghi query/body/header nhạy cảm, CORS allowlist, JSON parser, 404 và error handler chuẩn.
- Có `GET /api/v1/health` public đúng OpenAPI.
- Có interface `StorageProvider`, `EmbeddingProvider`, `LlmProvider` và `ProcessingQueue`.
- Unit test bao phủ config hợp lệ, biến bắt buộc bị thiếu và giá trị số sai miền.
- Integration/security test bao phủ health, 404, malformed JSON, CORS, không lộ stack và request ID nhất quán.

## Bước tiếp theo

1. Rotate MongoDB credential từng xuất hiện trong `.env.example` nếu credential đó đã từng có hiệu lực.
2. Cung cấp ít nhất một tệp (PDF, DOCX, DOC, hoặc XLSX) có provenance/verification trong manifest, rồi chạy pipeline thật tới `READY` trên Atlas.
3. Tạo Atlas Vector Search index theo `docs/HANDOFF.md` và xác nhận dimensions khớp model Ollama.

## Blocker

- PDF rendition Office cần acceptance bằng LibreOffice thật trên host/container vận hành; test tự động hiện dùng converter giả để kiểm tra API, ACL và trạng thái mà không phụ thuộc binary hệ thống.
- Không có blocker mã nguồn cho F01; snapshot GitHub dùng lịch sử sạch, không chứa commit cũ có credential.
- Không có blocker mã nguồn cho F02. Test integration MongoDB xác minh filter BSON/ObjectId dùng trong production adapter; chưa chạy thao tác ghi thử lên Atlas để tránh làm thay đổi dữ liệu ngoài workspace.
- Việc vận hành còn lại ngoài source: rotate credential có dạng thật từng xuất hiện trong `.env.example`; việc này cần quyền MongoDB Atlas và không được AI tự thực hiện.
- Integration test dùng adapter in-memory có cùng contract repository; kết nối và lệnh `ping` bằng production artifact tới Atlas đã PASS trong lượt này.
- F04 chưa thể chuyển `DONE`: `data/demo/documents.csv` có 25 dòng `PENDING_DOWNLOAD`, không có tệp nguồn trong repository. Tự tải/đổi manifest thuộc luồng thu thập, xác minh dữ liệu F09 và không được giả định trong F04. Phải đợi bước 2 của mục Bước tiếp theo.
- F06 đã hoàn thành ở mức source và fixture xác định; chưa chạy acceptance semantic/hybrid trực tiếp trên Atlas vì chưa có document nguồn đã xác minh đạt `READY` và cần xác nhận Atlas Vector Search index ở môi trường vận hành.
- F07 đã hoàn thành ở mức source/test nhưng chưa chuyển `DONE`: chưa có tài liệu nguồn `READY` và `rag_questions.csv` ở trạng thái `VERIFIED` để đo citation validity, no-answer accuracy và groundedness; chưa chạy end-to-end Atlas + Ollama embedding + Gemini thật. Việc gọi Gemini thật còn cần xác nhận chủ dữ liệu đã chấp thuận gửi question/chunk đã lọc quyền ra Google.
- F08 không còn blocker mã nguồn. Cần xác nhận startup tạo/backfill TTL index trên MongoDB môi trường vận hành; TTL của MongoDB chạy bất đồng bộ nên việc xóa vật lý không xảy ra chính xác ngay tại thời điểm hết hạn.

## File liên quan

- `package.json`, `tsconfig.base.json`, `.env.example`, `.gitignore`.
- `scripts/dev.mjs`.
- `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/config/env.ts`.
- `apps/api/src/common/`, `apps/api/src/infrastructure/`, `apps/api/tests/`.
- `apps/web/src/app/`.
- `packages/contracts/src/index.ts`.
- `apps/api/src/domain/auth/`, `apps/api/src/interfaces/http/`.
- `apps/api/src/domain/access/`, `apps/api/src/domain/masterData/`.
- `apps/api/src/infrastructure/mongodb/`.
- `apps/api/src/scripts/`, `apps/api/tests/unit/demoUsersConfig.test.ts`.
- `apps/api/tests/unit/authService.test.ts`, `apps/api/tests/integration/auth.test.ts`.
- `apps/api/tests/unit/documentAccessService.test.ts`, `apps/api/tests/unit/masterDataService.test.ts`.
- `apps/api/tests/integration/documentAccessFilters.test.ts`, `apps/api/tests/integration/masterData.test.ts`.

## Kết quả kiểm tra F00

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (4 tests)
npm run test:integration  PASS (4 tests)
npm run build             PASS
API production health     PASS
```

## Kết quả kiểm tra F01

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (10 tests)
npm run test:integration  PASS (13 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
Atlas connection + ping   PASS
seed:demo-users lần 1/2   PASS (không tạo trùng)
Demo credential login     PASS (ADMIN và USER/TCHC)
```

## Kết quả kiểm tra F02

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (34 tests)
npm run test:integration  PASS (20 tests)
npm run build             PASS
```

## Kết quả kiểm tra F03

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (39 tests)
npm run test:integration  PASS (24 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
```

## Kết quả kiểm tra F04

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (53 tests)
npm run test:integration  PASS (24 tests)
npm run build             PASS
npm audit --omit=dev      PASS (0 vulnerabilities)
Ollama embedding local    PASS (1 vector, 768 dimensions, finite)
PDF/DOCX/DOC/XLSX parser  PASS
Manifest READY            BLOCKED (chưa có tệp nguồn thực sự)
```

## Kết quả kiểm tra F06

```text
npm run lint              PASS
npm run typecheck         PASS
npm run test              PASS (96 tests)
npm run test:integration  PASS (66 tests)
npm run build             PASS (`/search` và `/admin/search` là redirect tĩnh)
Atlas semantic acceptance BLOCKED (phụ thuộc document READY/index vận hành)
```
# Cập nhật pipeline structure-first (2026-08-24)

- Parser version 2 phân đoạn PDF theo dòng/layout/font trước khi ghép paragraph; DOCX/DOC giữ heading/list/table; XLS/XLSX giữ sheet/range/row/cell/formula/merge mà không flatten qua CSV.
- Chunk giữ `element_ids`, loại nội dung, hierarchy, provenance spreadsheet, `word_count`, version/revision; `document_contents` tiếp tục là source of truth và chunk là dữ liệu dẫn xuất.
- Admin có endpoint re-extract từ tệp gốc cho dữ liệu cũ đã flatten: `POST /documents/{documentId}/process/reextract`.
# Public Share / Audio — đối chiếu 2026-10-06

- Đã đối chiếu kế hoạch tại `ke-hoach-public-share-audio.md`; nhiều phần public/share đã có trong working tree trước lượt này.
- Sub-feature mới: TtsNormalizer và sửa DocumentSpeechService để không chấp nhận raw text cũ khi structured content hiện tại tồn tại; không đọc lặp raw/normalized table rows hoặc metadata kỹ thuật.
- Thêm hai unit test cho stale content và nguồn bảng/metadata. API integration hiện có bao phủ body không hợp lệ, anonymous, forbidden và not found; unit test hiện có kiểm tra cache/gửi lại đồng thời.
- Chưa có DocumentAudio bền vững, generation lifecycle hoặc share audio permission. Public Web Speech vẫn chưa đáp ứng kiến trúc Audio được lưu.
- Không thay hợp đồng API/data model, dependency hoặc cách vận hành; không thay pipeline RAG. Không triển khai target_element_id theo quy tắc liên kết toàn tài liệu.
- Kiểm tra lượt này: lint PASS; typecheck PASS; unit 342/342 PASS (46 suites); integration 129/129 PASS (13 suites); build PASS. Unit extractor có cảnh báo Camelot spawn EPERM và dùng fallback; không xác nhận tích hợp provider/storage thật hoặc nghiệm thu trình duyệt.

## Khôi phục ElevenLabs bên cạnh Piper (2026-10-06)
Đã thêm catalogue hai engine và bật ElevenLabs local bằng cấu hình có sẵn. Admin chọn giọng để tạo Audio Version lưu private; không fallback. Quyền nghe/tải giữ nguyên và Play không gọi TTS. Lint PASS; typecheck PASS; unit 385/51 suites PASS; integration 137/13 suites PASS. Build PASS (chạy ngoài sandbox do Next.js spawn EPERM trong sandbox). Test thêm audioSpeechProvider (6), env ElevenLabs (4), integration manager-only multi-engine (1). Không gọi thử API ElevenLabs thật, chưa nghiệm thu Browser/Atlas/private storage thật. Không thêm dependency, commit, push hoặc deploy.

## F03.3 — Chỉnh giao diện tab Âm thanh (2026-10-06)
- Khung quản lý luôn hiển thị cho Admin, có nhãn trạng thái, nhóm giọng Piper/ElevenLabs, nút tạo/xóa cạnh chọn giọng và thông tin phiên bản đã lưu. Bỏ hiển thị ID người tạo khỏi giao diện.
- Căn cùng chiều rộng với player navy, giảm khoảng trống giữa các khung, bổ sung thông báo và bố cục responsive cho điện thoại. Không đổi API/quyền/generation.
- File sửa: apps/web/src/components/DocumentAudioPlayer.tsx và apps/web/src/app/styles.css. Chạy bộ kiểm thử hiện có; không thêm test mô phỏng CSS. Chưa nghiệm thu trực quan trong Browser.
- Validation: lint PASS; typecheck PASS; unit 385 tests/51 suites PASS; integration 137 tests/13 suites PASS; build PASS; diff --check cho các file sửa PASS.

## F03.3 — Giữ bản cũ và chỉnh typography tab Âm thanh (2026-10-06)
- Tạo lại giữ các bản READY cũ; nội bộ chọn nghe lại, ADMIN xóa bản đang chọn. Public dùng READY mới nhất hợp lệ, giữ bản trước khi đang tạo/lỗi. CAS/lease bảo vệ xóa riêng, bản khác giữ nguyên ID/file; xóa tài liệu/DELETE gốc dọn tất cả. Giới hạn số bản cấu hình, không auto-delete.
- Tiêu đề Bản đọc tài liệu/Phiên bản âm thanh dùng font kế thừa, cỡ/chữ thường đồng bộ tab. Ô giọng đọc, tạo lại, xóa cùng chiều rộng/cao desktop; mobile chọn giọng trên hai nút bằng nhau.
- Cập nhật contracts/OpenAPI/Data Model/feature/ADR-030/security/architecture/handoff/map. Thêm unit history/limit/delete/recovery/fencing và integration validation/auth/role/ACL/not-found/replay delete. Kết quả: lint PASS; typecheck PASS; unit 391 tests/51 suites PASS; integration 138 tests/13 suites PASS; build PASS. Chưa nghiệm thu trực quan Browser, Atlas/storage thật. Không commit/push/deploy.

## ElevenLabs: hiển thị đúng lỗi upstream (2026-10-06)
- Đã gọi thử endpoint with-timestamps bằng key cấu hình local với câu thử ngắn, không gửi nội dung tài liệu. Kết quả HTTP 401, detail.status=quota_exceeded, không có audio; đây là lỗi hạn mức/credit hoặc giới hạn API key. Chưa thể xác nhận generation thật thành công khi hạn mức chưa được phục hồi.
- ElevenLabsSpeechProvider ánh xạ mã lỗi allowlist thành thông báo tiếng Việt cố định: quota, key, quyền, voice/model, gói tài khoản, quá tải. Không đưa upstream message/key/nội dung vào log hoặc metadata. DocumentAudioService chỉ lưu message của ElevenLabsSpeechError; lỗi khác vẫn được che bằng thông báo an toàn.
- File sửa: apps/api/src/infrastructure/elevenlabs/ElevenLabsSpeechProvider.ts; apps/api/src/domain/documentAudio/DocumentAudioService.ts; tests unit provider/service và integration publicDocumentShare. Không đổi API/schema hay key/model/giọng. Giao diện có sẵn đọc error từ status; bản READY cũ vẫn nghe được khi quota failure.
- Lint PASS; typecheck PASS; unit 403 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS; diff --check PASS. Chưa commit/push/deploy.

## ElevenLabs — đối chiếu credit khả dụng thực tế (2026-10-06)
- Người dùng báo tài khoản/API vẫn hoạt động và hiển thị 100% credit. Kiểm tra lại bằng đúng key trong .env: API origin https://api.elevenlabs.io, model eleven_v4; không có process override key hoặc key trùng trong .env. Cả POST thường và with-timestamps cùng trả 401 quota_exceeded.
- Phân tích riêng các số trong thông báo upstream: quota 10000, còn 8 credit, câu thử cần 9 credit. Không đủ credit khả dụng cho request này; chưa chứng minh tài khoản người dùng đang xem là cùng workspace/key, và không khẳng định credit bằng 0. Không gửi nội dung tài liệu, không in key/raw message, không đổi key/model/giọng.
- Sửa ElevenLabsSpeechProvider để thông báo quota là không đủ cho request; nếu upstream có số hợp lệ, hiển thị còn bao nhiêu/cần bao nhiêu. Chỉ nhận số nguyên an toàn, không lưu thông điệp thô; thiếu/unsafe số dùng mẫu chung. Thêm 2 provider unit tests và mở rộng integration quota error; các bản READY không bị xóa.
- Lint PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS. Typecheck PASS; build PASS; diff --check PASS. Không tạo audio thành công bằng key hiện tại; chưa commit/push/deploy.

## Tab Âm thanh — bỏ thông báo nhận yêu cầu (2026-10-06)
- DocumentAudioPlayer.tsx không hiển thị dòng nhận yêu cầu sau POST tạo/tạo lại theo yêu cầu người dùng. Giữ thông báo sau DELETE. Chỉ chỉnh giao diện, không đổi API hoặc lưu trữ.
- Không thêm test cho chỉnh sửa text nhỏ; chạy kiểm thử hiện có. Lint/typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS; diff --check PASS.

## Audio deployment — ElevenLabs, không VAIS1000 (2026-10-06)
- Đã đổi .env local thành TTS_ENABLED=false, ELEVENLABS_TTS_ENABLED=true; không sửa key/voice/model/bí mật. .env.example và HANDOFF hướng dẫn Render cùng hai flag. Không cần cài native Piper/model và catalogue runtime chỉ còn ElevenLabs. Adapter/module cũ không xóa, không được nạp model khi disabled; bản đã lưu giữ nguyên.
- Không đổi API/schema/UI. Cập nhật ADR-031/scope/feature/handoff; chưa đổi Environment Render, commit/push/deploy. Key local vẫn được báo còn 8 credit và câu thử cần 9, cần đủ hạn mức trước khi generation thành công. Quality gates: lint PASS; typecheck PASS; unit 405 tests/51 suites PASS; integration 139 tests/13 suites PASS; build PASS. Không thêm test cho chỉnh sửa flag vì test env/composite/integration ElevenLabs-only đã có.
## F07 — Định dạng phản hồi chatbox (2026-11-10)

- Thêm `AnswerContent.tsx`/`answerPresentation.ts`, gắn vào câu trả lời mới và lịch sử trong `QuestionAnswerView.tsx`; CSS phạm vi `.rag-answer-content` trong `styles.css`. Nhận diện paragraph/heading/list/quote/code và bảng Markdown, chữ đậm/nghiêng. Bảng có tiêu đề, số dòng/cột, zebra, căn cột và vùng cuộn focus được, dùng token Sáng/Tối.
- Không thêm dependency, không đổi backend/API/schema/prompt/quyền hoặc cách vận hành. Giữ các thay đổi có sẵn trong working tree. Cập nhật F07 và CODEBASE_MAP; HANDOFF không đổi vì vận hành giữ nguyên.
- Thêm 8 unit test trong `apps/api/tests/unit/answerPresentation.test.ts`: nội dung hỗn hợp, bảng/căn cột/ô trống, escaped pipe/code, bảng lỗi không mất dữ liệu, fenced code, rỗng/replay và HTML/link literal. Các integration RAG/Agent/history hiện có tiếp tục bao phủ validation, anonymous, forbidden, not found và session/replay; sub-feature này không thêm endpoint.
- Validation: lint PASS; typecheck PASS; unit 618/618 (64 suites) PASS; integration 224/224 (14 suites) PASS; build PASS. Sau sửa cuối chạy lại parser 8/8 PASS, lint PASS, build PASS. Kiểm tra render React SSR bảng/thead/scope/căn cột/strong/list/keyboard focus/escape HTML/link và dấu định dạng chưa đóng PASS. Unit extractor có cảnh báo Camelot spawn EPERM, suite vẫn PASS bằng fallback hiện có.
- Chưa nghiệm thu trực quan/responsive trong trình duyệt: CUA báo browser access host unavailable. Chưa commit/push/deploy.
## F04 — Tiến độ, xử lý file lớn và bản đọc có cấu trúc (2026-11-10)

- Triển khai một sub-feature F04 gồm vòng đời xử lý nền có thể theo dõi và bản trình bày nội dung sau xử lý. Progress upload là byte thật; progress phân tích là estimate theo stage, có số trang đã bóc tách/số đoạn đã lưu. Chỉ worker commit READY mới báo 100%.
- Worker sweep backlog Mongo độc lập request/JWT/browser, queue giới hạn concurrency; heartbeat gia hạn lease và guard owner/attempt/expiry/deletion. Hết lease tự requeue có giới hạn, vượt ngưỡng FAILED để Admin retry. Canonical checkpoint và embedding batch checkpoint được dùng lại khi content hash/model/dimensions/fingerprint (enabled/document prefix) hợp lệ. PDF helper có timeout và tệp tạm UUID. Không đổi giới hạn upload, provider hoặc dependency.
- Tab Nội dung Admin/User tự dàn theo heading hoặc nhóm trang, mục lục, metadata trang nguồn, typography/bảng cuộn; hiện trước 8 mục, mở đầy đủ khi tìm kiếm. Không sửa chữ/thứ tự/raw/canonical; bỏ UI merge bảng thô làm mất normalized rows. Public reader không bật chế độ reflow.
- Mã API sửa: `apps/api/src/{app.ts,server.ts,config/env.ts}`, `domain/documents/types.ts`, `domain/processing/{types.ts,ProcessingService.ts,TextExtractor.ts}`, `infrastructure/mongodb/{documentRepository.ts,processingRepository.ts}`, `infrastructure/queue/InMemoryProcessingQueue.ts`. Thêm `infrastructure/queue/ProcessingWorker.ts`. Thêm field contract ở `packages/contracts/src/index.ts`; thêm cấu hình mẫu `.env.example`.
- Mã Web sửa: `apps/web/src/app/admin/documents/{page.tsx,[documentId]/page.tsx}`, `apps/web/src/app/documents/[documentId]/page.tsx`, `apps/web/src/app/styles.css`, `StructuredDocumentSheetView.tsx`, `StructuredDocumentPresentation.tsx`. Thêm `apps/web/src/components/{DocumentProcessingStatus.tsx,documentReadingLayout.ts}`.
- Tests thêm/sửa: unit `processingService`, `processingQueue`, `processingWorker` (mới), `processingRepository` (mới), `documentReadingLayout` (mới), `documentDto`, `env` — tăng 29 ca, gồm throttle ghi tiến độ cho file nhiều trang. Integration `documentManagement` thêm 1 ca upload thực qua HTTP + ProcessingService/queue, JWT hết hạn nhưng worker hoàn thành, đăng nhập lại đọc 100%, cùng auth/ACL/invalid path/not-found/retry conflict; giữ kiểm tra backend thay vì dựa vào nút UI.
- Cập nhật Scope, F03/F04, ADR-037, Architecture, OpenAPI, Data Model, Handoff, Codebase Map. API chỉ thêm progress readOnly cho Admin sau ACL, không trả lease/checkpoint; metadata đầu vào không đổi. Các thay đổi có sẵn trong working tree được giữ nguyên; chưa commit/push/deploy.
- Validation: lint PASS không warning; typecheck PASS; unit 647/647 (67 suites) PASS; integration 225/225 (14 suites) PASS; build cuối PASS ngoài sandbox (sandbox chặn Next.js spawn EPERM). OpenAPI YAML parse/schema PASS; React SSR progress/units/semantics, reader tải từng phần/tìm kiếm mở đủ và public opt-in PASS; diff --check các file trong phạm vi PASS.
- Giới hạn nghiệm thu: chưa đo hiệu năng/RAM trên file lớn thật hoặc Mongo Atlas/Ollama production; chưa nghiệm thu trực quan trình duyệt. Tác vụ không chạy khi host sleep/tắt; cần host liên tục và storage bền vững. Khi restart, job PROCESSING chờ lease hết hạn trước khi được reclaim; extraction dở trước checkpoint phải chạy lại. Test parser có cảnh báo Camelot không khả dụng và dùng fallback hiện có, suite vẫn PASS. Hướng dẫn cấu hình/restart/retry ở HANDOFF.
## F04 — Tối ưu OCR CPU/GPU và bỏ thông báo dài (2026-11-10)

- Bỏ đúng dòng “Phân tích đang chạy trên máy chủ, độc lập với phiên đăng nhập. Tiến độ là ước tính theo công đoạn.” tại chi tiết Admin; giữ trạng thái và thanh phần trăm.
- Thêm bounded OCR pipeline: CPU dựng/nén JPEG bằng encoder native bất đồng bộ khi Ollama nhận dạng trang khác; prefetch mặc định2, inference toàn process mặc định1. PDF.js server renderer hiện có mở lazy một lần/file, dọn tài nguyên từng trang và đóng sau drain, tránh lỗi `Image is not defined` của legacy pdf-parse khi render JPEG. Không đổi parser text/layout, độ phân giải, prompt, giới hạn trang/ảnh hoặc provider/model.
- Kết quả giữ slot trang nguồn dù OCR hoàn tất lệch thứ tự; counter tiến độ tính trang đã hoàn tất. Render/inference lỗi phải fail extraction, không công bố thiếu trang; semaphore được giải phóng cả khi lỗi/retry. Runtime OCR riêng gồm context/CPU threads/GPU layers/keep-alive; done_reason=length bị từ chối thay vì lưu text bị cắt.
- Máy local: i5-10500H 6 nhân/12 luồng, GTX1650 Max-Q4GB. Đã đặt `.env` OCR prefetch2/inference1/context4096/threads6/GPUauto/keepalive300s, không đổi secrets hoặc cấu hình RAG/Summary. `ollama ps` thực báo model qwen3.5:4b 50%CPU/50%GPU, context4096; nvidia-smi khoảng2621MiB. Ảnh thử tự tạo nhận đúng marker, lượt nóng1,1–1,8s; PDFscan JPEG2trang nhận đúng2/2, các lượt3,9–9,3s. Lượt ảnh đầu17,9s có nạp model; không dùng số này để khẳng định hệ số tăng tốc.
- Mã sửa: `apps/api/src/domain/processing/{TextExtractor.ts,DocumentMedia.ts}`, `apps/api/src/infrastructure/ollama/{OcrProvider.ts,createOllamaProviders.ts}`, `apps/api/src/{app.ts,config/env.ts}`, `apps/web/src/app/admin/documents/[documentId]/page.tsx`, `.env.example` và `.env` local ignored. Mã mới `apps/api/src/domain/processing/OcrPipeline.ts`. Không thêm dependency/API/schema. Cập nhật featureF04, Architecture, Handoff, CodebaseMap, CurrentState; giữ các thay đổi có sẵn, chưa commit/push/deploy.
- Tests: thêm `ocrPipeline.test.ts`, mở rộng `pdfOcrFallback`, `ocrAndDocumentMedia`, `ollamaRuntime`, `env`; `setupEnv` cố định thông số trung lập tránh phụ thuộc `.env` máy thật. Tăng20 unit cases về prefetch/backpressure/CPU-GPU overlap/giữ trang/cleanup/error/truncated output/validation. Các integration media/document hiện có tiếp tục bao phủ valid/invalid/auth/ACL/not-found/conflict, không thêm endpoint.
- Lint PASS không warning; typecheck PASS; unit667/667 (68 suites) PASS; integration225/225 (14 suites) PASS; build cuối PASS ngoài sandbox theo quyền build đã có; diff --check file trong phạm vi PASS. Smoke local thực adapter+extractor+PDF.js+Ollama PASS, không dùng nội dung doanh nghiệp. Chưa benchmark file scan lớn thật hoặc nghiệm thu browser; cần restart API để áp dụng, không restart Ollama hoặc dừng job đang chạy trong lượt này.
## F07 — Chỉnh ô nhập câu hỏi theo ảnh phản hồi (2026-11-11)

- Sửa `apps/web/src/components/QuestionAnswerView.tsx` và `apps/web/src/app/styles.css`. Textarea dùng một dòng ban đầu, tự giãn từ44px đến160px và cuộn khi nội dung dài. Khung ngoài cung cấp viền focus, giải quyết outline chồng do rule focus toàn workspace. Nút gửi44px dùng nền xanh khi có nội dung, màu trạng thái disabled khi rỗng, căn đáy với ô nhập. Gắn hướng dẫn bàn phím và bộ đếm bằng aria-describedby.
- Đã kiểm tra trực tiếp Chrome tại `/admin/ask` với câu hỏi thử, nhiều dòng, Shift+Enter, nội dung dài và xóa nội dung. Chiều cao quan sát44px khi rỗng,68px với2dòng,160px khi dài. Textarea focus có outline none và khung ngoài giữ focus ring. Nút gửi bật với nội dung, tắt khi rỗng. Đã xóa nội dung thử khỏi trang sau kiểm tra. Ảnh kết quả lưu `tmp/qa-composer-after.jpg`.
- Dùng các suite hiện có và kiểm tra tương tác trên browser cho phần thay đổi giao diện này. `npm run lint` PASS, `npm run typecheck` PASS, `npm run test` PASS667/667 trong68suites, `npm run test:integration` PASS225/225 trong14suites, `npm run build` PASS. Jest trong sandbox gặp EPERM khi ghi cache, lượt chạy lại ngoài sandbox PASS. Diff check các file sửa PASS.

## Rà soát giao diện 21/12/2026

Thu gọn kho tài liệu, hộp thoại, bảng và hỏi đáp. Bổ sung lọc liên kết, tìm trong trang lịch sử, lọc thông báo chưa đọc, mở nguồn theo trang và trình đọc PDF dự phòng. RAG ưu tiên đoạn khớp thời lượng trong từng tài liệu. Cần kiểm tra lại LH-02, LH-11 và LH-25 trên VPS với tệp gốc và mô hình thực.

## Kiểm tra UI/UX lần 2 (21/12/2026)

- Cập nhật biểu mẫu gửi, duyệt, chia sẻ, quản lý phòng ban và tài khoản. Ngày bắt đầu hiệu lực do API xác định theo giờ Việt Nam.
- Lịch sử có tìm kiếm theo tiêu đề, ghim, đổi tên, ẩn và hoàn tác. Có thể điều chỉnh chiều rộng trên máy tính.
- Truy xuất ưu tiên điều kiện thời lượng trong hàng bảng. Cần kiểm tra lại câu trả lời với mô hình thật và các bản xem trước trên máy triển khai.

## Kiểm tra UI/UX lần 3 (22/12/2026)

- Khung hỏi đáp giới hạn trong viewport, cuộn tin nhắn và lịch sử riêng. Mobile dùng dialog, giữ vùng soạn thảo. Dùng màu nhập liệu và focus chung cho hai giao diện.
- Form gửi và tải tệp cuộn ở phần nội dung, có ngày hết hạn tùy chọn theo dd/MM/yyyy. Kiểm thử API xác nhận ngày duyệt được sử dụng cho bản nhân viên gửi.
- Trang /shares dùng GET /documents với bộ lọc READY và sao chép URL nội bộ, không tạo chia sẻ công khai. Danh sách dùng thẻ trên mobile. Tinh gọn công cụ quản trị và các bảng.
- Đã chạy Chrome với dữ liệu mô phỏng Admin/User và API kiểm thử riêng. Chưa kiểm chứng thiết bị có bàn phím ảo, tệp thật hay triển khai VPS. Không thay đổi phân quyền.

## Kiểm tra UI/UX lần 4 (22/12/2026)

- UX4-36 giới hạn ô ngày gốc trong nút lịch và giữ vòng Tab hai chiều trong hộp thoại. Chrome ở bốn kích thước, hai giao diện sáng/tối không ghi nhận tràn ngang biểu mẫu. Đã chọn ngày qua lịch và kiểm tra ngày nhuận, ngày trước hiệu lực và hạn trống.
- UX3-07 gom thao tác phụ trên hàng bản gửi của nhân viên. Hàng thông thường cao 73 px trên desktop khi đóng lịch sử. UX3-17 chỉ ẩn cột mô tả khi toàn bộ danh mục hiển thị thiếu mô tả.
- Đã kiểm tra sáu mục P1, lưới có tiêu đề dài và thao tác lịch sử bằng Chrome với API mô phỏng. Lint, typecheck, build, 1.524 kiểm thử đơn vị và 780 kiểm thử tích hợp đều đạt.
- UX3-35 mới kiểm tra từng phần. Đã đọc DOCX, PDF, XLSX mẫu và phát âm thanh VieNeu. OCR nhận sai một dấu tiếng Việt. Cần kiểm tra liên tục từ gửi đến duyệt, xử lý và hỏi đáp có nguồn với dịch vụ thật trước khi triển khai.

## Kiểm tra bản đọc lần 8

- Cho phép xem tệp gốc PDF/DOC/DOCX dù bản đọc trích xuất đã được chỉnh sửa. Bản đọc đã chỉnh sửa vẫn mở mặc định. Giữ kiểm tra quyền, trạng thái và phiên bản của dịch vụ preview.
- Gắn liên kết trong nội dung bằng mã hoặc tiêu đề chính tài liệu đích thuộc quan hệ đi ra có quyền đọc. Không dùng ghi chú quan hệ làm nhãn khớp.
- Bỏ kết quả Camelot gộp một cột trước khi loại các đối tượng chữ. Trích xuất LH-11 từ tệp gốc cục bộ phục hồi 12 hàng, 4 cột. SSH Linode bị từ chối nên chưa xác minh được file, journal hoặc cấu hình ở đó.

## 2026-12-23 — Reader round 10 (local)
- Admin routes wait for /auth/me before mounting children. Users return to /documents.
- Legacy unedited PDF tables with aligned headers and consistent row widths recover on read. Ambiguous multiline tables require source extraction with Camelot text coordinates. No migration or reindex runs automatically.
- Local regression passed. Production storage, backups, authenticated preview and download remain unverified.

## UI/UX lần 14

- Trình đọc đối chiếu trích dẫn bằng đoạn liên tục theo trang; tìm kiếm từ khóa giữ cơ chế riêng. Không sửa retrieval, câu trả lời hoặc DeepEval.
- User xem được diff khi có quyền với cả hai phiên bản. Tệp lưu trước khi có ACL snapshot được xử lý theo quyền Admin. Kho công bố loại bản chờ duyệt, từ chối và hủy gửi.
- Giới hạn tải đồng bộ qua API và hiển thị MiB. Thay đổi cấu hình proxy production cần được phê duyệt riêng.
- Cập nhật mã tự sinh, bộ lọc/preview hàng chờ, danh sách cá nhân trong Hồ sơ, thông tin tác giả, hiệu lực, liên kết, chia sẻ nội bộ, sidebar, thẻ và xếp hạng. Giữ căn lề mẫu UX14-01.
