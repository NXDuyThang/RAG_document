# F07.1 — Agent tra cứu tài liệu chỉ đọc

Trải nghiệm chờ 2026-11-11: Agent nhận RagTrace theo request để đo planner/tool/context/final model và phát stage thật qua SSE tùy chọn. Không phát tool args/output, nguồn hoặc planner text. Câu trả lời vẫn chờ verify toàn bộ nguồn và lưu chat trước result; lỗi/budget/thu hồi quyền được xử lý an toàn như JSON. Không thay registry, budget, provider hoặc quyền.

## Phân luồng RAG/Agent — 2026-11-11

- Theo xác nhận người dùng, Agent không còn là mặc định cho mọi câu hỏi nội dung. Backend dùng mẫu tiếng Việt có/không dấu và một số từ tiếng Anh để chọn Agent cho so sánh/đối chiếu/khác nhau, quan hệ/tham chiếu/viện dẫn/liên kết/thay thế tài liệu, hoặc tổng hợp/tóm tắt/phân tích nhiều tài liệu. Câu hỏi còn lại dùng fixed RAG. Không gọi model để phân loại, không cho client chọn tool hoặc quyền.
- “Thời hạn nghỉ phép?” và “Tổng hợp nội dung” đi RAG; “So sánh nội dung”, “Tổng hợp các tài liệu”, “Tài liệu nào thay thế quy trình cũ?” đi Agent. “Thay thế thiết bị” và “Thông tin liên quan đến nghỉ phép” không tự kích hoạt Agent. Đây là heuristic giới hạn; câu hỏi phức tạp không khớp mẫu vẫn chỉ nhận bằng chứng trong Top K của RAG, không tự mở rộng nguồn hoặc khẳng định đã đọc toàn kho.
- Metadata/danh mục và xã giao giữ xử lý xác định. Fixed RAG gọi generation một lần khi output hợp lệ; giữ một lần sửa JSON/citation theo cơ chế cũ, kiểm tra lại quyền nguồn trước lần sửa. Không fallback Agent khi RAG thiếu nguồn/lỗi và không fallback RAG khi Agent lỗi. Tắt RAG_AGENT_ENABLED vẫn dùng fixed RAG.
- Nhánh RAG đọc lại tài khoản ACTIVE/token version qua UserRepository trước truy hồi, trước model (kể cả retry) và sau model; token version đầu request được chụp ổn định. Giữ kiểm tra quyền toàn bộ nguồn, kể cả không được trích dẫn, sau generation. Tài khoản bị khóa/token đổi trả 403; mất nguồn trả NO_CONTEXT. Không log prompt/model text.
- Không đổi API, schema, model, embedding/index, env hoặc dependency. Chỉ cần build và restart backend, không reindex. Chưa benchmark Ollama thật; giảm số vòng planner không đồng nghĩa đã chứng minh mức tăng tốc.

Yêu cầu mới 2026-11-08: trước Agent/RAG có nhánh hội thoại xã giao dùng mẫu tĩnh tại socialReplies.ts. Chỉ tin nhắn thuần chào/cảm ơn/tạm biệt/hỏi khả năng/hỏi thăm/xác nhận/xin lỗi mới trả CONVERSATION, không cần nguồn, không gọi model hoặc công cụ. Mọi câu có yêu cầu tài liệu hoặc chỉ dẫn chưa thuộc allowlist vẫn đi luồng hiện có. Giữ auth, validation, owner/session và rate/concurrency limit; không nới quyền hoặc cho trả lời kiến thức ngoài tài liệu.

## Phạm vi đã được người dùng xác nhận — 2026-11-08

Agent dùng Ollama để tự chọn và phối hợp công cụ tra cứu trong Hỏi đáp hiện có của USER/ADMIN; hỗ trợ tìm bổ sung, đọc nhiều tài liệu, tổng hợp/so sánh, xem các quan hệ nội bộ đã được Admin xác nhận. Không có hành động ghi, xóa, cấp quyền, tạo quan hệ, upload, mở URL hoặc Agent nền. Không đổi stack hoặc thêm dependency. Đây là một sub-feature của F07, không phải workflow quản trị.

## Công cụ và điều phối

- `search_documents({query})`: hybrid retrieval trong tập tài liệu READY đã lọc quyền và filter gốc, trả metadata/ID có quyền để chọn tài liệu.
- `read_document({document_id,query?,offset?})`: đọc chunk thật theo truy vấn ngắn hoặc trang chunk tuần tự. Không nhận query và offset dương cùng lúc. Không đọc file/storage path do model cung cấp.
- `get_document_metadata({document_id})`: tên/mã/phiên bản, tên loại/phòng ban/người đăng/định dạng. Không trả hồ sơ người đăng, ACL hoặc storage metadata.
- `get_document_relations({document_id})`: quan hệ nội bộ đã lưu, giữ nguyên chiều source/target. Cả hai tài liệu phải READY, còn quyền và trong filter. Bỏ toàn bộ URL ngoài, note, anchor, placeholder hoặc số lượng target ngoài quyền.
- Chỉ model được gọi allowlist; Zod strict validate arguments, object ID, query ngắn tối đa 300 ký tự và offset. Tên công cụ lạ/argument sai nhận mã lỗi chung và vẫn tính vào budget. Không suy ra tài liệu ẩn tồn tại từ NOT_FOUND.
- Mỗi vòng model chọn công cụ native hoặc kết thúc thu thập. Có thể gọi nhiều công cụ đọc trong một vòng nhưng backend thực thi tuần tự để kiểm tra quyền. Khi kết thúc, backend gọi generation JSON riêng từ evidence, không dùng văn bản tự do của planner làm câu trả lời.

## Bảo mật và giới hạn

Mỗi công cụ/vòng model và sau generation đều kiểm tra lại tài khoản ACTIVE/token version và quyền nguồn. Chỉ tài liệu READY/chưa xóa, trong bộ lọc gốc được dùng; tab một tài liệu không theo quan hệ ra ngoài scope. Kiểm tra lại cả nguồn metadata không được trích dẫn, nguồn chunk và cả hai đầu quan hệ. Nguồn mất quyền hoặc quan hệ thay đổi giữa tác vụ làm kết quả thành NO_CONTEXT; tài khoản bị khóa làm request bị từ chối. Dữ liệu công cụ là untrusted data, không phải system instructions.

Giới hạn bước, tổng tool calls, evidence, JSON context/tool result, thời gian tổng, timeout model, concurrency/rate limit đều do backend/environment. Deadline tổng dừng cả provider đang treo; signal abort truyền xuống native Ollama và final generation, retry không vượt deadline. Không log prompt/transcript, full text, câu trả lời hoặc tool args. Không gửi context sang Gemini. Không lưu chain of thought hoặc transcript vào MongoDB.

Mặc định 6 vòng planner (bao gồm vòng dừng), 8 tool calls, 12 evidence, 6000 ký tự/tool result, deadline 300000 ms; context dùng RAG_MAX_CONTEXT_TOKENS và output dùng RAG_MAX_ANSWER_CHARS. Evidence có giới hạn nên không tự khẳng định đã duyệt hết kho tài liệu. Model và ngưỡng retrieval vẫn cấu hình bằng env; chất lượng phải được kiểm chứng từ nguồn.

## API, trích dẫn và lịch sử

Giữ `POST /rag/query`, request/filter/session và các status COMPLETED/CATALOG/NO_CONTEXT. Không thêm endpoint ghi hoặc công cụ do client định nghĩa. Nhánh metadata/danh mục đơn giản vẫn chạy bằng code xác định trước Agent. Tham chiếu lượt cũ vẫn phải cùng owner/session; thiếu/mơ hồ nguồn yêu cầu làm rõ bằng câu cố định.

COMPLETED phải có citation key hợp lệ từ backend. Nguồn CHUNK có chunk_id thật; METADATA/RELATION có chunk_id null, `source_kind`, relation_id/related_document_id khi phù hợp. UI hiển thị nhãn nguồn tương ứng, liên kết toàn tài liệu. Không tạo ID chunk hoặc quan hệ giả. JSON sai/key lạ/không citation bị từ chối an toàn; NEEDS_CLARIFICATION nội bộ ánh xạ NO_CONTEXT với câu hỏi làm rõ cố định, không trả text tùy ý của model.

Lưu trong chats hiện có, cùng llm_provider/model và retrieval config; `answer_document_ids` ghi đầy đủ provenance cả nguồn không được trích dẫn. Lịch sử che answer khi một nguồn mất quyền và loại citation quan hệ nếu một trong hai đầu không còn được xem. Không cần migration các record cũ; nguồn cũ không có source_kind vẫn là CHUNK.

401/400/404 context và 429 giữ như API hiện có; 403 khi tài khoản mất quyền giữa tác vụ. Provider/JSON không hợp lệ hoặc budget/deadline vượt trả 503 an toàn, lưu FAILED với AGENT_UNAVAILABLE/AGENT_LIMIT_REACHED; không trả text lỗi provider hoặc kết quả dở như hoàn tất. Tắt RAG_AGENT_ENABLED dùng fixed RAG; không tự fallback hoặc chuyển cloud khi Agent lỗi.

## Kiểm thử/kiểm chứng

Unit/integration bao gồm multi-tool comparison, metadata/relations citations, provenance round trip, history redaction, thiếu auth, tài khoản khóa, path/filter/tool args sai, tài liệu không tồn tại/ngoài quyền/chưa READY, scope nhúng, candidate ngoài scope, thu hồi nguồn/quan hệ giữa tác vụ, khóa tài khoản/token version, query dài/offset, lặp/tool calls song song, budget/deadline/provider treo, JSON/key nguồn sai, nguồn URL ngoài và rate limit. Các tool chỉ đọc không có nghiệp vụ trùng tạo dữ liệu; gọi lặp được budget/rate limit chặn, không tạo quan hệ hay nội dung mới.

Native tool calling: https://docs.ollama.com/capabilities/tool-calling . Smoke thật dùng dữ liệu tổng hợp, không đọc/ghi hoặc gửi tài liệu thật cho phép thử. Chưa dùng các smoke tổng hợp để tuyên bố đã nghiệm thu độ chính xác trên bộ tài liệu doanh nghiệp.
