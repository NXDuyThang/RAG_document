# F03.3 — Phiên bản âm thanh của tài liệu

## Quyết định hiện hành — 2026-10-06

- Người dùng xác nhận mô hình Audio Version: mỗi tài liệu có phiên bản âm thanh được người quản lý tạo, quản lý và chọn chia sẻ. Người quản lý hiện là ADMIN theo mô hình role đã có; USER nghe theo ACL.
- Dùng Piper executable/model trên máy chủ qua SpeechProvider để tạo WAV thật. ADR-029 bổ sung ElevenLabs làm lựa chọn độc lập để tạo file MP3 có alignment; không dùng browser speech để thay thế Audio Version. Không thêm Python API hoặc database khác; Node spawn binary không shell, nội dung gửi stdin, file tạm được dọn, giới hạn timeout/dung lượng cấu hình.
- Lưu file playlist private và metadata MongoDB, trạng thái PENDING/PROCESSING/READY/FAILED, revision/hash và lease/CAS như thiết kế dưới đây. Chỉ tạo khi Admin yêu cầu; Play không tạo lại file hoặc gọi engine.
- Khôi phục grant nghe/tải riêng: chỉ ADMIN thay đổi quyền Audio, chỉ share bản READY đúng nguồn hiện tại; allow_audio_download cần allow_audio. USER có quyền quản lý link của mình chỉ giữ nguyên grant Audio đã được Admin quyết định. Public không có generation/control engine.
- Duration lấy từ WAV PCM container; không giả lập timestamp từng từ. Highlight/seek theo section; không thêm fine-tuning/voice cloning. Engine/model được cài riêng trên host API; bản ghi/file có sẵn vẫn nghe được khi tắt TTS.
- Catalogue giọng Piper hỗ trợ nhiều model và speakerId trong model nhiều người đọc, cấu hình PIPER_VOICES phía server. Admin chọn voice_id khi tạo Audio Version; id phải thuộc catalogue. File đã lưu giữ voice_id/voice_name của generation, không đổi khi chọn giọng khác trong giao diện; muốn đổi phải tạo lại. Không đưa đường dẫn model hoặc speaker config vào DTO.

## Thiết kế Audio Version hiện hành

Theo kế hoạch Public Share/Audio và yêu cầu triển khai phần còn thiếu ngày 2026-10-06.

- Admin tạo/tạo lại/xóa Audio; USER chỉ nghe phiên bản đã lưu khi có ACL. Không thêm role Manager ngoài mô hình hiện hành.
- Nguồn là title và `document_contents` của document READY. Không nhận text tùy ý và không dùng document_chunks. Normalizer chọn trường hiển thị, NFC/khoảng trắng, bảng normalized thay raw; giữ Unicode, số/URL và viết tắt nguyên văn. Piper dùng model/config được cài trên host; ElevenLabs dùng key/model/allowlist cấu hình server. voice_id dạng piper__<id> hoặc elevenlabs__<id>.
- Chia đoạn theo element/hàng bảng và giới hạn input provider. Playlist lưu private storage bằng StorageService, metadata lưu MongoDB. Một generation hiện hành cho mỗi document và retained_versions chứa các bản READY cũ. Tạo lại không xóa bản cũ; người có ACL chọn nghe các bản đã lưu và ADMIN xóa từng bản bằng audioId. không tạo Audio tóm tắt trong vòng này.
- POST tạo Audio trả 202/PENDING; worker nền chuyển PROCESSING, READY hoặc FAILED. GET theo dõi. Yêu cầu đang xử lý trả 409; gửi lại READY cùng nguồn/model/voice dùng lại kết quả nếu regenerate=false.
- Lease/generation fencing ngăn hai worker xuất bản cùng record. Lease hết hạn hiển thị FAILED và cho Admin retry. Không tự gọi provider khi retry chưa được yêu cầu; không tự tiếp tục công việc sau restart.
- Audio cũ được cảnh báo khi revision/source hash khác hiện tại. Public không thấy/nghe bản lỗi thời. Nếu nội dung đổi giữa lúc tạo, worker thất bại; không xuất bản phần dở.
- Player nằm trong Document View; hỗ trợ play/pause/stop, ±5s, progress/seek xuyên playlist, replay/loop, speed và transcript có highlight/click-to-seek. Đây là highlight theo section, không phải từng từ. Thời lượng section Piper đo từ WAV PCM; playlist offsets cộng dồn thời lượng thật.
- Admin quyết định allow_audio và allow_audio_download, kể cả trên link do USER tạo; chỉ bật grant nghe khi có Audio hiện tại READY. Tải Audio từng phần; quyền độc lập với allow_download của bản gốc.
- Public không có endpoint generate/delete/regenerate hoặc cấu hình giọng. Mỗi request playback kiểm tra share active, expiry/revoke, document READY, revision/source hash. Không trả URL storage hay metadata quản trị.
- Xem bản gốc dùng allow_original_view riêng; PDF giữ file gốc, Office dùng converter PDF hiện có. Tab Liên kết dùng DTO đã lọc quyền; target private chỉ có thông báo chung và nút đăng nhập.

Kiểm thử: source/current revision, role, authentication, invalid body/path/query, hidden/missing resources, duplicate generation, safe failure/retry, lease expiry/fencing, storage cleanup, playback không gọi provider, grant nghe/tải độc lập, revoke/expiry và stale public audio. Nghiệm thu nghe thật và responsive/browser cần môi trường có Browser/provider/storage hoạt động.

Provider failure: job FAILED lưu thông báo tiếng Việt đã ánh xạ allowlist của ElevenLabs (quota/key/quyền/model/voice/gói/quá tải), không lưu thông điệp thô upstream. Lỗi khác giữ thông báo chung. Không đổi trạng thái hay xóa các bản READY đã lưu khi upstream từ chối generation.

quota_exceeded không được diễn giải chắc chắn là tài khoản hết toàn bộ credit. Nếu thông báo upstream có remaining/required credit, chỉ trích xuất số nguyên an toàn vào mẫu thông báo; dữ liệu còn lại không được lưu/log. API/schema không đổi.

ADR-031: cấu hình local/deployment hiện hành dùng ElevenLabs, tắt Piper/VAIS1000. Chỉ catalogue ElevenLabs xuất hiện; không cần native binary/model trên Render. Các bản WAV/MP3 đã lưu tiếp tục phát sau ACL/grant, không phụ thuộc engine đang bật. Không thay đổi lifecycle/history.
