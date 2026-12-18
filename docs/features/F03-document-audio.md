# F03.3 — Phiên bản âm thanh của tài liệu

## Giao diện điều khiển — 2026-12-05

Nhóm phát/tua tách khỏi lặp lại/bản ghi/tốc độ và âm lượng. Nút phát chính nổi bật, vùng chạm nút ít nhất44px, nhãn truy cập và focus bàn phím được giữ; trạng thái đang tải có phản hồi và tôn trọng reduced motion. Nút tạo âm thanh chính, xóa dạng viền có icon và xác nhận như cũ. Tải lại khi lỗi có cùng kiểu với nút tải lại tài liệu, khóa khi request đang chạy. Không đổi API, phân quyền, cách lưu/phát hoặc pipeline VieNeu.

## Tăng tốc bằng model đã nạp — ADR-055, 2026-12-05

Tái sử dụng model trong một CPU worker giữa các phần/tài liệu qua FIFO hiện có. VIENEU_KEEP_ALIVE_MS=30000 mặc định,0 tắt, tối đa300000. Phần đầu vẫn có thời gian khởi động; phần tiếp theo không import/nạp lại model. Không giảm số bước/đổi voice/seed hoặc đặt trần đọc ngắn hơn. Idle/crash/cancel/config switch có cleanup và fencing process trước start mới; shutdown gọi close sau drain. Catalogue, GET status và playback không nạp worker. API/schema/lịch sử/partial/source ACL không đổi. Đo engine trên3đoạn mẫu local phải được phân biệt với thời gian toàn bộ pipeline/web cho mọi tài liệu.

## Tạo bản dài và ổn định — ADR-054, 2026-12-05

- Mặc định900ký tự/phần,1000phần,512MiB/playlist; ưu tiên kết thúc câu nhưng giữ đủ text/source ID. Python vẫn tự chia đoạn Nano ngắn bên trong; không tăng độ dài infer Nano để kéo dài cả bản.
- Một VieNeu CPU child chạy mỗi lúc; FIFO tối đa4chờ, timeout15phút, retry tối đa2attempt cho timeout/process exit. Input/runtime/WAV sai không retry. Timeout mỗi attempt300giây, WAV mỗi phần16MiB. Seed42 theo cấu hình, pipeline identity thay đổi để không tái sử dụng nhầm bản tạo với thuật toán cũ.
- Heartbeat trong khi chờ/đọc không ghi đè sections, giữ lease/CAS. Manager bị khóa/thu hồi/quyền đổi hoặc lease mất sẽ abort job/child; source/revision/hash kiểm tra trước/sau request. Tắt API hủy và drain generation trước đóng MongoDB.
- Giữ mọi bản READY cũ, prefix đã lưu chỉ thành partial khi còn hợp lệ. Không tự tiếp tục phần dở hoặc công việc sau restart; người quản lý chủ động tạo lại. Metadata dự kiến vượt15MiB trả409 trước generation, đề nghị xóa bớt version cũ. Public/USER không tạo audio, Play không nạp engine.

## Engine duy nhất: VieNeu — ADR-050, 2026-12-04

Chỉ voice vieneu__<id> của catalogue cấu hình được tạo mới/tạo lại. Không có lựa chọn ElevenLabs/Piper hoặc fallback. Legacy environment flags/keys bị bỏ qua, không còn kích hoạt engine/validation khởi động. Bản WAV/MP3 đã lưu vẫn phát theo cùng ACL/grant và không gọi generation engine. Khi VieNeu tắt thì can_generate=false, catalogue rỗng nhưng các bản đã lưu vẫn nghe được. Standalone /speech/voices và /documents/{id}/speech không còn mount (404); UI dùng Audio Version endpoints hiện có.

## Chọn bản vừa tạo và chống phản hồi cũ — 2026-12-04

- POST thành công giữ đúng audioId đã được server nhận. Khi polling thấy bản đó READY, select/player chuyển sang bản mới; không tự phát. Trong lúc tạo vẫn có thể nghe bản cũ; nếu người dùng chủ động đổi lựa chọn thì không tự giành lại lựa chọn đó khi hoàn tất.
- Tạo thất bại giữ bản READY cũ và thông báo lỗi. Khi đổi tài liệu/token, response cũ không thay thế status/voice/selection/busy của tài liệu hiện tại; GET đến muộn không ghi đè GET mới. Không tự gửi lại POST, không gọi engine khi nghe; contract/lifecycle/backend ACL không đổi.
- Nghiệm thu local bằng VieNeu thật với câu/tài liệu synthetic: tạo/lưu/đọc lại2section READY không partial, WAV được browser decode/phát/tạm dừng/đổi tốc độ. ElevenLabs không bị gọi trong kiểm tra runtime, không sửa bản âm thanh doanh nghiệp.

## Điều chỉnh điều khiển Audio — 2026-11-06

- Theo yêu cầu mới nhất, gỡ phần Đọc bằng trình duyệt khỏi tab Âm thanh ở cả Admin/User, thay thế quyết định bật Web Speech bên dưới. Tab chỉ quản lý/nghe Audio Version đã lưu; tiến độ tạo giữ nguyên. Không truyền raw text/structured content vào DocumentAudioPlayer cho Web Speech nữa.
- Phát lại từ đầu dùng icon replay mũi tên vòng ngược; nút bên phải Lặp lại nội dung dùng icon repeat hai mũi tên nối vòng. Giữ tooltip/aria-label/aria-pressed và xử lý phát/lặp hiện hành, dùng chung cho nội bộ/public.

## Thanh tiến độ tạo âm thanh — 2026-11-06

- Khu vực tạo Audio của Admin hiển thị thanh tiến độ, phần đã lưu/tổng phần và phần trăm; cập nhật qua GET status mỗi 3 giây. Dữ liệu lấy từ tổng số phần lưu khi claim và sections đã persist, không giả lập theo thời gian. Khi lưu đủ phần nhưng chưa READY, hiển thị đang hoàn tất ở 99%; thanh biến mất khi READY/FAILED, nhãn trạng thái/thông báo lỗi hoặc bản chưa đầy đủ theo luồng hiện có.
- Record cũ thiếu tổng phần hiển thị đang xử lý không xác định phần trăm. Tải lại/rời trang rồi quay lại tiếp tục đọc tiến độ từ server. Thanh dùng theme token, nhãn truy cập và số đếm, không phụ thuộc màu. Không hiển thị tiến độ generation cho USER/public, không mở quyền hoặc gọi thêm TTS.

## Nhiều giọng VieNeu và Turbo CUDA — 2026-12-15

Danh mục giữ ID của giọng Nano mặc định và thêm các giọng dựng sẵn. Cấu hình đủ ba biến VIENEU_GPU_* thêm nhóm Turbo GPU với ID vieneu__gpu__<voice>. CPU và GPU dùng cùng FIFO và lifecycle tiến trình, mỗi API chỉ xử lý một section cùng lúc. Nếu GPU lỗi, Admin có thể chọn một giọng CPU và yêu cầu lại. Bản âm thanh đã lưu vẫn phát được. Sinh âm thanh cục bộ, không tải model trong request. Không đổi hình dạng API hay schema.

## VieNeu v3 Nano CPU — ADR-034, 2026-11-06

- Thêm lựa chọn `vieneu__<voice_id>` trong catalogue Audio Version. Cấu hình Python CLI/model/preset/thread/steps/timeout tại backend; không đưa đường dẫn ra DTO. Catalogue, status và playback không nạp model; chỉ Admin tạo/tạo lại mới spawn process ONNX CPU với nội dung stdin, không shell. Process thoát sau mỗi section, một process VieNeu đồng thời trong mỗi Node process.
- Runtime `vieneu==3.8.3` trong venv riêng, không PyTorch/CUDA; không thêm server hoặc thay stack. Model tải trước trên disk; inference offline, không gửi text đến provider bên ngoài. Không tự fallback tới ElevenLabs. Giữ ACL, READY, lease/CAS, playlist/history và grant hiện có; không đổi API/data model.
- Local có thể bật VieNeu, cloud mặc định tắt. Chi tiết cài đặt ở `scripts/vieneu/README.md`; nếu thay file model phải đổi `VIENEU_MODEL_ID`. Chất lượng/tốc độ cần nghiệm thu bằng thao tác tạo thật của Admin.

## Giữ âm thanh đã tạo khi lỗi giữa chừng — 2026-11-06

- Khi provider hoặc lưu phần tiếp theo lỗi sau ít nhất một section đã lưu thành công, chuyển sang READY với `is_partial: true` và giữ lý do an toàn trong `error`. Player nghe đến hết phần đã tạo, không cần đủ toàn tài liệu; có thông báo bản chưa đầy đủ ở cả nội bộ/public. Nếu chưa tạo được section nào, giữ FAILED.
- Kiểm tra lại quyền actor, tài liệu READY, revision/source hash và generation CAS/lease trước khi công bố bản dở. Nếu không còn hợp lệ, vẫn FAILED; không mở quyền nghe hoặc public grant.
- API trả transcript/timing chỉ cho các section đã lưu. Bản dở có thể nằm trong lịch sử, chọn nghe/xóa/chia sẻ như bản READY. Tạo lại là generation mới và vẫn giữ bản dở; không tự tiếp tục từ điểm lỗi hoặc gọi thêm ElevenLabs khi nhấn Play. Bản đã FAILED từ trước thay đổi này chưa được tự khôi phục.

## Bổ sung đọc bằng trình duyệt — 2026-11-06

- User/Admin có quyền đọc tài liệu READY có thể chọn Đọc bằng trình duyệt tại tab Âm thanh, ngay cả khi chưa có bản âm thanh lưu hoặc dịch vụ tạo Audio Version chưa được cấu hình.
- Dùng nội dung structured đã tải theo ACL, fallback raw text; Web Speech API ưu tiên giọng tiếng Việt trên thiết bị, chia đoạn ngắn và cho phép tạm dừng/tiếp tục/dừng. Dừng khi đổi nội dung hoặc rời tab; bỏ qua callback của phiên cũ khi đọc lại.
- Hiển thị khi trình duyệt không hỗ trợ, thiếu nội dung hoặc đọc thất bại. Giọng có thể dùng dịch vụ online của browser/OS. Không gửi yêu cầu tạo giọng tới backend hoặc xuất file.
- Audio Version, API, dữ liệu, quyền public/share và các bản đã lưu giữ nguyên. Public chưa bật Web Speech.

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
- POST tạo Audio trả 202/PENDING; worker nền chuyển PROCESSING, READY hoặc FAILED. GET theo dõi. Yêu cầu đang xử lý trả 409; gửi lại READY đầy đủ cùng nguồn/model/voice dùng lại kết quả nếu regenerate=false. Bản `is_partial` không được tái sử dụng như bản đầy đủ.
- Lease/generation fencing ngăn hai worker xuất bản cùng record. Lease hết hạn hiển thị FAILED và cho Admin retry. Không tự gọi provider khi retry chưa được yêu cầu; không tự tiếp tục công việc sau restart.
- Audio cũ được cảnh báo khi revision/source hash khác hiện tại. Public không thấy/nghe bản lỗi thời. Nếu nội dung đổi giữa lúc tạo, worker thất bại; không xuất bản phần dở.
- Player nằm trong Document View; hỗ trợ play/pause/stop, ±5s, progress/seek xuyên playlist, replay/loop, speed và transcript có highlight/click-to-seek. Đây là highlight theo section, không phải từng từ. Thời lượng section Piper đo từ WAV PCM; playlist offsets cộng dồn thời lượng thật.
- Admin quyết định allow_audio và allow_audio_download, kể cả trên link do USER tạo; chỉ bật grant nghe khi có Audio hiện tại READY. Tải Audio từng phần; quyền độc lập với allow_download của bản gốc.
- Public không có endpoint generate/delete/regenerate hoặc cấu hình giọng. Mỗi request playback kiểm tra share active, expiry/revoke, document READY, revision/source hash. Không trả URL storage hay metadata quản trị.
- Xem bản gốc dùng allow_original_view riêng; PDF giữ file gốc, Office dùng converter PDF hiện có. Tab Liên kết dùng DTO đã lọc quyền; target private chỉ có thông báo chung và nút đăng nhập.

Kiểm thử: source/current revision, role, authentication, invalid body/path/query, hidden/missing resources, duplicate generation, safe failure/retry, lease expiry/fencing, storage cleanup, playback không gọi provider, grant nghe/tải độc lập, revoke/expiry và stale public audio. Nghiệm thu nghe thật và responsive/browser cần môi trường có Browser/provider/storage hoạt động.

Provider failure: lưu thông báo tiếng Việt đã ánh xạ allowlist của ElevenLabs (quota/key/quyền/model/voice/gói/quá tải), không lưu thông điệp thô upstream. Không có section thì FAILED; có phần đã lưu và kiểm tra hợp lệ thì READY với `is_partial: true`. Lỗi khác giữ thông báo chung. Không đổi trạng thái hay xóa các bản READY cũ khi upstream từ chối generation.

quota_exceeded không được diễn giải chắc chắn là tài khoản hết toàn bộ credit. Nếu thông báo upstream có remaining/required credit, chỉ trích xuất số nguyên an toàn vào mẫu thông báo; dữ liệu còn lại không được lưu/log. API/schema không đổi.

ADR-031: cấu hình local/deployment hiện hành dùng ElevenLabs, tắt Piper/VAIS1000. Chỉ catalogue ElevenLabs xuất hiện; không cần native binary/model trên Render. Các bản WAV/MP3 đã lưu tiếp tục phát sau ACL/grant, không phụ thuộc engine đang bật. Không thay đổi lifecycle/history.
