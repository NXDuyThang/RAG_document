# Current State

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
