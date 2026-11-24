# Đánh giá ý định và ngữ cảnh Hỏi đáp

Dataset phiên bản 1 nằm tại `apps/api/tests/datasets/rag-context.v1.json`. Đây là dữ liệu giả để kiểm tra hành vi, không dùng huấn luyện model, không chứa lịch sử hoặc nội dung doanh nghiệp lấy từ database. Không import dataset vào mã chạy production.

## Phạm vi và nhãn kỳ vọng

150 tình huống chia thành 13 nhóm: xã giao, kiến thức chung, thống kê tài khoản, danh mục tài liệu, metadata, tóm tắt, tra cứu nội dung, kiểm tra quyền/dữ liệu không hợp lệ, chia sẻ ra ngoài, nhiều nguồn, trả mã để hoàn tất tác vụ chờ, đính chính tên nguồn và hội thoại tiếp nối. Nhóm hội thoại có 26 tình huống, tóm tắt có 16, đính chính có 8; các nhóm còn lại mỗi nhóm 10. Có câu không dấu, viết hoa/khoảng trắng, tên viết liền và các lỗi đã gặp.

Mỗi nhóm có `expected` mặc định; từng case ghi đè bằng `expected` riêng. Mỗi case có `id`, `split`, `question`; có thể kèm `actor`, `scope`, `history`, `setup`, `newSession`, `revokeAfterHistory` và `rewriteQuestion`. `titles` và `codes` đổi tên/mã fixture cho ca tái hiện cụ thể (có thể thêm nguồn C); `failHistory` mô phỏng model trả NO_CONTEXT ở lượt trước để kiểm tra đính chính sau thất bại.

- `intent`: nhóm nghiệp vụ do bộ hiểu yêu cầu trả về; không phải quyền truy cập hay cam kết truy vấn thành công.
- `status`/`http`: trạng thái nghiệp vụ hoặc HTTP mong đợi.
- `sources`: các tài liệu phải xuất hiện trong citations. `listed` kiểm tra riêng danh sách tìm thấy, `total` kiểm tra số lượng. Nguồn thống kê/xã giao không có citation tài liệu.
- `model`: không gọi model, trả lời phổ thông, RAG, tóm tắt, hoặc chỉ truy hồi. Kiểm tra cả số lần gọi embedding/model và ngữ cảnh nguồn gửi vào model.
- `table`, `clarify`, `answerContains`: yêu cầu định dạng, làm rõ hoặc số liệu/metadata xác định. Không so khớp nguyên câu văn do LLM sinh.

Fixture A là `Quy trình chung`/`PUB.01`, công khai, có nội dung hạn nộp hồ sơ. B là `baocao`/`PB.02`, thuộc phòng B. Chỉ B có một liên kết chia sẻ ngoài do User B tạo. User A không đọc được B. `scope` là bí danh fixture, không phải ID thật và không được gửi nguyên dạng vào API. Mỗi tình huống tạo app/repository mới trong bộ nhớ; không kết nối Atlas hoặc Ollama thật.

## Chạy và đọc báo cáo

Tại thư mục gốc:

```bash
npm run test:rag-eval -- --split development
npm run test:rag-eval -- --split holdout
npm run test:rag-eval
```

Lệnh cuối chạy toàn bộ. Kết quả chi tiết và tổng hợp theo nhóm nằm tại `tmp/rag-evaluation/jest-<split>.json` và `summary-<split>.json`. Lệnh trả exit code khác 0 nếu có ca lỗi, thiếu kết quả hoặc bị bỏ qua trong phần đang chọn. Báo cáo cũ được đánh dấu lại trước khi chạy để tránh đọc nhầm kết quả lần trước. Suite cũng chạy trong `npm run test:integration`.

126 ca development dùng để phát triển, 24 ca holdout được chạy riêng sau đó. Khi đã đọc lỗi của holdout và sửa theo lỗi ấy, nhóm đó trở thành bộ hồi quy đã biết; cần bổ sung bộ chưa xem mới trước lần đánh giá độc lập tiếp theo. Không báo 100% trên dataset này là độ chính xác với mọi câu hỏi thực tế. Nhóm đính chính bổ sung từ lỗi thực tế thuộc development, không phải holdout mới.

Lần đánh giá ngày 2026-11-24: bộ development phát hiện 4 trường hợp (lời đề nghị có “có thể”, lời chào trước yêu cầu tóm tắt, “tổng cộng” trong câu đếm và hỏi tiếp về ý thứ hai). Sau sửa đạt 96/96. Holdout lần đầu đạt 23/24, phát hiện nhầm “tài liệu nằm” với tài liệu thứ năm do bỏ dấu. Đã sửa nhận diện số thứ tự có dấu hiệu “thứ/số” hoặc số viết bằng chữ số; toàn bộ 120 ca hồi quy sau sửa đã qua.

Sau đối chiếu báo cáo rà soát đã nhận, bổ sung 12 ca development cho tiền tố tóm tắt có dấu/không dấu và tham chiếu ý/bước bằng chữ số trực tiếp (có và không có lịch sử). Cả 12 ca lỗi trước sửa, qua sau sửa. Giữ phân biệt “Bản tóm tắt” với “Bạn tóm tắt”; số thứ tự tài liệu viết bằng chữ vẫn cần “thứ/số”, còn chữ số có thể dùng trực tiếp.

## Giới hạn và duy trì

ADR-039 bổ sung hai phép đánh giá riêng cho luồng mới:

- `apps/api/tests/integration/semanticConversation.test.ts` bật planner, cung cấp kế hoạch model giả và gọi Express API thật. Kiểm tra dispatch, số liệu thật từ repository, source/filter, pending, schema, mất quyền trong generation và provenance nguồn lịch sử. Bộ 150 ca ở trên tiếp tục chạy với planner tắt để kiểm tra tương thích executor/luồng cũ; không coi đó là 150 ca model ngữ nghĩa đã hiểu đúng.
- Sau build API, chạy `node --env-file=.env scripts/evaluate-semantic-planner.mjs` để gọi Ollama đang cấu hình với 8 hội thoại giả, không Atlas hoặc dữ liệu sản xuất. Script kiểm tra action/nguồn/định dạng, vai trò-trạng thái tài khoản, trường metadata và câu hỏi độc lập cho ý đang nhắc; báo cáo `tmp/rag-evaluation/semantic-live*.json`. Có thể thêm `--only answer-point,metadata` cho phần kiểm tra sâu. Báo cáo chỉ lưu chẩn đoán tham số của fixture giả, không lưu prompt hoặc câu trả lời sản xuất.

Lần thử trực tiếp qwen3.5:4b đầu đạt 3/8 ca cơ bản. Sau schema phân biệt từng action, slot bộ lọc đếm nullable và ưu tiên current_question cuối input, 8/8 ca cơ bản qua. Những ca này đã được dùng để chỉnh thiết kế/prompt, chưa là holdout độc lập. Kết quả không đo đầy đủ chất lượng câu trả lời cuối hoặc hiệu năng VPS CPU. Bước triển khai tiếp theo cần bộ đánh giá độc lập và nghiệm thu đầu ra trên tài liệu mẫu được phép sử dụng.

Hai ca `answer-point` và `metadata` được chạy lại với điều kiện chặt hơn: query phải nhắc chủ đề thật ở ý thứ hai (không chỉ trả action/current), metadata phải đúng field uploader. Cả 2/2 qua; báo cáo riêng ở `semantic-live-answer-point_metadata.json`. Không dùng kết quả này để suy ra mọi câu hỏi tiếp nối đều được hiểu đúng.

Model trong bộ 150 ca là giả lập. Nó trả JSON từ các nguồn thật sự được app đưa vào prompt; riêng diễn giải tiếp nối có đầu ra giả lập rõ trong `rewriteQuestion`. Kết quả đo được là phân luồng, quản lý ngữ cảnh, quyền và nguồn. Bộ 150 ca chưa đo độ đúng nội dung, độ trung thực, chất lượng diễn giải hoặc độ trễ của Ollama thật. Kiểm thử không chứng minh câu “ý thứ hai” được model thật hiểu đúng trong mọi hội thoại.

Khi gặp lỗi mới, bổ sung case với lịch sử tối thiểu và nhãn hành vi đúng, xác nhận ca thất bại trước khi sửa, chạy bộ development rồi toàn bộ kiểm thử. Không thay nhãn để chiều theo output đang sai. Không chép token, tên người dùng thật hoặc nội dung tài liệu nhạy cảm vào dataset. Với đánh giá model thật, cần bộ tài liệu mẫu được phép sử dụng và người chấm nội dung; không tự động gửi dữ liệu sản xuất.

Tóm tắt tài liệu dài vẫn chỉ đọc lượng nội dung giới hạn; việc có bộ đánh giá không giải quyết giới hạn này. Không có fine-tuning, model mới hay dependency mới trong thay đổi này.
