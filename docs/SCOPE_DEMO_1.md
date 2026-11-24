# Phạm vi Demo 1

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
