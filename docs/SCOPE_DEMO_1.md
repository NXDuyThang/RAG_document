# Phạm vi Demo 1

### Duy trì phiên khi người dùng thao tác

Phiên nội bộ tiếp tục hoạt động khi người dùng thao tác trên hệ thống. API cấp JWT mới trước khi JWT hiện tại hết hạn, dùng cùng mã phiên. Phiên tự hết hạn sau 5 phút bất hoạt. Đăng xuất chủ động, khóa tài khoản và thay đổi phiên bản token tiếp tục thu hồi quyền truy cập. Xem F01.

### Tiếp tục hội thoại trong tab Hỏi đáp tài liệu

Tab Hỏi đáp của từng tài liệu khôi phục cuộc trò chuyện đang dùng khi tải lại trang, chuyển mục hoặc mở lại tài liệu trong cùng trình duyệt và tài khoản. Bước diễn giải truy vấn có bộ lọc một tài liệu dùng tối đa 10 lượt và 12.000 ký tự lịch sử theo mặc định. Hỏi đáp chung dùng giới hạn riêng. Xem F07.

### Hỏi đáp theo phạm vi tài liệu nội bộ — 2026-12-19

Hỏi đáp xử lý xã giao, hỏi chức năng, tra cứu, hỏi tiếp và yêu cầu làm rõ. Dùng semantic planner khi được bật. Câu có nhiều ý chỉ tra phần nội bộ có thể tách và giữ ngữ cảnh đúng người dùng, cuộc trò chuyện và quyền hiện tại. Quy tắc này thay nhánh hỏi đáp kiến thức phổ thông ngày 2026-11-23. Chatbot từ chối yêu cầu tạo hoặc xuất mã, mã giả, script và lệnh thực thi. RAG, Agent chỉ đọc và hỏi đáp tệp đính kèm áp dụng cùng chính sách trả lời. SSE chỉ gửi tiến độ và kết quả đã kiểm tra. Xem F07.

### Hỏi đáp tự nhiên — 2026-12-18

Hỏi đáp chấp nhận câu hỏi diễn đạt tự do, giữ nguyên yêu cầu dài trong ô nhập và cho gửi lại cùng câu hỏi hoặc tác vụ tóm tắt. Model chọn độ chi tiết theo ngữ cảnh và trả lời phần có bằng chứng. Nội dung nội bộ vẫn dựa trên nguồn READY được cấp quyền trong phạm vi hiện tại. Giới hạn truyền tải và tài nguyên của dịch vụ tiếp tục áp dụng. Xem F07.

### Giọng đọc và tăng tốc VieNeu — 2026-12-15

Theo yêu cầu mới, mở các giọng Nano có sẵn và cho Admin chọn thêm giọng VieNeu Turbo CUDA nếu máy đã cài runtime CUDA, model và codec cục bộ. Nano CPU vẫn là giọng mặc định và là lựa chọn trên VPS CPU. Cả hai dùng chung hàng chờ, lifecycle và quyền tạo bản âm thanh hiện có. Xem F03 Audio và hướng dẫn scripts/vieneu.

### Quản lý tài liệu và phản hồi — 2026-12-14

Yêu cầu mới gồm năm phần triển khai lần lượt. Phần 1 cho Admin đặt và sửa ngày hiệu lực, ngày hết hạn của tài liệu, hiển thị trạng thái trên danh sách và chi tiết nội bộ theo F03. Các phần tiếp theo gồm thùng rác và khôi phục, theo dõi thay đổi và nhận thông báo, so sánh phiên bản, quản lý phản hồi và thống kê nguyên nhân AI trả lời chưa chính xác.

### Lịch sử câu trả lời để hiểu hội thoại — 2026-12-14

Yêu cầu mới nhất thay giới hạn remote planner chỉ nhận câu hỏi: khi RAG_PLANNER_INCLUDE_HISTORY_ANSWERS=true (default), gửi cả answer COMPLETED/CONVERSATION đã kiểm owner/session/ACL/phiên bản cho planner được chọn, kể cả OpenAI. Giữ cửa sổ default5lượt/budget6000ký tự, rút gọn có marker, không đoán phần bị cắt. History chỉ giải tham chiếu, generation luôn lấy bằng chứng mới theo quyền; không answer CATALOG/NO_CONTEXT/FAILED, không DB schema hoặc thêm modelcall nén lịch sử. Có thểfalse để chỉ gửi câu hỏi/trạng thái, chấp nhận hạn chế khi hỏi ý trong câu trả lời. Xem ADR-061.

### Ảnh nhúng và PDF scan — 2026-12-13

Theo yêu cầu mới nhất, ảnh nhúng DOCX chỉ giữ media_ref/MIME/vị trí/caption và ocr_applied=false/text rỗng; không gọi OCR cho ảnh, không đưa chữ trong ảnh vào raw text/blocks/embedding/RAG. Chữ gốc, bảng và bố cục Word vẫn trích xuất như trước. PdfTextExtractor tiếp tục dùng OCR provider hiện có cho trang scan/thiếu lớp text theo OCR_ENABLED/OCR_MIN_TEXT_CHARACTERS/OCR_MAX_PAGES; không tắt OCR toàn hệ thống. Parser DOCX phiên bản2.4.0-images-only. SemanticConverter bỏ image có media_ref docx- khi reindex canonical cũ, giữ OCR text pdf-page- của PDF scan. Không tự sửa DB hoặc chạy lại tài liệu thật.

### Tăng tốc tạo âm thanh — 2026-12-05

Yêu cầu mới nhất thay việc nạp/thoát model sau mọi phần của ADR-054: cho tái sử dụng một tiến trình VieNeu Nano CPU giữa các phần, mặc định giải phóng sau30giây không dùng, tối đa5phút theo cấu hình; đặt0 để về one-shot. FIFO/timeout/retry/abort/ACL/checkpoint/giới hạn playlist giữ nguyên. Không giảm steps, đổi model/giọng/seed, thêm GPU/package hoặc API Python; chỉ giao thức JSONL trên pipe riêng của Node. Xem ADR-055.

### Âm thanh dài và tác vụ VieNeu ổn định — 2026-12-05

Theo yêu cầu trực tiếp, giữ VieNeu Nano CPU hiện có, không thay SDK/model hoặc thêm engine. Mặc định900ký tự mỗi phần,1000phần và512MiB toàn playlist; timeout300giây/phần, retry tối đa2lần chỉ lỗi tiến trình/timeout, hàng chờ FIFO có giới hạn. Tách ưu tiên câu, seed42 cho kết quả ổn định hơn cùng text/voice/settings. Gia hạn lease trong lúc chờ/đọc, hủy khi mất lease/quyền hoặc tắt API, giữ checkpoint/playlist cũ và partial theo quy tắc hiện có. Không tự nối tiếp tác vụ sau restart hoặc xóa âm thanh cũ. Xem ADR-054.

### Hoàn thiện hồ sơ và thao tác tài khoản/bản gửi — 2026-12-05

Yêu cầu mới nhất thay cách hiển thị CCCD chỉ đọc trước đây: ẩn toàn bộ thẻ CCCD/ảnh/số/ngày/nơi cấp ở Hồ sơ cho cả hai vai trò, không xóa dữ liệu backend. Form gửi tài liệu mới của USER lấy phòng ban mặc định từ /auth/me hiện hành nếu phòng ban còn hoạt động; vẫn được chọn phòng ban khác, giữ phòng ban bản cũ khi sửa. Nút tạo tài khoản hàng loạt nằm cùng hàng tiêu đề Tài khoản, trên bộ lọc, xuống hàng rõ ràng trên mobile; dialog giữ trong main để dùng được khi menu đóng.

### Thông báo và theo dõi bản gửi — 2026-12-05

USER và ADMIN có chuông thông báo theo trạng thái hiện hành của tài liệu; Admin thấy bản chờ duyệt và tài liệu do mình tải, User thấy bản gửi của mình. Có số chưa đọc, phân trang, lưu dấu đã đọc MongoDB theo từng tài khoản, polling 30 giây khi tab hiển thị. Đây là hộp trạng thái mới nhất, không phải kho lịch sử sự kiện/email/push. Tách Tài liệu đã gửi / Duyệt tài liệu thành mục điều hướng. Bản đã duyệt vẫn theo dõi metadata khi PENDING/PROCESSING/FAILED nếu thỏa ACL cuối, nội dung/download/search/RAG vẫn giữ READY và quyền hiện có. Xem ADR-052.

### Sửa TXT thất bại ở bước embedding — 2026-12-05

Theo yêu cầu và lỗi tái hiện 45%, nhận diện lỗi vượt context của Ollama embedding; TXT/MD chia nhỏ riêng đoạn bị từ chối, giữ đủ ký tự, canonical/source metadata và vector riêng mỗi đoạn. Không truncate, đổi model/chiều vector, bỏ dữ liệu hoặc tự retry hàng loạt. Lỗi dịch vụ khác dừng với mã an toàn. Xem ADR-053.

### Quản lý tài khoản hàng loạt và CCCD — 2026-12-04

Admin tạo tài khoản LOCAL hàng loạt lưu MongoDB qua /users/bulk, tối đa50dòng, kết quả riêng từng tài khoản, không ghi đè tài khoản đã có. UI dán cột Excel/TSV, chọn role/phòng ban chung. Hồ sơ NKS ẩn cập nhật CCCD, vẫn xem thông tin hiện tại. Xem ADR-051/F01.

### Chỉ giữ VieNeu cho generation âm thanh — 2026-12-04

Yêu cầu mới nhất thay phần lựa chọn nhiều engine trước đây: chỉ VieNeu tạo Audio Version. Bỏ ElevenLabs/Piper khỏi production factory, UI và cấu hình hiện hành; không fallback dịch vụ ngoài. Giữ nghe/tải các bản cũ theo quyền, không xóa dữ liệu. Xem ADR-050.

### Nội dung theo trang nguồn và TXT/MD — yêu cầu 2026-12-03

ADR-049 thay quy tắc hiển thị của ADR-046: Nội dung PDF/DOC/DOCX ưu tiên trang gốc/rendition PDF, giữ liên kết Admin đã xác nhận ngay trong tab; XLS/XLSX giữ sheet. Bỏ tab Bản gốc ở User/Admin/public, giữ Tải bản gốc theo quyền. Public original bị tắt cả backend, không phụ thuộc grant cũ. Upload và thay phiên bản nhận thêm TXT/MD UTF-8, đưa vào canonical/Search/RAG hiện có.

### Đồng bộ thương hiệu trang chia sẻ bên ngoài — yêu cầu 2026-12-03

Public viewer `/s/{shareToken}` và `/public/documents/{shareToken}` dùng logo SVG và tên AI Knowledge Hub như trang chủ, typography/màu sắc/chế độ sáng tối thống nhất. Giữ viewer ẩn danh read-only, các quyền xem/tải/audio/tóm tắt và trạng thái hết hạn/thu hồi; không thêm workspace/Admin layout, JWT hoặc CRUD/RAG vào trang public.

### Hoàn thiện gửi/duyệt, bản đầu v1 và feedback Admin — 2026-12-03

Theo xác nhận mới nhất, làm gọn giao diện gửi/duyệt bằng hộp thoại native có focus/ESC, bảng rõ hành động và nhãn phiên bản. Mọi lần tạo tài liệu mới (Admin trực tiếp hoặc bản gửi) lưu version=v1 ở backend, không lấy nhãn phiên bản đầu do client đặt. Bản cũ revision0 chưa có nhãn được trình bày v1 mà không backfill; nhãn cũ đã đặt giữ nguyên. Admin được đánh giá câu trả lời trong hội thoại của chính mình như User, bao gồm lượt vừa trả lời và lịch sử; vẫn cấm đánh giá thay tài khoản khác. Chi tiết ADR-048.

### Gửi tài liệu và duyệt trước khi đưa vào kho — yêu cầu 2026-12-03

Mọi tài khoản ACTIVE được gửi tài liệu nội bộ, đề xuất danh mục/phòng ban/phạm vi. Bản gửi PENDING_REVIEW chỉ người gửi và Admin quản lý, chưa chạy xử lý/OCR/AI hay dùng trong search/RAG. Người gửi sửa metadata/hủy khi còn chờ; Admin tải tệp gốc, chỉnh metadata/phạm vi, duyệt hoặc từ chối bắt buộc lý do. Duyệt chuyển nguyên tử sang PENDING để worker hiện có xử lý, chỉ READY tham gia tra cứu theo ACL. Admin upload trực tiếp vẫn giữ. Bổ sung chống gửi trùng, hạn mức gửi theo tài khoản, audit và CAS để xử lý đồng thời; không thêm vai trò, OCR nâng cao hoặc chia sẻ tự động. Quyết định ADR-047 thay giới hạn upload chỉ Admin cho riêng luồng bản gửi này.

### Nối dòng mềm trong Nội dung — yêu cầu 2026-12-03

Trong đoạn văn của tab Nội dung, nối các dòng bị ngắt theo khổ giấy thành văn bản liền mạch, tự xuống dòng theo chiều rộng màn hình. Giữ các block riêng, dòng trống, tiêu đề, danh sách, bảng và vùng ký; chỉ là projection hiển thị, không sửa tệp gốc/canonical/RAG. Không ép cả câu dài vào một dòng vượt màn hình.

### Nội dung đọc liên tục — yêu cầu 2026-12-02

Tab Nội dung cuộn từ đầu đến cuối bằng structured/text đã xử lý; highlight và liên kết đã xác nhận hiển thị trực tiếp như bản trích xuất (ADR-046). Thay yêu cầu phân trang PDF/Word trước đó cho tab này. Tab Bản gốc vẫn xem tệp gốc; XLS/XLSX giữ thao tác sheet. Không thay dữ liệu nguồn, OCR/RAG/chunk hoặc mở rộng liên kết dưới cấp tài liệu.

### Bổ sung được người dùng xác nhận — 2026-12-02

Ưu tiên tải phiên bản tệp mới cho cùng tài liệu rồi tiếp tục cải thiện RAG (ADR-044/045). Admin giữ metadata/quyền/ID/quan hệ, lưu tệp cũ để tải lại, đưa tệp mới qua worker/indexing trước khi READY. Không xây liên kết dưới cấp tài liệu hoặc tự xác nhận liên kết. Trong cùng yêu cầu này, bổ sung kiểm tra ngữ cảnh theo phiên bản và lấy mẫu tóm tắt dài trải đầu/giữa/cuối với budget hiện có; không triển khai OCR nâng cao/fine-tuning hoặc mở rộng công cụ ghi từ chat.

### Bổ sung được người dùng xác nhận — OpenAI sinh câu trả lời, 2026-11-30

Theo ADR-043, cho phép dùng OpenAI cho toàn bộ LLM Hỏi đáp: hiểu ngữ cảnh, trả lời RAG/thông thường, agent chỉ đọc và tóm tắt tài liệu sau xử lý. Nội dung/chunk và lịch sử có giới hạn, đã qua quyền, được gửi API khi bật. Embedding và vector index hiện có giữ nguyên Ollama; OCR và TTS độc lập. Đây là mở rộng được yêu cầu trực tiếp, thay giới hạn “OpenAI chỉ diễn giải” của ADR-042 khi chọn chế độ OpenAI generation.

Yêu cầu mới nhất ngày 2026-11-26: tab Nội dung phải có từng trang như trình đọc Studocu, giữ trang bìa và vùng ký theo tệp nguồn, áp dụng chung nhiều tài liệu. PDF dùng trang gốc; DOC/DOCX dùng PDF rendition từ LibreOffice local thay bản HTML liền mạch. Giữ lớp chữ chọn/sao chép, điều hướng số trang, lazy render để giảm tải. Không dựng ngắt trang giả từ số paragraph của RAG; thiếu bản gốc phải báo và giữ bản trích xuất. XLS/XLSX giữ cách xem sheet hiện tại.

Yêu cầu đã xác nhận ngày 2026-11-26: cải thiện tab Nội dung theo hướng giữ định dạng nguồn. Bước đầu áp dụng DOC/DOCX: dựng HTML riêng trực tiếp từ bản gốc, giữ đoạn/bảng/ảnh/kiểu chữ/vùng ký, tách khỏi bản trích xuất RAG. DOC chuyển qua LibreOffice local hiện có. PDF và XLS/XLSX giữ luồng hiện tại trong bước này; không dùng AI viết lại hoặc gửi tài liệu ra bên ngoài.

Yêu cầu ngày 2026-11-26: kiểm tra bố cục trên toàn bộ nội dung tài liệu đã tải lên, không chỉ bản mẫu. Bản đọc cần nối dòng PDF thành đoạn để căn đều hai lề, giữ vùng ký riêng ở bên phải theo vị trí nguồn, bố cục hai cột và vị trí tab của Word khi còn bản gốc. Chỉ tạo projection khi đọc; không ghi đè canonical/tệp gốc, không reindex hoặc suy diễn nội dung bị thiếu. Nguồn cũ không đọc được phải giữ bản trích xuất hiện có và báo rõ giới hạn đối chiếu.

Yêu cầu ngày 2026-11-26: câu “cho tôi xem danh sách các tài khoản” phải đọc danh sách users, không trả danh sách tài liệu. Chỉ Admin được xem, gồm tên đăng nhập/tên hiển thị/vai trò/trạng thái và bộ lọc vai trò/ACTIVE/LOCKED hiện có; không trả mật khẩu/token/email hoặc lưu chi tiết danh sách vào lịch sử. Dùng nhánh database cho mẫu rõ ràng, kiểm chứng kế hoạch để không đổi đối tượng tài khoản thành tài liệu.

Yêu cầu ngày 2026-11-26: các câu tra cứu dữ liệu quản lý rõ ràng (đếm/liệt kê tài liệu, lọc danh mục/định dạng, metadata nguồn, danh mục/phòng ban, thống kê tài khoản và chia sẻ) đọc database và trả mẫu cố định, bỏ cả model diễn giải lẫn tổng hợp. Giữ READY/ACL, phạm vi tài liệu đang mở, quyền Admin cho thống kê tài khoản và quyền quản lý liên kết chia sẻ. Câu nội dung hoặc điều kiện chưa hỗ trợ giữ luồng diễn giải hiện tại; không đoán dữ liệu thiếu.

Yêu cầu ngày 2026-11-26: hỏi trong tab một tài liệu chỉ trả lời trong phạm vi nguồn đang mở. Khi nhận diện yêu cầu sang nguồn khác, trả nhắc cố định mở tài liệu đó hoặc sang Hỏi đáp chung; không lấy nội dung/metadata nguồn ngoài phạm vi hoặc xác nhận nguồn đó tồn tại. Bỏ nhãn “Có nguồn”/“Không đủ nguồn” khỏi câu trả lời mới và lịch sử, vẫn giữ liên kết nguồn, nội dung thông báo, trạng thái lỗi và tiến trình.

Yêu cầu ngày 2026-11-26: tối ưu câu tóm tắt/ý chính đơn giản khi đã chọn đúng một tài liệu bằng filters.document_ids. Backend xác thực nguồn READY/quyền rồi chạy executor tóm tắt trực tiếp, không cần gọi model diễn giải. Chỉ áp dụng mẫu yêu cầu tự đủ nghĩa, không có tên/mã nguồn khác, thao tác bổ sung hoặc tham chiếu câu trả lời cũ. Giữ planner cho các trường hợp còn lại, giữ kiểm tra ACL/nguồn/trích dẫn và chống gửi trùng; không giảm model, context hoặc cắt nguồn để tăng tốc.

Yêu cầu ngày 2026-11-25: tóm tắt một tài liệu bằng đoạn văn, từ hai tài liệu dùng bảng với tên nguồn thật. Không hiển thị nhãn trích dẫn nội bộ C1/C2 trong phần trả lời; nguồn vẫn liên kết toàn tài liệu. Quy tắc này thay lựa chọn định dạng tóm tắt cũ theo prompt/state; giữ nội dung/mã tài liệu thật và kiểm tra quyền/citation.

Yêu cầu ngày 2026-11-25: thử Tesseract OCR cơ bản qua provider cấu hình, cài runtime/tiếng Việt-Anh local và chạy mẫu có kiểm soát. Giữ các lựa chọn Gemini/Ollama, không fallback tự động hoặc xử lý lại hàng loạt tài liệu. Giữ Node/Express/Atlas/JWT và pipeline hiện có; không thêm OCR nâng cao, Python API hoặc huấn luyện model.

Yêu cầu ngày 2026-11-24: mở tab Bản gốc cho DOC/DOCX/XLS/XLSX bên cạnh PDF ở Admin/User. Tái dùng preview có JWT/READY/ACL, chuyển Office thành PDF trên host API bằng LibreOffice hiện có trong thiết kế. Không dùng dịch vụ viewer bên ngoài hoặc công khai URL tệp riêng tư; không sửa tệp nguồn. Đây là bản xem bố cục, không thêm trình chỉnh sửa Office.

Yêu cầu ngày 2026-11-24: tab Nội dung PDF/DOC/DOCX trình bày dễ đọc gần bố cục bản gốc, không chia thành các mục do giao diện tạo. Giữ trang nguồn, thứ tự, tiêu đề, đoạn văn, ảnh và bảng; áp dụng định dạng trích xuất trong giới hạn responsive. XLS/XLSX giữ giao diện sheet hiện tại. Không sửa canonical/raw, không dùng LLM viết lại hoặc bổ sung OCR nâng cao; độ giống phụ thuộc định dạng đã trích xuất.

Yêu cầu được xác nhận ngày 2026-11-24: cho model diễn giải ý định từ câu hỏi/lịch sử/state thành kế hoạch có cấu trúc, backend xác thực và gọi công cụ chỉ đọc theo quyền. Bổ sung đánh giá model thật, giữ Ollama và các repository hiện có. Khi bật semantic planner, thay quyết định ngày 2026-11-11 về phân loại không qua model; giữ khả năng quay lui bằng cấu hình. Không huấn luyện/fine-tuning hay mở công cụ ghi/shell/Internet.

Yêu cầu ngày 2026-11-24: khi Hỏi đáp yêu cầu làm rõ nguồn của tác vụ tóm tắt, lượt người dùng trả tên/mã tài liệu phải tiếp tục tác vụ đang chờ trong cùng phiên, không bị giải nghĩa như kiến thức chung. Mã đối chiếu dữ liệu thật theo ACL/READY; sai/thiếu nguồn hỏi lại, không bịa tên hoặc nghĩa mã. Ghi trạng thái chờ nội bộ cùng TTL/owner/session, không huấn luyện model, không đổi provider.

Yêu cầu ngày 2026-11-24: bổ sung dataset đánh giá ý định/ngữ cảnh Hỏi đáp, gồm câu hỏi đơn, tiếp nối, chuyển nguồn, thống kê, nguồn trích dẫn và quyền. Gom bước hiểu yêu cầu dùng chung giữa thực thi và kiểm thử; không huấn luyện/fine-tuning model hoặc đưa dữ liệu kiểm thử vào production. Đánh giá tự động bằng provider giả lập được phân biệt rõ với chất lượng Ollama thật.

Yêu cầu ngày 2026-11-24: hỗ trợ hỏi tiếp trong cùng hội thoại bằng ngữ cảnh có cấu trúc, thứ tự danh sách đã trả, tài liệu đang chọn và bộ lọc. Câu tiếp nối rõ ràng dùng lại ngữ cảnh đã kiểm tra quyền. Câu khó diễn giải dùng Ollama với số lượt/ký tự lịch sử có giới hạn; thiếu ngữ cảnh phải hỏi lại. Mỗi lượt vẫn thực hiện JWT, owner/session, TTL, ACL và READY. Lịch sử giữ nguyên câu hỏi người dùng.

Yêu cầu ngày 2026-11-23: phân biệt hỏi đáp thông thường và tra cứu tài liệu. Câu xã giao thuần dùng mẫu tĩnh. Câu hỏi phổ thông trong màn Hỏi đáp chung được thử trả lời bằng Ollama riêng, với đầu vào chỉ có câu hỏi. Nếu chưa trả lời được thì thử RAG. Câu hỏi rõ về tài liệu, danh mục, tham chiếu hoặc có bộ lọc đi trực tiếp vào luồng tài liệu. Trả lời thông thường có trạng thái CONVERSATION và không có nguồn trích dẫn.

Yêu cầu tiếp ngày 2026-11-11: cải thiện trải nghiệm chờ Hỏi đáp và phục hồi khi bận/hết phiên. Đo thời gian tìm nguồn/embedding/dựng context/model bằng số liệu không chứa nội dung. Cho phép SSE theo Accept trên POST /rag/query để phát trạng thái thật và kết quả cuối đã kiểm tra quyền/citation; không phát token/answer chưa kiểm tra. Giữ JSON mặc định, không thêm job/queue hoặc tự gửi lại POST. UI có stage, Retry-After khi 429, nút gửi lại và nháp sessionStorage cùng tab/account/path, TTL 15 phút. Hết phiên dùng một điều hướng và một thông báo tại login. Giữ JWT/ACL/READY và provider hiện có.

Yêu cầu được xác nhận ngày 2026-11-11: tối ưu F07 bằng phân luồng xác định trong backend, không gọi model để chọn luồng. Câu hỏi nội dung đơn giản dùng hybrid RAG rồi generation trực tiếp; chỉ câu hỏi có dấu hiệu so sánh/đối chiếu, tổng hợp nhiều tài liệu hoặc tra quan hệ/tham chiếu mới dùng Agent khi bật. Metadata/danh mục và xã giao giữ nhánh hiện có. Giữ ACL/READY/filter, owner/session, kiểm tra tài khoản/token version và quyền mọi nguồn trước/sau generation; không fallback cloud, không thêm provider/model/dependency hoặc thay dữ liệu. Nhận diện theo mẫu có giới hạn, không cam kết hiểu mọi cách diễn đạt hay tăng tốc định lượng trước benchmark.

Yêu cầu ngày 2026-11-10: F04 bổ sung tiến độ upload/phân tích cạnh trạng thái, worker nền độc lập JWT/trình duyệt với heartbeat, checkpoint và phục hồi có giới hạn; tối ưu batch và giới hạn số job đồng thời cho file lớn. Tab Nội dung Admin/User tự dàn thành bản đọc theo mục/bảng, không yêu cầu giống hình thức tệp gốc. Bản đọc là trình bày dẫn xuất, giữ chữ, thứ tự và provenance của canonical content; không cho LLM viết lại nguồn hoặc tự sinh liên kết chính thức. Máy chủ phải hoạt động để tiếp tục chạy worker; không cam kết tác vụ chạy khi host sleep/tắt.

Yêu cầu mới nhất ngày 2026-11-08: Hỏi đáp trả lời chào hỏi, cảm ơn, tạm biệt, hỏi thăm và hỏi khả năng hỗ trợ bằng mẫu tĩnh thân thiện, với status CONVERSATION riêng không cần nguồn tài liệu. Chỉ áp dụng tin nhắn xã giao thuần túy; câu hỏi tài liệu pha lời chào tiếp tục dùng RAG/Agent có ACL và nguồn. Không mở rộng thành chat kiến thức chung hoặc hành động ghi. Giữ JWT, validation, owner/session, TTL và rate/concurrency limit.

Yêu cầu mới nhất ngày 2026-11-08: tích hợp Agent tra cứu/phân tích tài liệu chỉ đọc vào Hỏi đáp (ADR-036, `docs/features/F07-read-only-agent.md`). Agent tự chọn công cụ tìm kiếm, đọc nội dung/metadata và quan hệ nội bộ đã được Admin xác nhận; tổng hợp/so sánh có nguồn và tìm bổ sung trong giới hạn. Không có công cụ ghi/xóa/cấp quyền/tạo liên kết chính thức, không Internet, không tự gợi ý quy mô lớn. Giữ ACL, READY, bộ lọc tài liệu và cơ chế metadata/danh mục xác định hiện có. Cho phép trích dẫn metadata/quan hệ cấp tài liệu với `chunk_id=null` và loại nguồn rõ ràng, không tạo chunk giả.

ADR-035 chuyển embedding, AI Summary và RAG sang Ollama. Theo yêu cầu ngày 2026-11-21, riêng OCR cơ bản có thể chọn Gemini hoặc Ollama qua `OCR_PROVIDER` (ADR-038). `EmbeddingProvider`, `OcrProvider`, `LlmProvider`, Atlas, ACL và hợp đồng API giữ nguyên. Audio Version/TTS là phạm vi độc lập. Vector Gemini cũ phải được reindex bằng Ollama từ canonical content theo từng tài liệu trước khi nghiệm thu semantic/RAG.

Yêu cầu mới nhất ngày 2026-11-06: gỡ phần Đọc bằng trình duyệt khỏi tab Âm thanh ở Admin/User. Tab dùng Audio Version đã lưu với giọng được chọn và tiến độ tạo; thay thế quyết định bật Web Speech trước đó.

Theo ADR-034 ngày 2026-11-06, bổ sung VieNeu v3 Nano ONNX CPU cho Audio Version local theo lựa chọn người dùng. Chỉ nạp model khi Admin bấm tạo/tạo lại; Node spawn CLI Python trong runtime riêng, không thêm Python API, không huấn luyện/clone giọng. Giữ ElevenLabs như lựa chọn độc lập, không fallback. Cloud mặc định tắt VieNeu; ghi đè hướng dẫn chỉ ElevenLabs bên dưới riêng cho local.

Theo yêu cầu ngày 2026-11-06, khi tạo Audio Version gặp lỗi giữa chừng (bao gồm hết hạn mức ElevenLabs), giữ phần đã lưu thành bản READY có đánh dấu chưa đầy đủ và cho nghe phần đó theo ACL/grant hiện có. Không tự tạo lại hoặc gọi thêm dịch vụ; nội dung/quyền/lease thay đổi không được công bố bản dở.

Theo yêu cầu ngày 2026-11-06, bật lại đọc trực tiếp bằng Web Speech API trong tab Âm thanh của tài liệu READY ở workspace User/Admin. Đây là lựa chọn nghe thêm, dùng nội dung đã được cấp quyền, không tạo file hoặc thay thế Audio Version. Public share tiếp tục dùng Audio Version theo grant hiện có.

## 1. Trong phạm vi

### 1.1 Tài khoản và quyền

- Admin tạo, cập nhật, khóa và mở khóa tài khoản.
- Đăng nhập bằng username/password và xác thực API bằng JWT.
- Vai trò `ADMIN`, `USER`; người dùng thuộc một phòng ban.
- Tài liệu có phạm vi `PUBLIC`, `DEPARTMENT` hoặc `RESTRICTED`.

### 1.2 Quản lý tài liệu

- Nhận PDF có lớp văn bản hoặc trang scan, DOCX, DOC, XLS và XLSX.
- Kiểm tra quyền tải lên, phần mở rộng, MIME, dung lượng và metadata bắt buộc.
- Lưu tệp gốc trong vùng không public; lưu checksum, phiên bản và trạng thái.
- Theo F03.2 và kế hoạch public/share được yêu cầu ngày 2026-10-06, tài khoản có quyền đọc có thể phát hành URL public read-only cho document READY; creator quản lý link của mình, Admin quản lý mọi link. Grant xem/tải bản gốc và nghe/tải Audio tách riêng. Relation target chỉ trả metadata khi target có share public còn hiệu lực; target private được làm mờ. Không đổi nghĩa access level PUBLIC nội bộ.
- Theo xác nhận mới ngày 2026-10-06, mỗi tài liệu có Audio Version do ADMIN tạo/tạo lại/xóa bằng Piper trên máy chủ hoặc ElevenLabs theo giọng được chọn. Lưu playlist âm thanh vào private storage và metadata/revision/status trong MongoDB; USER nghe ACL, public chỉ nghe bản READY hiện tại theo grant. Play chỉ phát file đã lưu. Theo ADR-030, tạo lại giữ các bản cũ cho đến khi Admin xóa; nội bộ chọn nghe lịch sử, public phát bản READY mới nhất hợp lệ. Không thêm role Manager, huấn luyện giọng hoặc Audio tóm tắt. Chi tiết ở `docs/features/F03-document-audio.md`, ADR-029.
- Xem danh sách, chi tiết và bản trình bày PDF bằng PDF.js; PDF dùng tệp gốc, DOC/DOCX/XLS/XLSX dùng PDF rendition do LibreOffice headless tạo sau khi kiểm tra quyền. Tệp gốc vẫn có thể tải xuống, cập nhật metadata, xóa và xử lý lại.
- Admin chỉnh sửa bản văn bản có cấu trúc dùng cho trình xem web theo kiểu soạn thảo trực tiếp (đoạn, tiêu đề, danh sách, bảng và định dạng cơ bản); thao tác này không sửa tệp gốc và không phải workflow soạn thảo/phê duyệt.
- Trạng thái xử lý: `PENDING`, `PROCESSING`, `READY`, `FAILED`.

### 1.3 Liên kết tài liệu cấp 1

- Admin tạo/xóa quan hệ `REFERENCES`, `ATTACHMENT`, `REPLACES`, `RELATED` tới một tài liệu nội bộ hoặc một URL tài liệu công khai trên Internet.
- Quan hệ áp dụng cho toàn tài liệu, không chứa anchor tới trang, đoạn hoặc câu.
- User chỉ thấy tài liệu nội bộ liên quan khi có quyền với tài liệu đích; relation URL ngoài không làm lộ metadata của tài liệu nội bộ khác.

### 1.4 Xử lý và tìm kiếm

- Trích xuất văn bản và giữ trang/tiêu đề/vị trí nguồn khi có thể.
- OCR cơ bản bằng Gemini hoặc Ollama cho trang PDF không có đủ text và ảnh nhúng DOCX khi bật; ảnh chỉ được tải qua API đã kiểm tra quyền tài liệu.
- Chuẩn hóa Unicode và khoảng trắng ở mức tối thiểu; không viết lại nội dung.
- Chia đoạn có overlap; tạo embedding bằng Ollama qua `EmbeddingProvider`.
- Lưu chunk và embedding trong MongoDB Atlas; dùng Atlas Vector Search.
- Tìm kiếm từ khóa, ngữ nghĩa và kết hợp; lọc theo metadata và quyền.
- Sau xử lý, tạo AI Summary ngắn từ canonical semantic content như dữ liệu dẫn xuất; lỗi summary không chặn tài liệu đạt `READY`.

### 1.5 RAG

- Rà soát ngày 2026-10-10: phân biệt danh mục hệ thống (loại/phòng ban) với metadata tài liệu và nội dung RAG; hỗ trợ tên/mã, filter loại/phòng ban/người đăng/định dạng, phiên bản, câu hỏi hỗn hợp và tham chiếu một tài liệu rõ ràng từ lượt cũ cùng owner/session. `context_chat_id` cho lượt lịch sử được chọn; không gửi toàn bộ hội thoại vào LLM. Toàn bộ nguồn vào answer được kiểm tra lại quyền, kể cả nguồn không được trích dẫn; lịch sử thay answer bằng thông báo khi nguồn mất quyền. Không có hành động quản trị từ chat.
- Đính chính cùng ngày 2026-10-10: hỏi số lượng/danh sách loại tài liệu của hệ thống đọc danh mục categories, kể cả loại chưa có tài liệu; quyền đọc giống API categories (USER ACTIVE, ADMIN toàn bộ). Không phụ thuộc trạng thái READY của documents. Phân biệt với hỏi số tài liệu thuộc một loại.
- Theo yêu cầu ngày 2026-10-10, hỏi đáp ưu tiên dữ liệu quản lý trong database cho loại tài liệu, phòng ban và người đăng; trả trực tiếp, có lọc quyền và kiểm tra lại, trước nhánh RAG nội dung. Hỗ trợ tên/mã tài liệu, filter, liệt kê và đếm; không suy đoán metadata thiếu. Chỉ dùng tài liệu READY trong phạm vi hiện tại.
- Cấu hình Top K, giới hạn ngữ cảnh và timeout bằng biến môi trường.
- Ollama nhận ngữ cảnh từ các chunk đã qua kiểm tra quyền. Embedding truy vấn dùng cùng model với embedding chunk. Chunk cũ phải được reindex bằng cùng model trước khi truy hồi vector.
- Câu trả lời có trích dẫn tên tài liệu, mã, phiên bản và trang/vị trí khi có.
- Nếu không đủ nguồn, hệ thống trả thông báo không đủ thông tin thay vì suy đoán.
- Chatbox có thể đếm/liệt kê tài liệu `READY` người hỏi được xem từ metadata đã lọc quyền; đây là kết quả danh mục, không phải câu trả lời nội dung RAG. Câu hỏi mẫu trong giao diện là chuỗi tĩnh, không do AI tự gợi ý.

### 1.6 Theo dõi

- Lưu lịch sử câu hỏi, câu trả lời, chunk được dùng, trích dẫn và thời gian xử lý.
- Vote hữu ích/chưa chính xác; lý do bắt buộc khi đánh giá chưa chính xác.
- Admin xem số tài liệu theo trạng thái, lượt hỏi và phản hồi cơ bản.
- Theo yêu cầu ngày 2026-10-22, nâng trang Số liệu thành Dashboard đứng đầu menu quản trị, bổ sung Top 10 tài liệu READY chưa xóa được nhiều tài khoản nội bộ xem nhất từ lịch sử mở hiện có, chọn 7 ngày/30 ngày/1 năm (365 ngày), mặc định 30 ngày; thống kê người đọc khác nhau, không đo tổng lượt mở lặp lại hoặc lượt xem ẩn danh. Đây là thống kê cơ bản, không mở rộng sang phân tích chuyên sâu.

## 2. Ngoài phạm vi

- Đăng ký tài khoản công khai, quên mật khẩu, social login hoặc SSO.
- Liên kết đến điều khoản/câu/đoạn được chọn trong trình xem tài liệu.
- Tự nhận diện văn bản được viện dẫn và tự tạo liên kết chính thức.
- Thu thập, tải về, lập chỉ mục hoặc xác minh tự động nội dung từ URL ngoài.
- OCR nâng cao (tiền xử lý ảnh, deskew, handwriting, confidence theo ký tự), nhận dạng bảng phức tạp hoặc ảnh chất lượng thấp.
- Fine-tuning embedding/LLM hoặc huấn luyện mô hình từ đầu.
- AI tự phân loại danh mục, trích xuất từ khóa, tạo mô tả, gợi ý tài liệu/câu hỏi hoặc tự lưu metadata đề xuất.
- Workflow soạn thảo, phê duyệt và ban hành tài liệu.
- Thông báo thời gian thực, ứng dụng di động và dashboard phân tích nâng cao.

## 3. Dữ liệu demo

- 25 tài liệu công khai từ Hệ thống quản lý văn bản Đại học Hàng hải Việt Nam.
- Tệp `.doc` và `.xlsx` được hệ thống xử lý trực tiếp.
- 4 phòng ban, 6 tài khoản test và tối thiểu 15 quan hệ đã được kiểm chứng.
- Câu hỏi đánh giá chỉ được chuyển sang trạng thái `VERIFIED` sau khi đối chiếu nội dung thực tế.

## 4. Điều kiện nghiệm thu phạm vi

Demo 1 chỉ được xem là hoàn thành khi người không có quyền không thể phát hiện tài liệu qua mọi API, search, relation, RAG và trích dẫn; đồng thời ba luồng demo trong `docs/DEMO_DATASET.md` chạy lại được từ dữ liệu seed.

Vai trò, trạng thái triển khai và ranh giới của từng capability AI được định nghĩa tại `docs/AI_ROLE.md`; tài liệu này không mở rộng các mục ngoài phạm vi nêu trên.

Theo ADR-031 và yêu cầu mới nhất, deployment hiện hành chỉ dùng ElevenLabs cho Audio Version; tắt Piper/VAIS1000 bằng TTS_ENABLED=false. Giữ toàn bộ cơ chế lưu file/lịch sử/nghe/tải/ACL đã triển khai.
### Bổ sung được người dùng xác nhận — 2026-11-30

Cho phép OpenAI API riêng cho diễn giải ngữ cảnh Hỏi đáp theo ADR-042. Câu trả lời, embedding, tóm tắt và agent vẫn dùng Ollama; không gửi chunk/tệp/câu trả lời cũ cho OpenAI. Không thay đổi phạm vi công cụ, phân quyền hoặc liên kết toàn tài liệu.
## Bổ sung nghiệm thu và quản trị — xác nhận 2026-12-06

Thực hiện tuần tự ba sub-feature theo yêu cầu người dùng: nghiệm thu60 tình huống RAG với provider/model thực cấu hình, tài liệu công ty giả định và repository trong bộ nhớ (không ghi Atlas); cho owner ACTIVE sửa/gửi lại bản REJECTED với tệp thay thế tùy chọn, giữ cùng ID/version và lịch sử kiểm duyệt, quay lại PENDING_REVIEW; và màn hình nhật ký Admin chỉ đọc dữ liệu audit hiện có. Không huấn luyện LLM, không đổi công nghệ, không thêm OCR nâng cao hoặc liên kết dưới cấp tài liệu. Yêu cầu này thay giới hạn cũ chưa có resubmit. Không tự commit/push.
## Gợi ý câu hỏi và giao diện đọc — xác nhận 2026-12-06

Trong tab Hỏi đáp của tài liệu, tự tạo tối đa5 gợi ý bằng generation provider đang cấu hình từ chunk được phép đọc, thay mẫu cố định. Gợi ý dùng lại trong RAM theo phiên bản và TTL, không đưa nội dung vào dataset/training, không tự gửi câu hỏi hoặc ghi chat. Chọn gợi ý điền composer để người dùng gửi. Giữ phân quyền/READY và ngân sách nguồn/model. Gỡ nút chuyển thủ công sang nội dung trích xuất; vẫn tự fallback khi bản phân trang không tải được. Người dùng chỉ yêu cầu kiểm tra chia sẻ ngoài của tài liệu cá nhân/phòng ban, chưa yêu cầu thay chính sách hiện hành.
## Đánh giá trong bubble — xác nhận 2026-12-06

Đưa đánh giá câu trả lời vào ngay trong mỗi bubble assistant theo kiểu thumbs up/down, thay panel chung cuối hội thoại; giữ reason/comment và API/owner/upsert hiện có. Áp dụng USER/ADMIN và lịch sử. Câu hỏi tiếp theo về chia sẻ ngoài chỉ là yêu cầu tư vấn có nên sửa; đã đề xuất tách quyền đọc/chia sẻ công khai và Admin cho phép rõ ràng cho tài liệu hạn chế, chưa triển khai thay đổi chính sách hoặc thu hồi link thật.
## Siết chia sẻ ngoài — xác nhận 2026-12-06, ADR-060

Yêu cầu mới thay toàn bộ chính sách User tự publish/share-own trước đó: User chỉ chia sẻ nội bộ. Public management chỉ Admin, cần xác nhận công khai nguồn hiện tại; riêng tư/phòng ban không tự được công khai vì có quyền đọc. Legacy links thiếu stamp bị chặn khi chạy API mới và phải được duyệt/cấp URL mới. Nguồn/ACL/phiên bản hoặc quyền Admin duyệt thay đổi khiến link mất hiệu lực; anonymous read/media/download/audio kiểm cả sau I/O. Không tự xóa dữ liệu hoặc tự publish tài liệu. Thực hiện một sub-feature hardening chia sẻ.
