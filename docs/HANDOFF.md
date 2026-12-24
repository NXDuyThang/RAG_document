# Handoff

## Xóa vĩnh viễn từ thùng rác

Tại **Quản trị → Kho tài liệu → Thùng rác**, chọn **Xóa vĩnh viễn** trên đúng hàng và đối chiếu tên trong hộp xác nhận. Cần cập nhật Web và API cùng phiên bản. Web gửi `DELETE /api/v1/admin/trash/{documentId}` kèm `deleted_at` của hàng. Tải lại thùng rác khi API báo xung đột. Khi dọn dẹp bị gián đoạn, hàng giữ trạng thái đã bắt đầu xóa để Admin thử lại. Để diễn tập, dùng tài liệu QA riêng cùng kho lưu trữ thử nghiệm. [Báo cáo QA lần 5](UIUX_REVIEW_5.md)

## Tiếp tục hội thoại trong tab Hỏi đáp tài liệu

Triển khai lại API và Web để áp dụng cửa sổ diễn giải riêng cho một tài liệu và khôi phục phiên. Hai biến tùy chọn `RAG_DOCUMENT_HISTORY_MAX_TURNS` và `RAG_DOCUMENT_HISTORY_MAX_CHARS` mặc định lần lượt là 10 và 12000. Thử hỏi một câu trong tab, tải lại, mở **Hỏi đáp** và gửi câu hỏi tiếp nối. Dùng **Hỏi mới** để bắt đầu phiên mới trong tài liệu.

## Phiên đăng nhập theo hoạt động

Triển khai API và Web cùng phiên bản. API tự tạo TTL index cho collection `auth_sessions` khi chạy. Các phiên cũ dùng bộ nhớ có thể cần đăng nhập lại một lần sau triển khai. Các phiên tạo sau cập nhật dùng chung hạn bất hoạt trong MongoDB qua các tiến trình API.

`JWT_ACCESS_TTL=8h` trong cấu hình mẫu là thời hạn từng JWT, với mức tối thiểu 6 phút. Client gửi `POST /auth/session/activity` khi người dùng thao tác và dùng JWT mới nếu nhận `200`. Nhận `204` khi phiên còn hạn và JWT chưa cần thay. Sau 5 phút bất hoạt, phiên trả `401`. Nút Đăng xuất gửi `POST /auth/session/logout` để thu hồi phiên hiện tại.

## Hỏi đáp tự nhiên

Build lại web và API để áp dụng thay đổi ô nhập, hợp đồng xác thực và prompt. Giới hạn truyền tải hiện hành là 1 MiB cho body JSON và 16 KiB cho trường câu hỏi multipart. API trả 413 khi vượt kích thước truyền tải. Ngân sách model, timeout và rate limit vẫn lấy từ cấu hình hiện có.

## Nhập tài khoản từ tệp

Mở **Tài khoản → Thêm tài khoản → Thêm hàng loạt**. Chọn CSV phân cách bằng dấu phẩy hoặc TSV, mã hóa UTF-8, tối đa 100 KiB và 50 tài khoản. Thứ tự cột là `username,display_name,password,email`, trong đó email tùy chọn. Có thể có hàng tiêu đề cùng tên cột. Chọn vai trò và phòng ban, kiểm tra phần xem trước rồi xác nhận. Mỗi tài khoản nằm trên một dòng. Thông tin trong tệp được đọc ở trình duyệt và dùng API thêm tài khoản hiện có.

## Giao diện điện thoại và bảo vệ HTTP

Chạy với Node.js 22 trở lên và cài từ lockfile. Kiểm tra `WEB_ORIGIN` trùng origin công khai khi web gọi API khác origin. Trong cấu hình Linode, Nginx và API cùng máy, proxy gọi API qua loopback. Nginx phải ghi đè `X-Forwarded-For` và `X-Forwarded-Proto` như mẫu. Chỉ cho Nginx truy cập API từ phía mạng công khai.

`API_RATE_LIMIT_PER_MINUTE` mặc định 600 lượt/IP/phút cho mỗi tiến trình API. Mẫu Nginx thêm giới hạn 20 lượt/giây/IP, burst 40 và tối đa 24 kết nối đang xử lý/IP cho API. Cài lại mẫu vào cấu hình Nginx hiện hành, kiểm tra bằng `nginx -t` và reload bằng quy trình triển khai của máy. Workflow deploy mã nguồn không chép đè cấu hình Nginx. Nếu bổ sung CDN, chỉ khôi phục IP từ dải proxy đã xác minh và điều chỉnh giới hạn theo tải thực tế.

## CI/CD cho Akamai Linode

GitHub Actions chạy `npm ci`, build contracts, lint, typecheck, unit test, integration test và production build cho pull request và push vào `main`. Job deploy chạy sau CI trên `main` khi repository variable `LINODE_DEPLOY_ENABLED=true`. Lần đầu cần chuẩn bị máy trước khi bật biến này.

1. Chuẩn bị một Linode Ubuntu với Node.js 24 và npm trên PATH của systemd, Nginx, curl, `flock` (util-linux) và Certbot 5.4 trở lên nếu dùng IPv4 công khai. Cài LibreOffice và phông chữ phù hợp để xem Office. Nếu dùng OCR Tesseract, cài thêm dữ liệu ngôn ngữ Việt/Anh. Dùng Cloud Firewall cho cả các giao diện công khai. Chỉ mở 80/443 cho web và 22 cho nguồn SSH cần thiết để quản trị và triển khai. Cổng 3000, 4000 và Ollama chỉ phục vụ nội bộ. Kiểm tra phiên bản Node và các cổng còn trống trước khi cấu hình. [Akamai Cloud Firewall](https://techdocs.akamai.com/cloud-computing/docs/cloud-firewall)
2. Tạo user Linux `ragdeploy` có thư mục home, khóa SSH riêng cho GitHub Actions và thư mục `/opt/document-rag/releases` thuộc user này. Cài `deploy/linode/deploy-release.sh` vào `/usr/local/bin/document-rag-deploy`, sở hữu `root:root` và mode `0755`. Cài hai unit vào `/etc/systemd/system/` với sở hữu `root:root`, dùng `sudo systemctl daemon-reload` rồi `sudo systemctl enable document-rag-api.service document-rag-web.service`. Chép quy tắc từ `sudoers.example` vào `/etc/sudoers.d/document-rag` bằng `visudo`. Hai unit được khởi động trong lần deploy đầu tiên. Khóa SSH của Actions chỉ gắn với `ragdeploy`, không dùng khóa quản trị VPS.
3. Tạo `/etc/document-rag/api.env` từ `.env.example`, sở hữu `root:root` và mode `0600`. Đặt `NODE_ENV=production`, `API_PORT=4000`, `API_BASE_URL=http://127.0.0.1:4000/api/v1` và `WEB_ORIGIN=https://<IPv4-hoặc-tên-miền>`. Đặt MongoDB URI, tên database, tên Atlas Vector Search index và JWT secret của production. Thêm IP ra ngoài của VPS vào Atlas IP Access List. Nếu tái sử dụng index, giữ model embedding, số chiều và cấu hình embedding tương thích với dữ liệu đã lập chỉ mục. Đảm bảo Ollama và các model đang dùng truy cập được từ VPS. Nếu `STORAGE_DRIVER=local`, dùng đường dẫn tuyệt đối ngoài thư mục release và cấp quyền đọc/ghi cho `ragdeploy`. Khi chuyển dữ liệu cũ, sao lưu và sao chép cả tệp local tương ứng với `storage_key`; với `google_drive`, giữ đúng cấu hình kho và quyền đối với các ID đã lưu. [Atlas IP Access List](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
4. Bật hai luồng đăng nhập bằng `ADMIN_AUTH_DRIVER=nks`. Chọn `NKS_ADMIN_IDENTIFIER`, `NKS_ADMIN_IDENTIFIERS`, `NKS_LOCAL_ADMIN_USERNAME` và một phòng ban đang `ACTIVE` đúng tên `NKS_DEFAULT_USER_DEPARTMENT_NAME`. Hệ thống thử mật khẩu MongoDB trước rồi gọi API NKS khi không khớp. Tài khoản NKS mới hợp lệ ngoài allowlist được tạo thành `USER` thuộc phòng ban mặc định, còn identifier Admin theo cấu hình hiện có giữ luồng cấp quyền Admin. Kiểm tra ánh xạ Admin trước khi bật. Script `sync:nks-admins` có thể hạ cấp Admin ngoài allowlist nên cần đối chiếu danh sách trước khi chạy. Phiên hồ sơ NKS nằm trong bộ nhớ API và có thể cần đăng nhập lại sau deploy.
5. Thay `SITE_HOST`, `REQUEST_SIZE` và `API_READ_TIMEOUT` trong `nginx.conf.example`. Lấy `REQUEST_SIZE` từ `node deploy/linode/request-size.mjs <api.env>`. Chọn `API_READ_TIMEOUT` phù hợp thời gian xử lý và timeout của backend. Cài riêng khối HTTP trước và tạo `/var/www/document-rag-acme`. Khi chưa có tên miền, chạy `sudo certbot certonly --webroot -w /var/www/document-rag-acme --preferred-profile shortlived --ip-address <IPv4>` để cấp chứng chỉ công khai. Khi đã cấp chứng chỉ, cài khối HTTPS, chạy `sudo nginx -t` rồi reload. Bật bộ hẹn giờ `certbot renew` tương ứng với cách cài Certbot, cấu hình deploy hook chạy `nginx -t && systemctl reload nginx` sau khi gia hạn và kiểm tra bằng `certbot renew --dry-run`. Proxy đưa `/api/v1/` và `/api/auth/login` tới Express, giữ giới hạn login theo IP khách. Các route khác đi tới Next.js. [Let's Encrypt hướng dẫn cấp chứng chỉ IP qua Certbot](https://letsencrypt.org/2026/03/11/shorter-certs-certbot)
6. Tạo GitHub Environment `production` và giới hạn triển khai cho `main` nếu gói GitHub hỗ trợ. Đặt `LINODE_HOST` và `LINODE_PUBLIC_ORIGIN` (URL HTTPS không có dấu `/` cuối) trong variables của environment. Đặt `LINODE_SSH_KEY` và `LINODE_SSH_KNOWN_HOSTS` trong secrets của environment. Xác minh dòng known_hosts từ khóa host của VPS qua Linode Console trước khi lưu. Bật `LINODE_DEPLOY_ENABLED=true` ở cấp repository. Sau khi workflow đã có trên `main`, chạy lần đầu từ `workflow_dispatch` hoặc push một commit đã duyệt. Theo dõi Actions, sau đó kiểm tra đăng nhập LOCAL, đăng nhập NKS mới và đăng nhập lại bằng tài khoản NKS đó, quyền Admin/USER, tải tệp và hỏi đáp qua HTTPS. [GitHub deployment environments](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/deploy-to-environment)

Máy chủ build chính commit đã qua CI, dùng `/api/v1` cùng origin cho trình duyệt. Deploy giữ lại các release dưới `/opt/document-rag/releases` và kiểm tra `/api/v1/health` cùng `/login` qua HTTPS sau khi khởi động lại web/API. Nếu bản mới lỗi, script trỏ lại bản trước và khởi động lại. Rollback mã nguồn không hoàn tác dữ liệu, chỉ mục hoặc cấu hình máy chủ. Theo dõi dung lượng đĩa và giữ bản đang chạy cùng ít nhất một bản để rollback khi dọn các release cũ.

Trang Hỏi đáp chung có nút đính kèm tệp tạm. Backend dùng `RAG_LLM_PROVIDER` và model tương ứng. Khi chọn OpenAI, backend gửi đoạn trích và ảnh trực tiếp qua Responses API với `store: false`. Khi chọn Ollama, dữ liệu được gửi đến endpoint Ollama đã cấu hình. PNG và JPEG cần model hỗ trợ ảnh. Có thể đổi giới hạn bằng `RAG_ATTACHMENT_MAX_FILES`, `RAG_ATTACHMENT_MAX_BYTES` và `RAG_ATTACHMENT_MAX_PDF_PAGES`. Mặc định 3 tệp, 5 MiB mỗi tệp và PDF tối đa 40 trang. Với proxy VPS, giới hạn request body cần đủ cho tổng kích thước tệp cộng phần multipart.

### VieNeu CUDA tùy chọn và danh mục giọng — 2026-12-15

Build và khởi động lại API để hiện các giọng Nano. Máy có CUDA có thể cài runtime Turbo riêng, chạy thử WAV offline và đặt đủ ba biến VIENEU_GPU_* theo scripts/vieneu/README.md. Máy CPU có thể dùng cấu hình cũ. Không cần migration.

## Thùng rác, theo dõi, so sánh và phản hồi — 2026-12-14

Build bằng `npm run build` và cập nhật cả API lẫn web. API tạo index cho thùng rác và document_follows khi khởi động. Không thêm dependency hay biến môi trường. Cần tính dung lượng cho tài liệu trong thùng rác vì vẫn giữ tệp. Không có lịch tự xóa. Client ngoài muốn khôi phục được phải dùng POST /documents/{documentId}/trash thay cho DELETE cũ.

Admin mở Tài liệu → Thùng rác để khôi phục. Hai vai trò mở tài liệu READY → Theo dõi tài liệu và xem chuông sau khi có thay đổi. Admin mở Phiên bản tài liệu → So sánh khi có ít nhất hai bản. Dashboard → Phản hồi câu trả lời chưa chính xác cho phép lọc theo lý do và đánh dấu đã xem hoặc mở lại.

## F03 — Hiệu lực tài liệu (2026-12-14)

Build lại contracts, API và web bằng `npm run build` trước khi cập nhật dịch vụ. Không có biến môi trường, dependency hoặc migration mới. Admin mở chi tiết tài liệu, chọn **Sửa thời hạn**, nhập một hoặc hai ngày rồi lưu. Để trống cả hai ô để xóa. Thời hạn hiển thị theo giờ Việt Nam, không tự thu hồi quyền hoặc dừng chia sẻ.

## F09 — Kiểm tra dữ liệu trước khi nạp (2026-12-14)

Từ thư mục gốc, chạy `npm run seed:demo -- --validate`. Lệnh biên dịch riêng CLI, chỉ đọc dữ liệu cục bộ và không cần cấu hình MongoDB hoặc model. Mã thoát 0 khi kiểm tra đạt, 1 khi dữ liệu lỗi, 2 khi tham số không được hỗ trợ. Số sau dấu # chỉ thứ tự bản ghi, bắt đầu từ 1 sau dòng tiêu đề.

Đặt bản gốc trong `data/demo/files/original/`, bản nạp trong `data/demo/files/ingest/` và `<dataset_id>.provenance.json` bên cạnh `documents.csv`. Dùng mẫu `provenance.example.json`, ghi thời gian ISO, đặt `validation.result` thành `VERIFIED` sau khi người kiểm tra đã đối chiếu tệp. Nếu chuyển đổi, ghi công cụ, phiên bản và thời điểm. Giữ trạng thái chờ cho dữ liệu chưa được duyệt. CLI chỉ kiểm tra tệp của hàng đã VERIFIED. Câu hỏi UNVERIFIED được đếm riêng. Chế độ ghi `--strict` chưa triển khai.

## Reader User: lỗi tải, retry và trạng thái READY — 2026-12-14

Build/restart frontend; backend không đổi trong sub-feature này. documentResource.ts giới hạn headers+body30giây, preview90giây (server chuyển đổi hiện mặc định60giây). Lỗi preview dùng nội dung đã lưu kèm thử lại, trừ401/403 không mở fallback; không bỏ ACL. Không config/dependency/migration mới. Dữ liệu lỗi/hết quyền không giữ trong view; loading/poll/ảnh/download có abort khi rời trang. Word legacy image OCR không hiện dưới ảnh, không xóa raw/canonical hoặc thay nội dung tệp. Vẫn cần re-extract riêng nếu muốn xóa OCR khỏi nội dung đã lưu theo policy trước.

## Bật lịch sử câu trả lời cho planner — 2026-12-14

Build/restart backend. RAG_PLANNER_INCLUDE_HISTORY_ANSWERS defaulttrue, áp dụng cho OpenAI lẫnOllama; đặtfalse nếu không muốn đưa answer cũ vào prompt diễn giải. Khi OpenAI được chọn, phần answer hợp lệ cũng đi ra ngoài kể cả generation dùng Ollama, có thể tăng input tokens trong budget hiện có. API key không đổi/không đưa frontend. RAG_HISTORY_MAX_TURNS default5 (bản cũ6), RAG_HISTORY_MAX_CHARS vẫn6000; .env/VPS đang ghi6 phải tự đổi5 nếu muốn cửa sổ mới. Không sửa .env thật, DB, index hoặc dependency, không cần migration/reindex. Rút gọn theo ký tự serialized, không tóm tắt bằng AI; phần bị cắt có marker để hỏi làm rõ. Lịch sử gốc giữ nguyên, khởi động lại không làm mất chat trong MongoDB.

## Bỏ OCR ảnh nhúng Word — 2026-12-13

Build/restart API; frontend không đổi. Giữ OCR_ENABLED=true và provider/engine hiện hành để PDF scan vẫn đọc được chữ. Không truyền provider vào DocxTextExtractor nữa; không model/dependency/config mới. Chỉ tài liệu xử lý mới/trích xuất lại nhận raw/canonical sạch OCR ảnh. Với DOCX cũ, Admin chủ động dùng re-extract từ tệp gốc để cập nhật phần nội dung đã lưu; reindex bỏ ảnh Word OCR khỏi chunks mới nhưng không xóa text cũ trong raw/canonical. Không tự chạy hàng loạt hoặc thay đổi DB thật. DOCX chỉ ảnh vẫn không lập chỉ mục được (NO_TEXT); ảnh PDF scan vẫn được OCR như trước.

## Nhật ký Admin dễ tra cứu — 2026-12-07

Build/restart API và frontend cùng bản để dùng actor_query/resource_query và nhãn đối tượng. Không biến môi trường, dependency, index hoặc migration mới. Tên tìm kiếm/hiển thị lấy hiện hành; tài liệu đã xóa không có tên, có thể đối chiếu ID trong Xem mã. Tìm chuỗi không phân biệt hoa thường, cần nhập dấu tiếng Việt đúng như tên nguồn (không cam kết bỏ dấu). Với nhật ký lớn, thu hẹp ngày/thao tác; truy vấn giới hạn10s. Chỉ Admin, không dùng log metadata để phục hồi tên.

## Tăng tốc VieNeu giữa các phần — 2026-12-05

Restart API sau khi cập nhật cả mã Node và scripts/vieneu/runner.py. Không cài model/SDK mới. VIENEU_KEEP_ALIVE_MS mặc định30000: giữ model giữa các phần và giải phóng sau30giây idle; chấp nhận0–300000. Đặt0 nếu host cần giải phóng RAM ngay sau mỗi phần. Mặc định đã áp dụng khi .env chưa có biến, không đổi steps/threads/seed hiện hành. Catalogue/status/playback không nạp model; phần đầu vẫn cold start. RAM model sẽ nằm trong lúc tạo và một khoảng idle, chỉ một CPU child mỗi Node process.

Phiên Python JSONL không phải API server, không mở cổng. Worker crash/timeout/cancel được dọn rồi mới start lại theo retry cũ. Shutdown đóng worker sau drain, không đợi idle timeout. Các bản đã lưu không thay đổi hoặc tự tạo lại. Không bảo đảm cùng mức tăng tốc với mọi tài liệu; đoạn dài tốn inference nhiều hơn đoạn ngắn, phần đọc nguồn/DB/storage vẫn có chi phí riêng.

## VieNeu: audio dài và ổn định — 2026-12-05

Restart/rebuild API và frontend. Không cài SDK/model mới: giữ runtime VieNeu3.8.3 và model Nano. `.env` local chỉ đổi DOCUMENT_AUDIO_MAX_INPUT_CHARS=900 và VIENEU_TIMEOUT_MS=300000; các cấu hình mới dùng mặc định. VPS đang ghi giá trị cũ phải cập nhật theo .env.example.

Giới hạn mới: DOCUMENT_AUDIO_MAX_SECTIONS=1000, DOCUMENT_AUDIO_MAX_BYTES=536870912; VIENEU_MAX_OUTPUT_BYTES=16777216 cho một WAV, VIENEU_SEED=42, VIENEU_MAX_ATTEMPTS=2, VIENEU_MAX_QUEUE=4, VIENEU_QUEUE_TIMEOUT_MS=900000. Giữ DOCUMENT_AUDIO_LEASE_MS=600000 lớn hơn timeout một attempt; heartbeat gia hạn khi chờ/tạo nên cả bản có thể chạy lâu hơn lease ban đầu. Không tăng input mỗi phần để kéo dài cả bản. Nhiều Node replica vẫn cần giới hạn CPU host hoặc chỉ một replica bật VieNeu.

Các yêu cầu chờ được xử lý lần lượt; queue đầy/hết thời gian chờ có lỗi an toàn và cần Admin chủ động thử lại. Source/quyền/lease bị thay thì tác vụ hủy; API shutdown abort child và drain trước đóng MongoDB. Không tự resume qua restart; không xóa bản READY cũ. Trước tạo bản dài, nếu báo metadata đầy thì xóa bớt bản audio cũ; đừng tăng byte/file limit để chữa giới hạn record MongoDB. Engine vẫn load/thoát theo từng phần để giải phóng RAM.

## Hồ sơ, phòng ban bản gửi và nút batch — 2026-12-05

Frontend mới ẩn toàn bộ mục CCCD ở Hồ sơ NKS, thay cách giữ thẻ chỉ đọc của bản trước. Dữ liệu/endpoint backend giữ nguyên. Nút Tạo tài khoản hàng loạt ở phía trên bên phải tiêu đề Tài khoản, mobile nằm dưới tiêu đề trước bộ lọc. Tài liệu đã gửi > Gửi tài liệu mới tự chọn phòng ban đang ACTIVE của USER theo /auth/me; vẫn được đổi, không ảnh hưởng phòng ban bản gửi cũ khi sửa. Không thêm cấu hình, dependency hoặc migration; restart/rebuild frontend để thấy thay đổi.

## Thông báo và TXT dừng45% — 2026-12-05

Khởi động lại API/Web để nhận tính năng. API tự tạo index notification_reads khi startup, không có dependency/env mới hoặc backfill tài liệu. Chuông góc trên hỗ trợ hai vai trò, lưu đã đọc trong MongoDB; cập nhật30giây khi tab hiển thị. USER vào Tài liệu đã gửi, Admin vào Duyệt tài liệu từ sidebar. Hộp thông báo phản ánh trạng thái mới nhất mỗi tài liệu, không lưu mọi lần chuyển trạng thái; mục biến mất khi mất quyền/xóa/không còn cần duyệt.

TXT/MD đã FAILED ở embedding cần Admin chọn xử lý lại sau khi API chạy code mới; không cần upload lại file và không tự retry cả kho. Overflow được chia lại từng đoạn, không mất nội dung hoặc đổi model/vector dimension. Không tăng CHUNK_SIZE_WORDS để khắc phục model context nhỏ. Lỗi EMBEDDING_PROVIDER_FAILED cần kiểm tra Ollama/model/kết nối; không chữa bằng chia đoạn. Tệp UTF-16/binary vẫn không được hỗ trợ, phải chuyển UTF-8. Trong lượt này chẩn đoán file lỗi chỉ đọc DB, không thay trạng thái bản ghi.

## Tạo tài khoản hàng loạt — 2026-12-04

Deploy/restart contracts/API/frontend cùng bản, build contracts trước vì thêm MAX_BULK_USERS và response types. Không dependency/env mới hoặc migration; dùng collection/index users hiện có. Không cần chạy seed hoặc script ghi MongoDB để bật chức năng.

Admin mở Tài khoản → Tạo tài khoản hàng loạt, chọn vai trò và phòng ban, dán3–4cột từ Excel không header theo thứ tự Tên đăng nhập/Họ tên/Mật khẩu/Email. Mỗi dòng1tài khoản, tối đa50; ô không chứa Tab/newline. Mật khẩu8–128ký tự, giữ nguyên khoảng trắng; các tài khoản được lưu LOCAL/ACTIVE, đăng nhập bằng mật khẩu đã nhập. USER cần phòng ban hoạt động. Kết quả riêng từng dòng, tài khoản trùng không bị đổi mật khẩu/role; dòng thành công bỏ khỏi input, dòng lỗi giữ để sửa. Đóng form xóa input; credential không được lưu browser storage, không có export mật khẩu.

Batch không atomic. Nếu mất mạng/hết quyền giữa chừng, kiểm tra danh sách người dùng trước khi gửi lại; unique username/email bảo vệ trùng nhưng không tự rollback phần đã lưu. Mỗi Admin tối đa10batch/15phút. Event bulk_user_audit_failed chỉ có request_id/row là dấu hiệu cần kiểm tra audit sink, không chứa credential.

Profile NKS chỉ ẩn thao tác cập nhật CCCD; dữ liệu căn cước hiện tại vẫn hiển thị read-only, không bị xóa. API CCCD vẫn giữ phân quyền hiện có. Các thay đổi không tự tạo tài khoản thật hoặc sửa hồ sơ doanh nghiệp.

## Chỉ dùng VieNeu cho Audio Version — 2026-12-04

Triển khai API/frontend cùng phiên bản và restart cả hai. Local giữ nguyên VIENEU_* đã cài và VIENEU_TTS_ENABLED=true; các dòng cấu hình ElevenLabs/Piper và key tương ứng đã gỡ khỏi .env local mà không in/backup bí mật. .env.example chỉ còn cấu hình VieNeu cho generation; mặc định tắt để host chưa có runtime vẫn khởi động an toàn. Trên VPS cần cài runtime/model theo scripts/vieneu/README.md, đặt đường dẫn/preset rồi bật VIENEU_TTS_ENABLED=true. Không yêu cầu key ElevenLabs, không tự tải model lúc server start.

Các biến ELEVENLABS_*, PIPER_*, TTS_ENABLED cũ không còn được đọc/validate và không thể bật lại engine đã bỏ. Standalone speech legacy không được mount; generation dùng /documents/{id}/audio. Các bản MP3/WAV cũ giữ nguyên; không migration/reindex/xóa Audio Version. Aggregate model identity có thể khác trước khi bỏ engine, nên yêu cầu tạo mới không tái dùng cache generation thuộc catalogue cũ; không ảnh hưởng phát file đã lưu.

## Nội dung theo trang nguồn và TXT/MD — 2026-12-03

Build contracts trước API/web và khởi động lại cả hai khi cập nhật. ALLOWED_MIME_TYPES mẫu bổ sung text/plain, text/markdown, text/x-markdown; TXT/MD phải lưu UTF-8, giữ giới hạn tệp đang cấu hình. Không sửa .env thật, không migration hoặc reindex tài liệu cũ. DOC/DOCX tiếp tục cần LibreOffice sẵn có; PDF/TXT/MD không cần cài dependency mới.

Nội dung PDF/Word mặc định dùng bản phân trang và hỗ trợ liên kết Admin. Tài liệu scan không có text layer vẫn thấy danh sách liên kết trong tab; vị trí overlay cần có chữ khớp note/mã/tên. Tài liệu sửa canonical thủ công hoặc không dựng được rendition dùng nội dung trích xuất. XLS/XLSX vẫn là sheet. Public original bị tắt ở API, download giữ grant riêng. Cờ allow_original_view cũ được giữ để tương thích nhưng không còn cấp quyền.

## Nhận diện trang chia sẻ ngoài hệ thống — 2026-12-03

Public links `/s/...` và `/public/documents/...` hiển thị logo/names AI Knowledge Hub như trang chủ, theme sáng/tối, header/tabs/footer và thông báo lỗi đồng bộ. Không cần đăng nhập để dùng liên kết hợp lệ; quyền tải/xem bản gốc/audio và trạng thái hết hạn/thu hồi vẫn do backend quyết định như trước. Build/restart frontend để áp dụng; không thêm dependency/env/migration hoặc phát hành link mới. Trang chủ giữ nguyên logo artwork qua shared component, không thay dữ liệu/tệp gốc.

## Giao diện bản gửi, v1 và feedback Admin — 2026-12-03

- Kho → Tài liệu đã gửi → **Gửi tài liệu mới** mở hộp thoại; sửa và duyệt cũng trong hộp thoại. ESC/Đóng quay về nút mở; trong lúc gửi/lưu không đóng. Danh sách có version/phân loại và các nút rõ chức năng, bảng cuộn riêng trên mobile. Từ chối bắt buộc lý do ngay trên form.
- Bản đầu của tài liệu mới tự lưu v1, không cần nhập; initial version truyền từ client cũ được bỏ qua sau validation. Bản cũ chưa nhãn ở revision0 cũng hiện v1, không migration/backfill. Nhãn cũ đã có giữ nguyên. Bản thay thế vẫn nhập nhãn khác, ví dụ v2; không được dùng lại v1.
- Admin mở Hỏi đáp hoặc hỏi trong tài liệu và bấm **Đánh giá câu trả lời** ngay sau câu trả lời mới hoặc chọn lượt trong lịch sử. Hữu ích lưu ngay; Chưa chính xác chọn lý do/ghi chú. Chỉ đánh giá lượt của chính tài khoản đang đăng nhập, không có phản hồi thay User.
- Build contracts trước API/web để workspace dùng đúng export INITIAL_DOCUMENT_VERSION; deploy/restart API/frontend cùng phiên bản. Không dependency, biến môi trường hay migration mới. Không tự đổi tài liệu thật, commit/push hoặc gọi AI khi kiểm thử.

## Gửi tài liệu và duyệt — 2026-12-03

- Deploy contracts/API/frontend cùng phiên bản và restart API. Không thêm dependency; startup ensureIndexes tạo hai index bản gửi, không cần backfill/migration tài liệu cũ. Có thêm `SUBMISSION_RATE_LIMIT_PER_15_MINUTES` (số nguyên dương, mặc định10) trong .env.example; giới hạn theo tài khoản trước nhận tệp. Dung lượng/type vẫn theo MAX_UPLOAD_BYTES và pipeline upload hiện có.
- User: Kho tài liệu → **Tải tài liệu / Tài liệu đã gửi** → chọn file và metadata/phạm vi đề xuất → **Gửi duyệt**. Xem/sửa metadata/hủy khi Chờ duyệt; tải tệp gốc của chính mình. Nếu từ chối, xem lý do. Danh sách có lọc trạng thái và phân trang. Sau Admin duyệt, bản gửi chỉ hiện lại cho owner khi READY và phù hợp ACL; trong lúc xử lý có thể xem trạng thái qua Admin.
- Admin: Kho tài liệu → **Duyệt tài liệu người dùng gửi** → mặc định Chờ duyệt → tải original, sửa metadata nếu cần → **Duyệt / Từ chối**, chọn quyết định/phạm vi và lý do. Restricted trong giao diện cấp cho người gửi; ACL chi tiết vẫn dùng quản lý Admin/API hiện có. Admin upload trực tiếp không phải duyệt lại.
- Duyệt mới bắt đầu OCR/AI/chunk/embedding; không gọi AI cho bản chờ/từ chối/hủy. Chỉ READY mới tra cứu/RAG. Queue outage sau duyệt giữ PENDING cho sweep. Lỗi409 cần tải lại danh sách trước thao tác, không tự gửi lại từ snapshot cũ. Hủy/từ chối giữ file riêng, không hoàn tiền/dọn file tự động; Admin xóa bản không dùng trong kho để giải phóng storage và mã/checksum trước khi muốn gửi lại đúng tệp. Chưa có thao tác resubmit rejected/khôi phục hoặc upload phiên bản cho USER.
- Chưa tự upload/sửa tài liệu doanh nghiệp, không chạy migration trên MongoDB thật. Kiểm thử dùng repository/tệp giả lập. Tệp vẫn chịu parser/type/magic/macros/encryption checks hiện có; không thêm dịch vụ quét virus hoặc quota tổng storage trong feature này.

## Ollama thiếu llama-server.exe sau cập nhật bị hủy — 2026-11-29

- Dấu hiệu: frontend/backend vẫn chạy, POST `/api/chat` của Ollama trả500 `llama-server binary not found`. HTTP200 ở `/rag/query` dùng SSE chỉ xác nhận stream đã mở, vẫn có thể có event failure sau progress; cần xem kết quả hoàn tất và log model. Không kết luận model hoạt động chỉ từ HTTP200 hoặc `/api/version`.
- Lượt sửa này tìm được `upgrade.log` báo không thay được `cuda_v13/cublasLt64_13.dll` đang khóa, cài đặt bị hủy rồi rollback xóa runtime. Cài lại lặp khi DLL còn khóa không giải quyết nguyên nhân. Đã khôi phục từ ZIP Windows AMD64 chính thức v0.40.19, SHA-256 `0114b9f103d783b96f14390cf7f11d0fa360040b3ee9941f370fdee503cca308` khớp metadata phát hành; không dùng binary tải từ nguồn khác.
- Có backup thư mục chương trình tại đường dẫn ghi trong `tmp/ollama-repair-path.txt`/`result.json`. Chỉ dừng process thuộc đúng thư mục Ollama, giữ nguyên frontend/backend; DLL khóa được đổi tên trong cùng thư mục để có thể khôi phục rồi chép DLL đúng phiên bản. Không tắt antivirus, không sửa quyền hệ thống, không tự reboot hoặc xóa kho model. Các model vẫn giữ nguyên qua đối chiếu hash manifest, số lượng và dung lượng blob.
- Sau sửa: kiểm tra bằng model thật qua `createOllamaProviders`: chat trả JSON hợp lệ, embedding768 chiều hữu hạn, bài thử schema RAG có COMPLETED/answer/citation_keys. `/api/ps` xác nhận chat và embedding có sử dụng GPU. Lần đầu nạp model có thể mất thêm thời gian; test mẫu không phải cam kết độ trễ cho mọi tài liệu/câu hỏi. Báo cáo kiểm tra chỉ lưu số đo ở `tmp/ollama-runtime-validation.json`, không lưu nội dung tài liệu hoặc prompt nhạy cảm.
- Ollama đang chạy trước khi sửa được mở lại để khôi phục trạng thái vận hành. Không mở thêm `ollama serve` khi cổng11434 đã có Ollama. Không cần thay model, upload/reindex hoặc cập nhật cấu hình project chỉ để sửa lỗi thiếu runtime.
- Lệnh dọn archive/staging sau sửa đã bị cơ chế phê duyệt tự động chặn theo chính sách thực thi. `tmp/ollama-runtime-v0.40.19.zip`, thư mục `stage` trong đường dẫn repair và program-backup vẫn được giữ; có thể chiếm vài GB. Không nhầm chúng với kho model `.ollama`. DLL cũ `.pre-repair-*` được giữ để khôi phục; không cần chỉnh các tệp này để sử dụng chat sau sửa.

## Nội dung phân trang từ tệp gốc — 2026-11-26

- Build/restart cả API/frontend; local có watcher tải lại trang. Không migration/reindex/upload lại nếu bản gốc còn đọc được. Nội dung PDF/DOC/DOCX chưa sửa tay dùng `/preview?purpose=reading` và trình đọc nhiều trang; XLS/XLSX vẫn dùng sheet. Bản gốc giữ viewer một trang riêng. Search/focus và chỉnh sửa dùng bản trích xuất có ID nguồn.
- Word cần LibreOffice và font phù hợp; dùng cấu hình `LIBREOFFICE_EXECUTABLE`, `PREVIEW_CONVERSION_TIMEOUT_MS`, `MAX_PREVIEW_BYTES` sẵn có. Windows cấu hình `.exe` sẽ dùng sibling `.com` nếu tồn tại để headless chờ output ổn định. Office jobs chạy tuần tự để tránh bùng RAM; cache nhiều nhất một tài liệu theo checksum, không ghi DB. Lần mở đầu có thể cần chờ chuyển đổi; chuyển lại cùng tài liệu dùng cache. Không bảo đảm font/ngắt trang Word trên VPS khác máy phát triển.
- Kiểm tra trang bìa, trang có chữ ký, header/footer; nhập trang3/Trang trước/sau, zoom, cuộn đến cuối và quay đầu. Mở nhiều PDF/DOCX khác nhau phải đổi page count/về trang1, không giữ nội dung trước. Nút xem bản trích xuất/quay lại không được làm mất buffer PDF. Khi mất source, thông báo fallback phải nói rõ bố cục có thể khác bản gốc; không xem một logical page DOCX là một trang vật lý.
- Rà DB chỉ đọc vẫn có10 tài liệu READY,4 original đọc được (2 DOCX/2 PDF),6 original legacy thiếu. Không ghi DB hoặc khôi phục nguồn bằng dữ liệu đoán. Ảnh/rendition QA nằm ở `tmp/paged-reading-audit/`, không đưa dữ liệu người dùng vào test hoặc public source.

## Bản đọc DOC/DOCX từ tệp gốc — 2026-11-26

- Build/restart cả API và frontend để bật `/documents/:id/reading` và reader mới. Local có watcher chỉ cần tải lại trang. Không reprocess/reindex/upload hoặc migration; không env/dependency mới. DOCX đọc trực tiếp không chạy LibreOffice/LLM; DOC cần LibreOffice hiện có, dùng `LIBREOFFICE_EXECUTABLE`, `PREVIEW_CONVERSION_TIMEOUT_MS`, `MAX_PREVIEW_BYTES`.
- Tab Nội dung Admin/User của Word chưa sửa tay giữ đoạn/cỡ chữ/emphasis/bảng nhiều dòng/ảnh/cột chữ ký. Bản đọc liền mạch không giữ ngắt trang Office tuyệt đối. Tìm kiếm/focus, sửa nội dung hoặc revision>0 giữ viewer structured; nút “Xem nội dung trích xuất” chuyển về bản đọc cũ. Hyperlink nguồn không tự hoạt hóa; quan hệ Admin xác nhận vẫn ở giao diện quan hệ hiện có. PDF/XLS/XLSX/public/Bản gốc không đổi trong bước này.
- Thiếu/hỏng original, Office lỗi hoặc vượt giới hạn: tự hiển thị nội dung đã lưu và thông báo. 6 original legacy chưa truy xuất được ở lượt rà trước còn dùng fallback; không thể tái tạo định dạng đã mất chỉ bằng CSS. Không cần tải lại các tài liệu có original hợp lệ.
- HTML do renderer AST allowlist sinh, không chuyển HTML thô từ nguồn vào DOM; không ảnh từ xa/hyperlink/embedded style map, chỉ ảnh raster nhúng kiểm tra magic. Cache API một rendition, kiểm tra lại tài khoản/token/ACL mỗi request và sau render, so sánh revision sau I/O. Không sao chép dữ liệu thực vào test; ảnh QA thực ở tmp gitignored.

## Sửa bản đọc theo nội dung tải lên thực tế — 2026-11-26

- Cập nhật cả API/frontend production; local dùng watcher cần tải lại trang để fetch structured mới. Không cần reprocess/reindex/upload lại. Kiểm tra trang nhận xét/lời cảm ơn trong báo cáo PDF: paragraph căn đều, vùng ngày/ký/name giữ bên phải, số trang ở giữa. Bản Word có leading tab được API bổ sung alignment từ original khi đọc; nội dung sửa tay revision>0 giữ nguyên.
- Kiểm tra Nghị định mẫu: hai cell nhiều dòng của bảng nơi nhận/vùng ký hiển thị hai cột không kẻ bảng; bảng dữ liệu/XLS/XLSX/public giữ cách hiển thị cũ. Source ID/alias vẫn có trong block đọc đã gộp nên search/focus không mất nguồn.
- Audit chỉ đọc đã lấy được10 tài liệu READY qua ACL quản trị và nội dung lưu của cả10; lấy được4 original hiện có (2 PDF,2 DOCX),6 original legacy không truy xuất được từ kho lưu. Dữ liệu gốc/DB không bị sửa, không đưa nội dung thực vào bộ test. Mất original không chặn đọc cached content, nhưng không thể cam kết đối chiếu chính xác định dạng đã không còn trong nguồn/canonical. Tệp audit/ảnh so sánh nằm trong tmp/document-layout-audit, được gitignore, không publish.
- Browser host Chrome người dùng không sẵn sàng; QA dùng đúng component/stylesheet của ứng dụng với snapshot dữ liệu thực, không giả lập nội dung. Đã kiểm tra desktop/mobile cả10, vùng ký PDF/Word, table layout và ID coverage. Browser kiểm thử đóng, server riêng3107 dừng và cổng được giải phóng; không dừng API/frontend người dùng.

## Bản đọc căn lề thống nhất — 2026-11-26

- Build/restart frontend, không cần thay backend/env, tải lại tài liệu, reprocess hoặc reindex. Trong tab Nội dung của PDF/DOC/DOCX, đoạn văn center được đổi về căn đều; heading center vẫn giữa, list trái và đoạn right vẫn phải. Dòng PDF không tự dịch vào giữa hoặc thụt theo bbox. Lề giấy/độ rộng đoạn và dòng cuối được chuẩn hóa cho desktop/mobile. Giữ nguyên nội dung, thứ tự và liên kết/ID nguồn.
- XLS/XLSX vẫn chọn sheet và bảng như trước; Bản gốc và bản xem Office/LibreOffice giữ nguyên. Visual QA bằng SSR fixture tổng hợp dùng đúng StructuredDocumentSheetView, documentReaderBlockStyle, StructuredDocumentTable và stylesheet của ứng dụng (không dữ liệu người dùng): desktop1440/mobile390 không tràn ngang, chữ ký đúng phải, hai dòng PDF cùng lề trái, spreadsheet không có paper wrapper. Browser kiểm thử đóng, fixture3107 đã dừng và cổng giải phóng.

## Câu đếm danh mục/phòng ban “trong đây” — 2026-11-26

- Build/restart API, không đổi env/migration/reindex. Thử “có bao nhiêu phòng ban trong đây”, “Có bao nhiêu danh mục trong đây?”, “Cho tôi xem các phòng ban ở đây”, “Danh mục ở đây gồm những gì?”. Thử cùng session ngay sau “Liệt kê các tài liệu”: kết quả sau phải là số/danh sách phòng ban hoặc danh mục, citations/documents rỗng, không total_documents và không gọi Ollama cho mẫu rõ ràng.
- USER chỉ thấy danh mục/phòng ban ACTIVE như API hiện có; Admin xem toàn bộ hoặc lọc ngừng hoạt động. “Trong tài liệu PUB.01” vẫn chỉ nguồn tài liệu, không bị đổi thành “trong hệ thống”. Planner trả sai đối tượng/thao tác/trạng thái sẽ bị backend yêu cầu làm rõ. Không tự khởi động lại dịch vụ người dùng.

## Danh sách tài khoản trong Hỏi đáp — 2026-11-26

- Build/restart API, không đổi env/reindex/migration. Đăng nhập Admin hỏi “cho tôi xem danh sách các tài khoản”, “Danh sách tài khoản Admin”, “Xem giúp tôi danh sách tài khoản bị khóa”. Trả bảng tài khoản từ users, không phải danh sách tài liệu, không citations và không AI với mẫu rõ ràng. Hỏi sau một lượt liệt kê tài liệu vẫn chuyển đúng đối tượng.
- USER nhận403; thông tin nhạy cảm không xuất hiện, lịch sử không lưu bảng quản trị. Hiển thị tối đa30 hàng, còn lại xem Quản lý tài khoản. Câu đếm tài khoản giữ cách trả số lượng. Không tự restart dịch vụ người dùng hoặc thay đổi tài khoản để thử nghiệm.

## Trả dữ liệu quản lý trực tiếp — 2026-11-26

- Bản mở rộng cách hỏi: sau build/restart API, thử “cho tôi xem các phòng ban”, “Có những phòng ban nào?”, “Phòng ban gồm những gì?”, “Đếm giúp tôi số phòng ban”, “Phòng ban đang hoạt động có bao nhiêu?”, “Cho tôi xem các danh mục”, “Xem giúp tôi danh sách tài liệu PDF”. Câu không dấu và khoảng trắng thừa được hỗ trợ. Không cần bổ sung dataset vào database hoặc đổi env; các cách diễn đạt rõ ràng dùng chung bộ chuẩn hóa khung câu và executor hiện có. Điều kiện chưa hỗ trợ vẫn đi qua planner thay vì bị bỏ qua.

- Build/restart API để nhận đường `database_lookup`; không đổi env, migration hoặc reindex. Thử “Liệt kê các tài liệu”, “Có bao nhiêu tài liệu trong danh mục Quy trình?”, “Liệt kê tài liệu PDF”, “Tài liệu PUB.01 do ai đăng?”, “Có bao nhiêu danh mục?”, “Liệt kê các phòng ban”, “Có bao nhiêu tài liệu được chia sẻ ra bên ngoài?”. Trong tài liệu đang mở có thể hỏi người đăng/phiên bản/danh mục hoặc trạng thái chia sẻ, rồi hỏi tiếp về “tài liệu đó”.
- Những mẫu rõ ràng đọc database và trả cố định dù Ollama không sẵn sàng; `rag_timing` có `interpretation_route=database_lookup`, không có metric inference khi không gọi model. Thống kê tài khoản chỉ Admin, số lượng/danh sách tài liệu giữ READY/ACL; không gắn trích dẫn nội dung không liên quan. Yêu cầu đọc hiểu/tổng hợp và điều kiện chưa hỗ trợ vẫn dùng luồng AI hiện tại, không cam kết mọi cách diễn đạt đều bỏ model.

## Giới hạn hỏi đáp trong tài liệu và bỏ hai nhãn nguồn — 2026-11-26

- Build/restart API và frontend. Không đổi env, dữ liệu, model hoặc reindex. Trong tab tài liệu A, hỏi “Tóm tắt tài liệu B” sẽ nhận nhắc chỉ trả lời trong tài liệu đang mở, gợi ý mở tài liệu khác hoặc Hỏi đáp chung; không trả nội dung tài liệu B. Quay lại “Tóm tắt tài liệu này” tiếp tục hoạt động bình thường. Hỏi đáp chung vẫn chọn tài liệu khác theo quyền.
- Câu trả lời mới và lịch sử không hiển thị badge “Có nguồn”/“Không đủ nguồn”; danh sách Nguồn trích dẫn và liên kết vẫn giữ. Các thông báo thiếu thông tin/phạm vi, lỗi, tiến trình và nút gửi lại vẫn còn. Không sửa dữ liệu câu trả lời đã lưu.
- Browser QA trên production snapshot bằng API mock/synthetic: historical COMPLETED/NO_CONTEXT không badge, live hai trạng thái không badge, source link còn đúng href và mở danh sách được; 1440px/390px không tràn ngang, đã xem ảnh mobile. Browser đóng, frontend tạm trên3107 đã dừng và cổng giải phóng. Không đọc/ghi dữ liệu backend người dùng.

## Bỏ lượt planner cho tóm tắt một tài liệu rõ ràng — 2026-11-26

- Build/restart API, không cần cấu hình mới, migration hoặc reindex. Trong tab tài liệu READY, thử “Tóm tắt tài liệu này” hoặc nút gợi ý “Các điểm chính của tài liệu này là gì?”. Truy xuất/lập ngữ cảnh/sinh/citation vẫn chạy, chỉ bỏ inference diễn giải khi đã có đúng một ID nguồn và yêu cầu tự đủ nghĩa.
- Log rag_timing có `interpretation_route: "selected_document_summary"`; không có các trường planner_ollama_* nếu không gọi planner. interpretation_ms vẫn có thể khác 0 do đọc lịch sử/metadata/quyền. Các câu có nguồn khác, nhiều nguồn hoặc yêu cầu phức tạp giữ cách xử lý cũ. “Tóm tắt lại” cho sinh lại, câu lặp giữ thông báo trùng hiện có.
- Chưa thay model/context/token cap hoặc tự triển khai lên VPS. Chạy lại cùng câu hỏi/nguồn trên môi trường thực tế để so thời gian; không suy ra tổng latency dưới40s chỉ từ việc giảm một lượt model.
- Nếu model đang cold, chi phí nạp có thể chuyển từ lượt diễn giải sang lượt sinh câu trả lời; không lấy toàn bộ interpretation_ms cũ trừ khỏi tổng để cam kết mức tiết kiệm thực tế.

## Câu hỏi đầu trong tài liệu đang mở — 2026-11-26

- Build/restart cả API và frontend để nhận thay đổi. Không đổi cấu hình/provider hoặc migration/reindex. Trong tab Hỏi đáp của tài liệu READY, thử “Nội dung chính là gì?” hoặc “Tóm tắt tài liệu này” trước khi có lịch sử. Backend dùng tên/mã đã kiểm tra quyền từ filters.document_ids, không chỉ cờ scoped. Không cần chờ tóm tắt nền hoàn tất.
- Đổi sang tài liệu khác sẽ đặt lại instance hội thoại trong tab tài liệu; hội thoại cũ vẫn giữ trong lịch sử hệ thống, không xóa dữ liệu. Không tự chuyển nguồn ra ngoài scope nếu yêu cầu chỉ định nguồn khác; dùng trang Hỏi đáp chung để hỏi nhiều tài liệu. Tài liệu chưa READY hoặc mất quyền được chặn trước khi gửi metadata vào planner.

## Giới hạn token hỏi đáp và đo throughput — 2026-11-26

- Khởi động lại API sau build để áp dụng `RAG_PLANNER_MAX_OUTPUT_TOKENS=384` và `RAG_MAX_OUTPUT_TOKENS=768` theo mẫu. `.env` local đặt answer 512 cho GTX1650 4GB; giữ model/context/CPU/GPU đã cấu hình. Không tự triển khai VPS hoặc restart dịch vụ người dùng ở lượt này. Không migration/reindex, không thêm dependency.
- Caps áp dụng mỗi lần gọi Ollama (gồm JSON/citation). Nếu tóm tắt nhiều nguồn cần dài hơn, tăng answer budget rồi restart API; không đổi chỉ `RAG_MAX_ANSWER_CHARS` vì đó là kiểm tra ký tự. Khi quá token, phản hồi chưa hoàn tất bị từ chối an toàn; yêu cầu ngắn hơn/chia nhỏ hoặc tăng budget. Không tự gọi lại cùng cap sau `done_reason=length`.
- Đọc log mới: `planner_ollama_generated_tokens`/`planner_ollama_tokens_per_second` cho diễn giải; `ollama_generated_tokens`/`ollama_tokens_per_second` cho sinh phản hồi; `ollama_output_limit_hits` xác định đã chạm cap. `interpretation_ms`/`model_ms` vẫn gồm chi phí wrapper/chờ, không cộng chồng với duration Ollama. So sánh cùng câu hỏi/nguồn, phân biệt model cold/warm; không đo tốc độ khi test/build đang tranh CPU.
- Smoke trên Ollama thật bằng nội dung synthetic: cap16 bị reject đúng kiểu và có counter16/hit1; JSON hoàn chỉnh 6 output tokens được chấp nhận với cap128. Chỉ xác minh cơ chế, không phải benchmark RAG hoặc bằng chứng đạt40s. Model do smoke nạp riêng đã unload; không dừng Ollama của người dùng.

## Xử lý file và Ollama CPU/GPU — 2026-11-26

- Build/restart API để bật worker tóm tắt riêng. Không cần sửa frontend hoặc đổi enum/API. Sau embedding, tài liệu READY ngay; tóm tắt có thể PENDING và tab hiện có sẽ poll tiếp. Khởi động tạo index `documents_summary_backlog` và chỉ queue summary cho tài liệu READY thiếu summary/DISABLED, không reindex vector. Summary FAILED không tự retry; reindex theo thao tác Admin hiện có sẽ tạo lượt summary mới. Giữ backup trước triển khai như thông thường.
- Summary có lease riêng trong Mongo, cùng `PROCESSING_STALE_MINUTES`, `PROCESSING_SWEEP_INTERVAL_MS` và giới hạn `PROCESSING_MAX_RECOVERIES + 1` lượt; queue summary riêng một job/process. Crash phục hồi sau lease, không cần giữ trình duyệt. Summary không còn chặn hàng đợi lập chỉ mục, nhưng vẫn tranh tài nguyên Ollama nếu có nhiều tác vụ.
- Log `document_processing_timing.stages_ms`, `document_pdf_tables_timing.duration_ms` và `document_summary_completed.duration_ms` để so sánh file cùng loại/kích thước. Phần trăm công đoạn không phải tỷ lệ thời gian. Không dùng `inspect:pipeline` thay benchmark toàn pipeline vì lệnh đó không chạy embedding/summary.
- Cấu hình hỏi đáp/tóm tắt: `OLLAMA_CHAT_NUM_THREADS=0` tự chọn; `OLLAMA_CHAT_GPU_LAYERS=-1` auto offload, `0` CPU only, số dương giới hạn layer lên GPU; `OLLAMA_CHAT_KEEP_ALIVE_SECONDS=900` giữ model 15 phút. Truyền cho cả complete và native tool calls. Không cần ép CPU+GPU nếu model vừa VRAM; VPS không có GPU vẫn CPU. Không tăng context tùy tiện khi VRAM thấp.
- Local 6 physical cores/GTX 1650 Max-Q 4GB: `.env` đặt threads 6, GPU layers -1, keepalive 900. Auto đã offload một phần model lên GPU trong benchmark synthetic; giữ auto vì một lần thử manual 16 layers không đủ xác nhận nhanh hơn. Không đổi model/context, không download model, không restart dịch vụ người dùng. Cần restart API để nhận cấu hình mới nếu không dùng dev watcher. VPS có số core khác nên giữ threads 0 hoặc đo lại.
- Benchmark synthetic 41 token đầu ra, qwen3.5:4b Q4_K_M/context 8192: auto tổng 11.403s, load 6.255s, prompt 1.065s, generation 4.073s; manual16 tổng 9.434s, load 4.463s, prompt 1.042s, generation 3.922s. Không phải benchmark RAG/tài liệu thật, không hứa mọi câu dưới 40s. Các model nạp riêng cho kiểm thử đã được unload; dịch vụ Ollama của người dùng vẫn chạy.

Tóm tắt theo số nguồn thật dùng đoạn văn cho một nguồn và bảng cho từ hai nguồn. C1/C2 là khóa nội bộ. Nguồn hiển thị liên kết đến tài liệu. Có thể gửi lại cùng yêu cầu để nhận bản tóm tắt mới. Dataset `summary-06` và `summary-10` dùng đoạn văn vì chỉ có một nguồn.

Nếu local không hỏi được dù API health trả OK, kiểm tra `http://127.0.0.1:11434/api/version` và model bằng `ollama ps`. Health API hiện chỉ xác nhận HTTP app, không xác nhận Ollama suy luận được. Ngày 2026-11-25 đã khôi phục runtime 0.40.18 vì engine `llama-server.exe`/DLL bị thiếu sau lượt gỡ trong upgrade.log. Không xóa thư mục model để sửa lỗi này. Ollama cần chạy cùng ứng dụng; sau khởi động lạnh, model có thể cần nạp trước khi trả lời. Mở web/API bằng `npm run dev` tại gốc dự án, URL local theo WEB_PORT (hiện 3001).

## Thử Tesseract OCR local (2026-11-25)

- Local `.env` đã chọn `OCR_PROVIDER=tesseract`, giữ các cấu hình/key Gemini để quay lại bằng `OCR_PROVIDER=gemini`. `OCR_ENABLED` giữ bật. Windows dùng `%LOCALAPPDATA%/Programs/AIHubTesseract/tesseract.exe`, data `%LOCALAPPDATA%/Programs/AIHubTesseract/tessdata-fast`; các đường dẫn đầy đủ chỉ nằm trong `.env` gitignored.
- Trên Ubuntu VPS cài `sudo apt install tesseract-ocr tesseract-ocr-vie tesseract-ocr-eng`, đặt `TESSERACT_EXECUTABLE=tesseract`, `TESSERACT_DATA_PATH=` để dùng thư mục mặc định của hệ điều hành. Kiểm tra `tesseract --list-langs` có vie/eng. Không chép đường dẫn Windows lên VPS.
- Điểm thử ban đầu: `TESSERACT_LANGUAGES=vie+eng`, `TESSERACT_PSM=3`, `TESSERACT_THREADS=2`, `OCR_MAX_CONCURRENT_REQUESTS=1`, `TESSERACT_MAX_OUTPUT_BYTES=1048576`; vẫn dùng `OCR_TIMEOUT_MS` và `OCR_MAX_IMAGE_BYTES`. Không cần GPU, API key cloud hoặc npm package mới. Tăng thread/concurrency có thể tranh CPU với Ollama; đo trước khi đổi.
- Khởi động lại backend sau đổi cấu hình. Thử một bản upload mới hoặc Admin re-extract riêng một tài liệu mẫu đã được phép; reindex giữ canonical cũ nên không chạy lại OCR. Không tự xử lý lại kho. API/quyền/READY và state machine không đổi.
- Runtime thiếu hoặc ngôn ngữ không có báo `OCR_CONFIGURATION`, timeout báo `OCR_TIMEOUT`; không gửi sang cloud. Ảnh hỏng/output vượt budget báo `OCR_IMAGE_FAILED` theo luồng xử lý ảnh hiện có. Tesseract chỉ trả text cơ bản, không dựng lại bảng hoặc bố cục gốc và vẫn có thể sai dấu. Kết quả thử synthetic nằm ở `tmp/tesseract-trial/`, không phải bộ nghiệm thu trên dữ liệu thật hoặc so sánh trực tiếp Gemini.

Tab Bản gốc Office (2026-11-24): cập nhật frontend để mở DOC/DOCX/XLS/XLSX cho cả Admin/User. Backend đã có `/documents/{id}/preview`; không migration/reindex. Host API cần LibreOffice và font tương ứng, với `LIBREOFFICE_EXECUTABLE` trỏ tới `soffice` hoặc executable thực tế. Máy Windows hiện tại đã có runtime LibreOffice 26.8.3.1 riêng trong `%LOCALAPPDATA%/Programs/AIHubLibreOffice`, `.env` local (gitignored) đã trỏ tới `program/soffice.exe`. Bản riêng được giải nén từ MSI chính thức đã kiểm tra SHA-256/chữ ký, không đổi Office mặc định hoặc PATH toàn máy. Đã chuyển thật và đọc được PDF từ cả DOC/DOCX/XLS/XLSX mẫu; kiểm thử API tự động vẫn dùng converter giả lập. Khởi động lại backend đang chạy để nhận `.env`; phiên cài đặt không mở server mới. Trên Ubuntu VPS vẫn cần cài LibreOffice riêng và cấu hình executable Linux, không chép đường dẫn Windows lên VPS. Giữ `PREVIEW_CONVERSION_TIMEOUT_MS`/`MAX_PREVIEW_BYTES` phù hợp; thiếu runtime hoặc conversion lỗi sẽ trả 503, UI vẫn cho tải bản gốc/xem Nội dung. Bản xem giữ bố cục qua PDF rendition, có thể khác font/ngắt trang/print area so với Microsoft Office.

F07 chọn vùng danh sách: sau khi build/restart API, kiểm tra trong cùng phiên: `liệt kê các tài liệu` → `tạo bảng tóm tắt tài liệu từ số 1 đến số 4` → trả lại bốn tên/mã. Danh sách và vùng chọn rõ xử lý trực tiếp bằng backend; câu mở vẫn dùng planner. Nếu lần sinh lỗi, gửi lại tên/mã sẽ giữ thao tác/định dạng. Sau khi thành công, cùng nhóm/định dạng trả cảnh báo trùng; dùng `tóm tắt lại` kèm tên/mã để sinh lại. Hai lần generation sửa JSON dùng chung ngân sách timeout hiện có; không thêm cấu hình, dependency hoặc migration. Không bật lại hook review Gemini/Antigravity.

## Diễn giải hội thoại bằng model

- Bản mới mặc định bật `RAG_SEMANTIC_PLANNER_ENABLED=true`; đặt `RAG_PLANNER_TIMEOUT_MS=30000` để giới hạn một lượt diễn giải. Dùng `OLLAMA_CHAT_MODEL`/context/provider hiện có, không đổi model hoặc thêm dịch vụ cloud. Sau cập nhật cần build và khởi động lại backend. Có thể đặt flag false và khởi động lại để quay về luồng cũ; không migration/reindex.
- Một câu hỏi không phải xã giao có thêm một lượt suy luận. Model chọn ý định/tham số; backend vẫn tự thực hiện kiểm tra quyền, đếm, metadata, đọc nguồn và xác thực trích dẫn. Sai/mơ hồ hỏi lại; model/network hết hạn trả 503 để thử lại, không bịa câu trả lời.
- `npm run test:rag-eval` tiếp tục là bộ hồi quy 150 ca của luồng cũ với model giả. `semanticConversation.test.ts` kiểm tra luồng mới bật qua API với kế hoạch giả lập. Hai loại kiểm thử này không thay đánh giá model thật.
- Để đo diễn giải thật trên dữ liệu giả: `npm run build --workspace @document-rag/api`, sau đó `node --env-file=.env scripts/evaluate-semantic-planner.mjs`. Cần Ollama đang chạy và model cấu hình có sẵn; lệnh gọi model, không đọc Atlas. Có thể thêm `--only answer-point,metadata` để chọn ca. Kết quả ở `tmp/rag-evaluation/semantic-live*.json`. Chỉ đo diễn giải/compile plan, chưa đo toàn bộ câu trả lời; không dùng báo cáo nhỏ để cam kết chất lượng như ChatGPT/Gemini.

## Đánh giá ngữ cảnh Hỏi đáp

Sau triển khai backend, thử trong cùng phiên: yêu cầu tóm tắt nhiều tài liệu → nếu cần làm rõ, trả danh sách mã như `NLDSD, ND367, TCTTB`. Backend đối chiếu mã thật và tiếp tục tác vụ; sai/thiếu mã hỏi lại, không tự giải nghĩa mã bằng kiến thức chung. State chờ lưu trong chat, không cần migration/reindex. Chủ đề mới kết thúc state chờ; không gửi conversation_context/pending_action từ client.

Chạy `npm run test:rag-eval` tại gốc repo để kiểm tra 150 tình huống giả; có thể thêm `-- --split development` hoặc `-- --split holdout`. Báo cáo theo nhóm ở `tmp/rag-evaluation/summary-<split>.json`. Hướng dẫn nhãn, dữ liệu mẫu và giới hạn đo tại `docs/RAG_CONTEXT_EVALUATION.md`. Không cần secret, Atlas hoặc Ollama thật cho bộ đánh giá này; suite cũng nằm trong `test:integration`. Thay đổi phân luồng triển khai cùng backend, không cần migration/reindex.

## Chọn Gemini cho OCR cơ bản

- Có thể chọn `OCR_ENABLED=true`, `OCR_PROVIDER=gemini` và `GEMINI_OCR_MODEL=gemini-3.5-flash-lite`. Local hiện thử Tesseract theo mục trên. Key Gemini lấy từ secret `GEMINI_API_KEY` đã cấu hình ở backend. Áp dụng quy định xử lý dữ liệu của chủ tài liệu khi bật Gemini ở môi trường khác. Ảnh trang PDF cần OCR và ảnh nhúng DOCX thuộc phạm vi gửi tới provider.
- Khởi động lại API sau khi đổi cấu hình. Đặt `OCR_PROVIDER=ollama` để quay lại Ollama vision. Embedding, tóm tắt và RAG duy trì Ollama. `OCR_MAX_CONCURRENT_REQUESTS` áp dụng cho cả ba provider, điều chỉnh theo quota cloud hoặc tài nguyên CPU/GPU local.
- Đổi provider áp dụng với tác vụ OCR chạy sau khi nạp cấu hình. Tài liệu đã xử lý chỉ cần re-extract riêng khi muốn tạo lại nội dung OCR. Reindex dùng canonical content sẵn có.

## Lịch sử Hỏi đáp và trạng thái hook review

Lịch sử Hỏi đáp gom theo phiên qua GET `/chat-sessions`. Cần triển khai backend và frontend cùng phiên bản. Lịch sử cũ tự gom theo session ID hiện có. Transcript mở tối đa 100 lượt gần nhất mỗi trang, có nút tải lượt cũ. Hỏi mới bắt đầu phiên khác khi gửi câu đầu.

Hỏi đáp tiếp nối dùng context lưu trong chat, không cần migration hay reindex. `RAG_HISTORY_MAX_TURNS=6` và `RAG_HISTORY_MAX_CHARS=6000` giới hạn lịch sử dùng để diễn giải. Sau cập nhật backend, thử đếm một danh mục → “liệt kê chúng ra” → “cái thứ hai nói về gì?” → “tài liệu đó đã chia sẻ ra ngoài chưa?”. Cuộc trò chuyện mới có session mới. Thiếu nguồn, nguồn bị thu hồi hoặc tham chiếu không rõ sẽ hỏi lại.

Hook review Gemini/Antigravity đã tắt theo yêu cầu người dùng ngày 2026-11-24. `.codex/hooks.json` không đăng ký UserPromptSubmit/Stop; script cũng bỏ qua mọi lời gọi cũ khi cấu hình hooks rỗng. Không cần thêm [skip-antigravity] cho từng lệnh. Gemini OCR không thay đổi. Kiểm tra hook bằng `node --test .codex/hooks/antigravity-review.test.mjs` (review giả lập, không gọi Antigravity thật).

## Antigravity đã review — F05 popup thêm liên kết (2026-11-18)

Đã tìm được `agy.exe` và gửi yêu cầu vào đúng hội thoại CLI hiện có của workspace này. Lượt headless đầu bị từ chối quyền command; lượt tương tác sau chỉ cấp quyền từng lệnh đọc, không bật tự động cho phép toàn bộ hoặc sửa settings. Agent đã đọc mã/tài liệu và ảnh fixture, trả báo cáo trong chính hội thoại; bản tóm lược ở `tmp/relation-popup/antigravity-review.md`. Đây là review tĩnh và bằng chứng browser của Codex, không phải lượt browser độc lập mới của Antigravity.

- Hai vấn đề mã nguồn đã được xác thực bằng browser fixture và sửa ở lượt tiếp theo theo yêu cầu người dùng: nhãn không mã không còn khoảng trắng cuối, trim giá trị nhập; tập đích READY/khác nguồn dùng chung cho gợi ý và lookup khi submit. Có thêm ba integration cases từ chối target chưa READY; bằng chứng trước/sau ở `tmp/relation-targets/`. Antigravity đã re-review mã độc lập trong cùng hội thoại, xác nhận cả hai sửa đúng, không thấy lỗi mới trực tiếp từ hai thay đổi. Báo cáo `tmp/relation-targets/antigravity-review.md`; không có lượt browser mới của Antigravity.
- Validation sau hai bản sửa: 15 kiểm tra browser fixture, lint/typecheck, 697 unit, 251 integration và build đều PASS. Giữ các đề xuất UX khác ngoài phạm vi. Đã dọn browser/MCP của Codex, các phiên CLI review đã kết thúc; không dừng server người dùng hoặc phiên CLI gốc.
- Các đề xuất cần cân nhắc riêng: dùng select cho enum loại liên kết; thống nhất URL bắt buộc scheme với logic thêm https; việc giữ hoặc reset lựa chọn nội bộ/URL khi mở lại là lựa chọn UX, chưa có yêu cầu bắt buộc reset.
- Chưa nghiệm thu với database thật hoặc bàn phím ảo trên thiết bị mobile thật. Giữ phiên CLI gốc của người dùng; đã đóng phiên tương tác phụ của Codex sau khi nhận báo cáo, không dừng/restart server người dùng.

- Mở chi tiết một tài liệu READY bằng Admin, chế độ Văn bản, bấm “Thêm liên kết”: form phải ở popup, không đẩy nội dung trang.
- Kiểm tra tài liệu nội bộ/URL Internet, bốn loại liên kết, ghi chú; required và URL sai; giữ giá trị khi lỗi/quyền thiếu/không tìm thấy/trùng; lưu thành công tải lại danh sách. Dùng dữ liệu thử được phép khi review backend thật.
- Kiểm tra sáng/tối, màn hình 375px và desktop, Tab/Shift+Tab, Escape/X/Hủy/nền ngoài, trả focus và khóa cuộn; khi đang gửi phải chặn gửi lặp và đóng.
- Mã: `apps/web/src/app/admin/documents/[documentId]/page.tsx`, phần `.document-relation-*` cuối `apps/web/src/app/styles.css`. API/schema/dependency giữ nguyên. Bằng chứng local fixture: `tmp/relation-popup/` (script, ảnh, log). Không thay thế nghiệm thu database/phiên Admin thật.
- Lint/typecheck/build PASS; unit 697/697, integration 248/248. Build dùng bản sao nguồn, tránh đụng dev `.next`. Khi kiểm thử xong, dừng tiến trình do reviewer tự mở; không dừng server người dùng có sẵn.

## Cổng bị chiếm và dừng launcher Windows — 2026-11-18

- `EADDRINUSE :::4000` là lỗi bind HTTP port của một API mới, không phải thông báo MongoDB. Đợt chẩn đoán xác nhận API cũ do agent mở vẫn giữ 4000, Web 3001 còn chạy và có thêm Web 3000/API watcher được mở riêng; ping MongoDB bằng cấu hình local hiện tại thành công. Không đổi URI, mật khẩu, DNS, database hoặc Atlas network policy.
- `scripts/dev.mjs` kiểm tra API_PORT/WEB_PORT trước khi spawn: phải là 1–65535, khác nhau và chưa bị chiếm. Nếu bận thì báo tên/cổng và thoát, không mở thêm dịch vụ hoặc tự đổi cổng. Kiểm tra này phát hiện listener có sẵn; không phải distributed lock cho hai lệnh được chạy đúng cùng thời điểm.
- Khi dừng launcher trên Windows, dùng taskkill theo PID cây npm con do chính launcher tạo, để watcher và server không tiếp tục chiếm cổng. Không quét/dừng tất cả node.exe. Sau đóng terminal cưỡng bức hoặc máy crash vẫn cần kiểm tra listener thực tế trước khi mở lại; không cam kết xử lý được mọi trường hợp OS giết launcher trước khi chạy cleanup.
- Các phiên chạy trùng đã được đối chiếu command line của đúng dự án trước khi dừng. Sau smoke kiểm tra, dừng phiên do agent tạo; người dùng chạy đúng **một** `npm run dev` từ `D:\hoctap\NKS\demo`, truy cập `http://localhost:3001`, giữ terminal đó mở. Không đồng thời chạy thêm `npm run dev --workspace @document-rag/api` hoặc Next riêng.
- Nếu còn báo cổng bận, kiểm tra `Get-NetTCPConnection -State Listen -LocalPort 3001,4000` rồi đối chiếu PID với tiến trình dự án trước khi dừng. Không kill mù mọi Node hoặc thay database chỉ vì lỗi port.

## Đổi cổng web local sang 3001 — 2026-11-18

- Cấu hình local `.env` hiện dùng `WEB_PORT=3001`, `WEB_ORIGIN=http://localhost:3001`; `API_PORT=4000`, `API_BASE_URL`/`NEXT_PUBLIC_API_BASE_URL` vẫn `http://localhost:4000/api/v1`. `.env` chứa bí mật nên không đưa vào repository. `.env.example` giữ giá trị mẫu 3000 và bổ sung ghi chú đồng bộ origin/port.
- Chạy `npm run dev` từ root để nạp `.env` và mở cả Web/API. Chỉ mở Next hoặc chỉ sửa cổng trên thanh địa chỉ không khởi động API và không cập nhật CORS. Sau đổi WEB_ORIGIN phải restart API; thay NEXT_PUBLIC_API_BASE_URL cần restart/rebuild frontend.
- Không chạy `next start`, `next dev` hoặc `next build` đồng thời cho cùng `apps/web/.next`. Dừng frontend cũ trước khi đổi chế độ hoặc build. Phiên `next start` cũ ở 3000 đã được dừng; web/API được khởi động lại bằng launcher root tại 3001/4000.
- SessionStorage gắn với origin, bao gồm cổng; cần đăng nhập lại tại `http://localhost:3001/login` sau khi chuyển từ 3000. Không copy JWT giữa các origin hoặc nới backend ACL để né đăng nhập.
- Xác minh runtime: health 200; OPTIONS `/api/v1/users` từ Origin 3001 trả 204 và `Access-Control-Allow-Origin: http://localhost:3001`. Playwright Chrome thật ở 3001 fetch `/users` với token thử không hợp lệ đọc được HTTP 401 (CORS thành công), route `/admin/users` chưa xác thực chuyển `/login?returnTo=%2Fadmin%2Fusers`. Chưa xác minh dữ liệu danh sách bằng tài khoản Admin thật.

## Playwright MCP cho Codex CLI — 2026-11-18

- Theo yêu cầu, đã đăng ký MCP tên `playwright` vào cấu hình Codex người dùng bằng `codex mcp add playwright -- cmd.exe /d /c npx -y @playwright/mcp@latest --browser chrome --isolated --output-dir D:/hoctap/NKS/demo/tmp/playwright-mcp`. Không thêm package vào workspace hoặc sửa lockfile. Node >= 20 và Chrome đã có trên máy.
- `codex mcp get playwright` xác nhận enabled/stdio. `npx -y @playwright/mcp@latest --version` trả 0.0.85 tại thời điểm kiểm tra. Khi mở phiên Codex CLI mới, dùng `/mcp` để kiểm tra kết nối và yêu cầu thao tác qua các tool Playwright. Gỡ bằng `codex mcp remove playwright` nếu không dùng nữa.
- Phiên hiện tại chưa tự nạp tool MCP vừa thêm; đã kiểm tra server thật qua stdio client tạm ở `tmp/playwright-mcp-client.cjs` (ignored), nhận initialize/tools-list và thực thi browser_navigate/click/resize/evaluate/screenshot. Đây là Playwright MCP thực tế, không phải công cụ Browser Use cũ đang lỗi kernel assets. Client tạm pin gói 0.0.85; cấu hình đã đăng ký theo latest của hướng dẫn upstream.
- Chrome dùng context isolated, không kế thừa tài khoản Chrome cá nhân. Ảnh/snapshot và log kiểm tra nằm dưới `tmp/playwright-mcp/`. Chỉ frontend local được khởi động; chưa chạy API/worker hoặc đăng nhập tài khoản thật. Chi tiết kết quả UI ở `docs/UI_AUDIT_2026-11-18.md`.

## Rà soát UI sáng/tối — 2026-11-18

- Chỉ cập nhật frontend/CSS; không thêm dependency, cấu hình, migration hoặc thao tác dữ liệu. Cập nhật bản build web để nhận thay đổi popup portal/audio/profile/dashboard và responsive.
- Bố cục chi tiết Admin chuyển từ inline cột phụ 400px sang `admin-document-layout`; tab Bản gốc có modifier `--split`, về một cột ở <= 1200px. CSS shell/menu được giới hạn để không ảnh hưởng phân trang và nội dung lồng nhau.
- Chi tiết bằng chứng, file sửa và ma trận 22 route: `docs/UI_AUDIT_2026-11-18.md`. Các lệnh bắt buộc đều PASS nhưng browser vẫn lỗi host/kernel assets; **nghiệm thu UI thực tế còn chờ**, không coi test backend/build và phép tính màu tĩnh là E2E. Checklist thực tế ở cuối báo cáo.

## Trạng thái chờ RAG, timing và nháp khi hết phiên — 2026-11-11

- Deploy web/API/contracts cùng phiên bản; không thêm env/dependency, migration hoặc reindex. POST /rag/query JSON cũ vẫn dùng được; UI mới gửi Accept:text/event-stream. Reverse proxy cần cho kết nối dài theo timeout RAG/Agent, tắt response buffering/cache cho endpoint; giữ TLS/Bearer auth. Heartbeat 15s không thay deadline model. Cần thử qua đường dẫn production thật để xác nhận proxy không buffer.
- Tìm event rag_timing theo request_id: access/keyword/embedding/vector/context/model_ms; Agent thêm planner/tools và agent_ms bao trùm. `route: "conversation"` đánh dấu câu trả lời thông thường, `general_model_ms` đo lượt thử trả lời phổ thông, kể cả khi chuyển sang RAG. Native Ollama load/prompt/generate đổi ns→ms theo https://docs.ollama.com/api/chat . Đo cold/warm cùng câu hỏi/nguồn; không cộng agent_ms với phần con hoặc Ollama durations với model_ms. Không bật logging prompt/text để đo. Tổng 84–107s cũ chưa đủ kết luận nguyên nhân.
- Lượt thử câu phổ thông tôn trọng `RAG_LLM_TIMEOUT_MS` với trần 30 giây trước khi tra cứu. Câu nghiệp vụ được nhận diện đi trực tiếp vào luồng tài liệu. SSE thêm tiến độ `understanding` trước `finding`.
- UI hiện tìm tài liệu/chuẩn bị ngữ cảnh/tổng hợp/kiểm tra nguồn. Chỉ phát result cuối; token streaming chưa bật vì giữ kiểm tra quyền sau inference. Retry-After là chờ tối thiểu khi 429; sau countdown chỉ mở nút, không tự gửi. Mạng đứt có thể server vẫn xong: kiểm tra lịch sử trước retry.
- Không còn browser alert kép khi hết phiên; notice một lần ở login. Nháp question giữ 15 phút/cùng tab/account/path; không toàn hội thoại. Gửi thành công/Hỏi mới/logout xóa nháp; đổi account loại nháp cũ. Nháp ẩn khi chưa đăng nhập. Helper nháp xử lý lỗi storage theo best effort; không đảm bảo giữ nháp qua navigation khi storage bị chặn hoặc đầy.
- Chưa deploy/restart vận hành hoặc đo lại hai lượt thật. Công cụ browser lỗi khởi tạo trong phiên này nên chưa xác nhận giao diện bằng browser thật; automated tests kiểm tra transport/state/helper.

## Phân luồng RAG đơn giản/Agent — 2026-11-11

- Build và restart backend để nhận phân luồng mới; không cần chỉnh env, deploy frontend, reindex hoặc migration. Giữ RAG_AGENT_ENABLED=true nếu cần so sánh/quan hệ nhiều bước; false tiếp tục dùng fixed RAG.
- Thử “Thời hạn nghỉ phép?” → hybrid retrieval + generation trực tiếp; “So sánh nội dung”/“Tổng hợp các tài liệu” → Agent; metadata/xã giao không gọi model như cũ. Nhận diện bằng mẫu, không phải phân loại ngôn ngữ tổng quát. Thiếu nguồn không tự chuyển luồng; không gửi dữ liệu ra provider mới.
- Nhánh nhanh vẫn giữ ACL/READY/scope/citation và kiểm tra tài khoản/token version trước/sau model. Khi quyền đổi, không trả câu trả lời dở. Retry JSON chỉ gửi lại khi nguồn còn quyền. Không dùng benchmark mock để cam kết thời gian; cần đo Ollama trên bộ câu hỏi VERIFIED riêng.
- Không thay các phần OCR/Audio/UI đang có; chưa restart môi trường vận hành, deploy, commit hoặc push trong lượt này.

## Chào hỏi và phản hồi xã giao trong Hỏi đáp — 2026-11-08

- Sau cập nhật web/backend, thử “Xin chào”, “hello”, “Cảm ơn bạn”, “Tạm biệt”, “Bạn có thể làm gì?”. Lời chào trả “Xin chào! Tôi là trợ lý tra cứu tài liệu nội bộ. Tôi có thể giúp gì cho bạn?”. Dùng mẫu tĩnh, không tìm nguồn hoặc gọi Ollama; vẫn lưu phiên/lịch sử và áp JWT/schema/owner-session/rate/concurrency limit.
- Nhãn trạng thái mới là `Trò chuyện` (`CONVERSATION`), không phải Không đủ nguồn/Có nguồn. Cập nhật contracts/web/backend cùng phiên bản vì bổ sung enum; không cần reindex, migration database, dependency hoặc biến môi trường mới. Ghi chú từ lần Agent trước về các enum cũ được mục này cập nhật.
- Muốn sửa câu chữ, chỉnh bảng `replies` tại `apps/api/src/domain/rag/socialReplies.ts`; muốn thêm kiểu câu xã giao, bổ sung pattern full-match và test chống nhận nhầm câu hỏi tài liệu. Không có trang cấu hình Admin mới. Câu “Xin chào, tóm tắt tài liệu này” vẫn chạy RAG/Agent có ACL/citation; không tự trả kiến thức chung.
- Mongo tìm anchor tài liệu gần nhất bỏ qua CONVERSATION trong cùng owner/session, để lời cảm ơn không làm mất tham chiếu tự động. Explicit context_chat_id vẫn kiểm tra như cũ; không dùng greeting để vượt owner/session/expiry. Lịch sử xã giao không phụ thuộc quyền tài liệu vì chỉ chứa phản hồi tĩnh, citations rỗng.
- Chưa deploy/commit/push, không gọi model hoặc sửa tài liệu thật để thử nhánh này. Nội dung mới áp dụng cả User/Admin và tab Hỏi đáp trong tài liệu.

## Agent tài liệu chỉ đọc trong Hỏi đáp — 2026-11-08

- Bản code mới bật `RAG_AGENT_ENABLED=true` mặc định và trong `.env` local. Sau khi cập nhật/restart backend và web, dùng Hỏi đáp `/ask`, `/admin/ask` hoặc tab Hỏi đáp trong tài liệu như cũ; không có nút hoặc endpoint Agent riêng. Ví dụ: “Tìm tài liệu về nghỉ phép, đọc và so sánh các quy định, rồi cho biết quan hệ thay thế đã xác nhận”. Tab trong một tài liệu giữ nguyên scope một tài liệu.
- Model `OLLAMA_CHAT_MODEL` cần hỗ trợ native tools (đã kiểm tra qwen3.5:4b đã cài có capabilities tools). Giữ embedding/prefix/index Ollama hiện có. Không cần dependency hoặc reindex/migration tài liệu để thêm Agent. Chưa tự thay deployment production hoặc commit/push.
- Cấu hình mới: `RAG_AGENT_MAX_STEPS=6`, `RAG_AGENT_MAX_TOOL_CALLS=8`, `RAG_AGENT_TIMEOUT_MS=300000`, `RAG_AGENT_MAX_TOOL_RESULT_CHARS=6000`, `RAG_AGENT_MAX_EVIDENCE=12`. Context/output/model timeout/concurrency/rate dùng các RAG_* hiện có. Khi bật, bước tối đa 20, calls tối đa 50, evidence tối đa 100, tổng timeout tối đa 900000 ms, tool result từ 512 đến RAG_MAX_CONTEXT_TOKENS*4 ký tự. Giữ các giới hạn phù hợp máy; không tăng vô hạn để che lỗi model.
- `RAG_AGENT_ENABLED=false` quay lại fixed RAG, vẫn dùng Ollama. Agent lỗi hoặc hết budget trả 503 an toàn và lưu FAILED; không tự chuyển Gemini. Thiếu nguồn/nguồn bị thu hồi trả NO_CONTEXT; nhu cầu chưa rõ dùng câu hỏi làm rõ cố định. Simple metadata/catalog vẫn đi nhánh xác định cũ.
- Deploy web/backend cùng phiên bản vì Citation có `chunk_id: string|null`, source_kind CHUNK/METADATA/RELATION và relation_id/related_document_id tùy nguồn. Không tạo chunk giả. Adapter Mongo đọc record cũ không cần sửa; lịch sử kiểm tra lại ACL mọi nguồn, không trả excerpt quan hệ nếu mất quyền đích. Không lưu transcript/tool args hoặc chain of thought; chỉ giữ lịch sử hỏi đáp theo quyền như trước.
- Native smoke đã chạy Ollama thật trên dữ liệu tổng hợp hai tài liệu: tự chọn search_documents → read_document cho cả hai → get_document_relations → dừng → final JSON; trả đúng 12/14 ngày và NP.02 REPLACES NP.01 với citation CHUNK/RELATION. Lần thử khoảng 165 giây trên máy hiện tại; chưa coi là nghiệm thu độ chính xác/hiệu năng dữ liệu doanh nghiệp. Phép thử không đọc/ghi tài liệu thật hoặc tạo quan hệ mới.
- Kiểm tra cuối: lint/typecheck/unit (569 tests)/integration (215 tests)/build đều PASS; OpenAPI parse và diff check PASS. Generation mẫu sau cập nhật prompt hiển thị đúng mã tài liệu NP.01/NP.02, không đưa ID Mongo vào answer. Lỗi hết budget từng câu hỏi không được tính là provider outage để tránh mở circuit chung do câu hỏi quá dài.
- Tài liệu kỹ thuật: `features/F07-read-only-agent.md`, ADR-036, OpenAPI/Data Model/Security đã cập nhật. User/Admin vẫn dùng cùng UI Hỏi đáp; không có công cụ quản trị hoặc tự theo URL.

## Gỡ nút tạo lại chỉ mục trên trang Admin — 2026-11-08

- Người dùng xác nhận tất cả tài liệu đã lập lại chỉ mục và yêu cầu gỡ nút khỏi giao diện. Sau khi cập nhật bản web, trang chi tiết Admin không còn nút/hướng dẫn/thông báo riêng của thao tác này.
- API `POST /documents/{id}/process/reindex` vẫn giữ quyền Admin và các kiểm thử hiện có. Cơ chế theo dõi trạng thái xử lý/tóm tắt chung được giữ lại.
- Không thay dữ liệu, vector, cấu hình Ollama hoặc chạy lại reindex trong lượt gỡ nút. Không thêm dependency, endpoint, schema hoặc biến môi trường; chưa deploy/commit/push.

## Chuyển AI tài liệu về Ollama — 2026-11-08

- ADR-035 thay thế toàn bộ hướng dẫn Gemini runtime bên dưới. Không thay Audio Version/TTS. Không cần npm dependency hoặc Gemini API key cho embedding/OCR/Summary/RAG; các biến Gemini cũ không còn được app sử dụng.
- `.env.example` và `.env` local chọn `AI_SUMMARY_PROVIDER=ollama`, `RAG_LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://127.0.0.1:11434`, `OLLAMA_CHAT_MODEL=qwen3.5:4b`, `OLLAMA_OCR_MODEL=qwen3.5:4b`, `OLLAMA_EMBEDDING_MODEL=nomic-embed-text-v2-moe:latest`, `EMBEDDING_DIMENSIONS=768`. `ollama show` phải có completion/vision cho chat/OCR và embedding cho model vector. Các model này đã cài trên máy hiện tại.
- `OLLAMA_CONTEXT_LENGTH=8192`, `OLLAMA_TIMEOUT_MS=60000`, Summary/RAG timeout 120000 ms, OCR timeout 180000 ms và `RAG_MAX_CONCURRENT_REQUESTS=1` là cấu hình khởi đầu local. OCR bật; cần kiểm thử scan/bảng thực tế trước nghiệm thu. Nomic v2 context 512 token, chunk mẫu 120 từ/overlap 20; không dùng lại cấu hình chunk 700 từ một cách mặc định. `truncate:false` làm đầu vào quá dài thất bại rõ ràng, không cắt âm thầm; giảm chunk nếu gặp giới hạn trên tài liệu thực tế.
- Cấu hình `OLLAMA_QUERY_PREFIX="search_query: "`, `OLLAMA_DOCUMENT_PREFIX="search_document: "` cho Nomic v2, giữ khoảng trắng cuối bằng dấu nháy trong `.env`. Query/document adapter tách riêng; không sửa nội dung chunk/citation để thêm prefix. Theo model card https://huggingface.co/nomic-ai/nomic-embed-text-v2-moe . Khi đổi prefix phải reindex cả chunk cùng model trước đó. Kiểm tra thật đã đạt vector 768, JSON RAG có nguồn, summary và OCR ảnh tiếng Việt; cold load trên máy hiện tại chậm (tổng smoke khoảng 379 giây), chưa phải benchmark dataset.
- Restart backend sau khi đổi environment. Chưa redeploy cloud; host Express ở cloud phải dùng endpoint Ollama phù hợp, không dùng localhost của laptop. Không bật endpoint public thiếu kiểm soát truy cập.
- Migration: snapshot/backup vận hành theo quy trình hiện có; Admin reindex từng tài liệu READY qua `POST /documents/{id}/process/reindex`, chờ READY và kiểm tra `embedding_model=OLLAMA_EMBEDDING_MODEL`, dimension 768, Summary model local và nội dung/checksum/quyền không đổi. Thiếu canonical content thì dừng tài liệu đó để xử lý riêng. Không chạy re-extract chỉ để đổi vector. Ngưỡng/vector quality cần đo lại trên câu hỏi VERIFIED. Luồng reindex hiện có giữ 401/403/404/409/validation/lease; không thêm API hoặc schema.
- Kiểm tra read-only trước migration: Atlas index `document_chunks_vector_idx` READY, cosine, 768 chiều, filter document_id; database có 5 tài liệu READY, 399 chunk Gemini và 16 chunk nomic. Chưa tự thay vector dữ liệu thật trong bước đổi runtime: phải chuyển backend vận hành trước để không làm bản Gemini đang chạy mất nguồn. Keyword vẫn độc lập; semantic/RAG cần reindex để phủ đủ dữ liệu.

## Gỡ Web Speech và phân biệt icon Audio — 2026-11-06

Triển khai frontend để bỏ phần Đọc bằng trình duyệt ở User/Admin và nhận icon replay/repeat riêng cho hai nút Phát lại từ đầu/Lặp lại nội dung (kể cả player public). Không cần env, API hoặc migration mới; Audio Version và tiến độ tạo giữ nguyên. Hướng dẫn bật Web Speech bên dưới là lịch sử, không còn áp dụng.

## Tiến độ tạo Audio Version — 2026-11-06

- Triển khai API/contracts/frontend cùng phiên bản để hiện thanh tiến độ tại phần tạo âm thanh của Admin. `document_audio.total_sections` là optional; không cần migration/index/dependency/env mới. Generation mới lưu tổng số phần khi claim, mỗi lần lưu section cập nhật số đã xong; Admin GET/POST nhận `generation_progress` trong PENDING/PROCESSING còn lease. USER/public không nhận dữ liệu tiến độ.
- UI kiểm tra trạng thái sau mỗi 3 giây, chờ request trước hoàn tất mới gửi request sau; quay lại trang đọc tiến độ từ server. Phần trăm theo số section, không phải thời gian chạy CPU; một section dài có thể giữ nguyên phần trăm khá lâu. Đủ phần thì giữ 99% và báo đang hoàn tất đến khi READY. Bản ghi đang chạy từ code cũ chỉ có thanh không xác định phần trăm. Lỗi/partial/lease hết hạn giữ luồng thông báo cũ; Play không gọi thêm TTS.

## VieNeu v3 Nano CPU local — ADR-034, 2026-11-06

- Đã nối `VIENEU_*` vào config/API catalogue Audio Version; cloud mặc định `VIENEU_TTS_ENABLED=false`. Local `.env` bật riêng với Python `.runtime/vieneu/Scripts/python.exe`, runner `scripts/vieneu/runner.py`, model `var/tts/vieneu-nano`, preset Minh Quân, 4 threads/8 steps/120s. Giữ nguyên key và flag provider khác. Không cần npm dependency hoặc migration.
- Runtime riêng đã có `vieneu==3.8.3`, ONNX Runtime CPU; tải đủ sáu artifact (~269 MB), revision `aba295eb96a6fa6003ebe417cc1f2802a7adc1dc`, ghi vào VIENEU_MODEL_ID. `--check` PASS, không Torch/CUDA, `model_loaded=false`. Download đã chuyển sang HTTPS thường bằng HF_HUB_DISABLE_XET=1 sau khi Xet treo. Runtime/model nằm trong thư mục gitignored.
- Restart API để nạp `.env`; Admin mở tài liệu READY → Âm thanh → chọn **VieNeu Nano CPU · Minh Quân** → Tạo phiên bản âm thanh. Giọng có ID `vieneu__vi-nano`. Chỉ thao tác tạo/tạo lại mới chạy CPU; status/play không nạp model. Mỗi section tải model rồi thoát, một tiến trình/Node; nhiều replica cần giới hạn tài nguyên riêng. Không tự fallback sang ElevenLabs.
- Hướng dẫn cài host khác, Linux và các biến: `scripts/vieneu/README.md`, `.env.example`. Thay model phải đổi VIENEU_MODEL_ID; lease phải lớn hơn timeout. Model chưa được nạp/chạy inference hoặc nghe thử; chưa restart API đang chạy, chưa deploy/commit/push. Không tạo giọng bằng dữ liệu thật trong quá trình cài.

## ElevenLabs: nghe phần đã tạo thành công — 2026-11-06

- Triển khai API và frontend cùng contract mới `DocumentAudio.is_partial?`; không cần dependency, biến môi trường hoặc migration. Generation mới lỗi giữa chừng giữ phần đã lưu thành READY chưa đầy đủ nếu ACL/nguồn/lease còn hợp lệ. Không tự phục hồi record FAILED cũ; có thể tạo lại qua luồng hiện có, việc tạo lại gọi provider và có thể dùng credit.
- Player nội bộ/public có thông báo chưa đầy đủ, chỉ phát/transcript các section có thật; nhấn Play không gọi ElevenLabs. Tạo lại giữ bản dở trong lịch sử. Không mở rộng public grant; không tự tiếp tục từ chỗ dừng.

## Đọc tài liệu bằng trình duyệt — 2026-11-06

- Triển khai frontend rồi mở tài liệu READY ở User/Admin → Âm thanh → Đọc bằng trình duyệt → Đọc. Có tạm dừng, tiếp tục và dừng; không cần biến môi trường mới, backend provider hoặc migration. Audio Version vẫn dùng cấu hình hiện có.
- Giọng và hỗ trợ tiếng Việt phụ thuộc browser/OS, có thể dùng dịch vụ online của thiết bị. Không tạo/tải file từ Web Speech; public share tiếp tục nghe file đã lưu theo grant. Cần nghe thử trên browser/thiết bị thật để nghiệm thu giọng.

## Cập nhật hồ sơ NKS — 2026-10-18

- gender gửi NKS dùng 0 = Nam, 1 = Nữ theo xác nhận người dùng; client cũ male/female được adapter chuyển đổi. Hồ sơ trả gender dạng số được chuyển thành chuỗi cho client. Không cần biến môi trường hoặc migration mới; triển khai API cùng frontend và tải lại trang hồ sơ để dùng radio mới.
- Cần nghiệm thu bằng phiên NKS hợp lệ: đổi họ/tên và Nam/Nữ, lưu rồi tải lại để đối chiếu. Chưa ghi thử lên tài khoản NKS thật. Lỗi phiên NKS vẫn yêu cầu đăng nhập lại; lỗi upstream thật không được coi là cập nhật thành công.


## Chế độ Sáng/Tối — 2026-10-17

- Nút icon Sáng/Tối chỉ có tại trang chủ và header workspace Admin/User sau đăng nhập; không có trên trang đăng nhập hoặc chia sẻ public. Bấm icon mặt trăng để chuyển Tối, mặt trời để chuyển Sáng; tooltip giải thích thao tác và aria-pressed phản ánh chế độ tối. Trước lần chọn đầu tiên mặc định theo thiết bị, sau khi bấm lưu Sáng/Tối vào localStorage key `document.theme`. Thay đổi preference giữa các tab được đồng bộ bằng storage event. Các trang không có nút vẫn kế thừa màu đã chọn.
- Script tĩnh trong root head áp dụng màu trước paint. Không chứa thông tin tài khoản/token. Storage bị chặn không làm hỏng trang; lựa chọn vẫn dùng được trong trang hiện tại. Không thêm cookie, API, dependency hoặc cấu hình môi trường.
- Thứ tự stylesheet: styles.css → workspace.css → workspace-theme.css → color-theme.css. Inline màu tại danh mục, upload/chi tiết tài liệu, tài khoản và chia sẻ được đổi sang token để dùng được ở light mode. Nội dung tài liệu/PDF giữ cách trình bày nguồn.
- Browser chưa có phiên khả dụng, cần nghiệm thu đổi theme, refresh, điều hướng, đồng bộ hai tab, OS preference, menu mobile và modal ở cả hai chế độ.

## UI/UX chung — 2026-10-17

- Áp dụng UI UX Pro Max cho shell Admin/User, thẻ/bảng/bộ lọc, màu trang chủ và đăng nhập. Chi tiết: `docs/UI_UX_DESIGN.md`.
- WorkspaceLayout thay hai inline layout trùng nhau; CSS nạp tại root theo styles.css → workspace.css → workspace-theme.css. Không thêm dependency runtime hoặc đổi cấu hình triển khai; skill chỉ cần khi tiếp tục thiết kế, có thể dùng từ lượt Codex tiếp theo.
- Browser runtime không có browser khả dụng; cần nghiệm thu hiển thị desktop/mobile trước khi chốt UX. Không thay API/schema/quyền backend.

## Animated icons — 2026-10-06

- Trang chủ `/` và icon thương hiệu trên trang chia sẻ công khai dùng GIF/PNG Flaticon được đóng gói ở `apps/web/public/icons/flaticon/`; không cần thư viện hoặc dịch vụ ngoài. Giữ thư mục public khi build/deploy; các icon này bật `animated` để tải GIF khi hover/focus, reduced motion dùng PNG. Các icon còn lại ngoài trang chủ và thành phần dùng chung mặc định dùng SVG nét đơn, kế thừa màu chữ, không tải ảnh Flaticon.
- Theo yêu cầu người dùng, đã bỏ dòng ghi nguồn khỏi root layout. `sources.json` và README trong thư mục asset vẫn ghi nguồn từng icon và giấy phép. Bản miễn phí yêu cầu attribution hiển thị; khi triển khai cần ghi nguồn ở vị trí phù hợp hoặc giấy phép cho phép không ghi nguồn. Chưa xác minh giấy phép Premium của người dùng.

## Triển khai hiện hành — chỉ ElevenLabs (ADR-031)

Theo yêu cầu mới, local/deployment dùng ElevenLabs và tắt Piper/VAIS1000. Trên Render Environment đặt `TTS_ENABLED=false`, `ELEVENLABS_TTS_ENABLED=true`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` và `ELEVENLABS_MODEL` theo tài khoản; redeploy sau thay đổi. Không cần cài Piper binary hoặc tải VAIS1000. `.env` local đã đổi hai flag, giữ nguyên key/voice/model. `.env.example` bật ElevenLabs; cần điền key/voice trước startup. Vercel chạy giao diện; key nằm trên backend. File Audio giữ StorageService/Google Drive, metadata/lịch sử giữ MongoDB. Các bản cũ tiếp tục nghe sau ACL/grant. Environment Render chưa được thay từ workspace này. Key local hiện được API báo còn 8 credit, câu thử cần 9, nên generation thật vẫn cần hạn mức đủ.

Các hướng dẫn Piper/đa engine dưới đây là tùy chọn trước đây, không cần áp dụng cho deployment ElevenLabs hiện hành.

## Audio Version — vận hành hiện hành 2026-10-06 (ADR-029)

- Nhiều giọng: `PIPER_VOICES` là JSON một dòng gồm các giọng bổ sung, ví dụ `[{"id":"vi-other","name":"Tiếng Việt khác","modelPath":"/models/other.onnx","speakerId":0}]`. Giọng mặc định vẫn cấu hình bằng PIPER_VOICE_ID/NAME/MODEL_PATH. Mỗi id phải duy nhất; speakerId optional là số nguyên không âm và nhỏ hơn num_speakers trong model config. Native Piper dùng `--speaker`; không dùng đường dẫn từ client. GET audio chỉ trả id/name, không trả modelPath/speakerId. Restart API để nạp catalogue mới; chọn giọng rồi tạo/tạo lại Audio Version, bản đã lưu không đổi tự động.
- Model giọng bổ sung cần nguồn/giấy phép phù hợp mục đích. [VIVOS x_low](https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/vivos/x_low/MODEL_CARD) có 65 speakers nhưng MODEL_CARD ghi CC BY-NC-SA 4.0; [25hours_single low](https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/25hours_single/low/MODEL_CARD) ghi license Unknown. Không tự bật hai bộ này trong cấu hình doanh nghiệp; cần chọn model phù hợp sau khi xác định mục đích sử dụng. Giọng VAIS1000 hiện tại được giữ.

- Deploy Web/API cùng phiên bản. API dùng native Piper để tạo WAV và lưu private StorageService; MongoDB giữ document_audio. Piper không cần ElevenLabs key; để thêm ElevenLabs xem cấu hình ELEVENLABS_TTS_ENABLED bên dưới. Người quản lý ADMIN tạo/tạo lại/retry/xóa, USER nghe theo ACL; public chỉ phát bản READY hiện tại theo grant nghe/tải riêng.
- Cài native binary [Piper 2023.11.14-2](https://github.com/rhasspy/piper/releases/tag/2023.11.14-2) phù hợp OS của host API; adapter dùng CLI `--model ... --output_file ...` và stdin UTF-8. Giữ các DLL/shared libraries/espeak-ng-data đi kèm. Không thêm npm dependency/Python API. Binary thuộc nhánh archived; pin phiên bản và quản lý cập nhật runtime riêng.
- Cài model ONNX tiếng Việt và `.onnx.json` cùng tên từ [VAIS1000](https://huggingface.co/rhasspy/piper-voices/tree/main/vi/vi_VN/vais1000/medium); giữ MODEL_CARD/license/attribution của VAIS corpus CC BY 4.0 và các license runtime. Engine/model chạy CPU, cần dung lượng/RAM; WAV lớn hơn MP3 nên giữ giới hạn AUDIO_MAX_BYTES phù hợp. Không có fine-tuning.
- Cấu hình `TTS_ENABLED=true`, `PIPER_EXECUTABLE`, `PIPER_MODEL_PATH` (đường dẫn server), `PIPER_VOICE_ID`, `PIPER_VOICE_NAME`, `PIPER_TIMEOUT_MS`, `DOCUMENT_AUDIO_MAX_INPUT_CHARS`. Lease phải lớn hơn timeout. Cài engine/model trên máy chủ Express, không phải host Next/Vercel. Nếu host không cài được native runtime, cần host API hỗ trợ binary; không tự chuyển qua dịch vụ ngoài.
- Local Windows đã cài engine/model trong `var/tts` (gitignored), `.env` chỉ cập nhật nhóm TTS/Piper và giữ biến khác. Linux dùng gói linux_x86_64/aarch64 tương ứng, cấu hình đường dẫn riêng. Restart API sau thay đổi environment. Khi cả TTS_ENABLED và ELEVENLABS_TTS_ENABLED=false, bản đã lưu vẫn nghe được; generation bị từ chối 503.
- Admin mở tab Âm thanh → Tạo phiên bản âm thanh → theo dõi PENDING/PROCESSING → READY → cấp quyền nghe/tải trong popup. Tạo lại dùng regenerate=true; xóa chỉ xóa Audio. Playlist tải từng phần; Play không gọi engine. Thời lượng đo WAV PCM thật, transcript highlight theo section, không timing từng từ. Job gián đoạn retry sau lease.
- Route speech tạo đoạn trực tiếp không đăng ký với Piper production; không cho USER dùng nó để tạo Audio ngoài workflow người quản lý. Public không có endpoint generation. Model/source revisions và generation CAS vẫn kiểm tra trước mỗi section/public playback.

## ElevenLabs TTS trước đây — không còn là hướng dẫn bật production

- Bật bằng `TTS_ENABLED=true` trên host Express API và cấu hình `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL=eleven_v4`. Không đặt key trong Vercel frontend hoặc biến `NEXT_PUBLIC_*`.
- `ELEVENLABS_VOICE_ID` là giọng mặc định. Thêm các giọng cho người dùng lựa chọn bằng `ELEVENLABS_VOICES=Tên giọng|voice_id,Tên giọng khác|voice_id_khác`; backend chỉ chấp nhận ID trong allowlist này và frontend lấy danh sách qua `GET /api/v1/speech/voices`.
- Có thể cấu hình một pronunciation dictionary đã tạo trên ElevenLabs bằng cả `ELEVENLABS_PRONUNCIATION_DICTIONARY_ID` và `ELEVENLABS_PRONUNCIATION_DICTIONARY_VERSION_ID`; thiếu một trong hai làm startup từ chối cấu hình.
- `POST /api/v1/documents/{documentId}/speech` kiểm tra JWT, ACL, trạng thái `READY` và đoạn text có thuộc raw extraction hiện tại trước khi gọi provider. Request bị rate-limit theo user; lỗi provider trả thông báo 503 an toàn.
- Audio/timestamp được cache RAM có giới hạn theo document revision, voice, model và text. Cache mất khi restart/deploy và không phù hợp cho nhiều instance; nếu cần cache bền vững phải có thiết kế storage riêng được phê duyệt.
- Chủ dữ liệu phải chấp thuận việc đoạn tài liệu được gửi sang ElevenLabs và cấu hình retention/privacy phù hợp trong tài khoản ElevenLabs trước khi bật production.

## Chatbox F07

- Rà soát 2026-10-10: triển khai API trước hoặc đồng thời Web vì Web gửi thêm `context_chat_id` khi hỏi tiếp từ lịch sử. Không thêm dependency, biến môi trường, index hoặc migration bắt buộc. Chat mới lưu `answer_document_ids`; chat cũ tái dựng từ metadata chunk, không đủ nguồn thì ẩn answer. Xem [báo cáo hỏi đáp](QA_AUDIT_2026-10-10.md) về kiểm tra database/model thật và giới hạn nghiệm thu.

- Kết quả `CATALOG` dùng metadata tài liệu `READY` từ `SearchRepository.findAuthorizedDocuments`; câu hỏi danh mục phù hợp theo tiêu đề, mã hoặc mô tả. Danh sách hiển thị tối đa 30 tài liệu đầu, `total_documents` vẫn là tổng số phù hợp. Không cần cấu hình môi trường mới.
- Hỏi đáp loại tài liệu/phòng ban/người đăng chạy trước retrieval: `metadataQuestions.ts` đọc tên từ master data và tài khoản chỉ cho tài liệu đã lọc quyền; kiểm tra lại ACL trước trả lời, thiếu dữ liệu báo rõ. Không cần reindex, migrate hoặc thêm biến môi trường. Ví dụ: “Tài liệu QT.01 thuộc loại nào?”, “Tài liệu QT.01 thuộc phòng ban nào?”, “Tài liệu QT.01 do ai đăng lên?”, “Liệt kê tài liệu thuộc phòng ban Hành chính”. Câu hỏi nội dung vẫn dùng RAG. Nhận diện mẫu tiếng Việt, hỗ trợ không dấu; tài liệu được chỉ rõ bằng tên/mã, filters hoặc nguồn duy nhất của lượt trước trong phiên của chính người dùng; nhiều nguồn thì yêu cầu làm rõ. Lịch sử metadata giữ thông báo chung để tránh lộ sau thu hồi quyền.
- Câu hỏi danh mục không dùng embedding/LLM. Câu hỏi nội dung tiếp tục cần chunk có quyền, model và citation. Cần reindex embedding cũ trước khi kiểm thử RAG với corpus thật; xem mục tái lập chỉ mục bên dưới.
- Lịch sử trả thông báo chung cho `CATALOG`, không lưu tên hoặc tổng số vì quyền có thể thay đổi sau câu hỏi. Chatbox giữ câu trả lời danh mục trong phiên trang hiện tại.
- Câu hỏi “có bao nhiêu loại tài liệu”/“hệ thống này có bao nhiêu loại tài liệu” đọc `categories`, kể cả loại chưa được gắn tài liệu. USER chỉ ACTIVE như API danh mục; ADMIN thấy toàn bộ, câu trả lời tách đang/ngừng hoạt động. Danh sách loại cũng đọc categories. Nhánh này không tìm documents/chunks, không cần reindex/migration hoặc cấu hình mới; không trả `total_documents`. Kiểm tra bằng danh mục có nhiều loại nhưng tài liệu chỉ thuộc một loại, và trường hợp không có tài liệu.

## Public document read-only

- API startup phải tạo index của `document_public_shares`; tài khoản MongoDB cần quyền `createIndex`. Unique partial index `document_id` lọc `active: true`; không dùng `$exists: false` vì MongoDB Atlas từ chối biểu thức đó và API sẽ không khởi động (khi đó cả đăng nhập cũng lỗi).
- Admin hoặc User có quyền đọc có thể tạo link cho document `READY`. User chỉ đổi cấu hình/thu hồi share do chính mình tạo; Admin quản lý mọi share. Nếu share active thuộc tài khoản khác, User vẫn sao chép được URL nhưng không được chiếm quyền quản lý.
- URL Web mới là `/s/{shortCode}` với code ngẫu nhiên 144-bit; route cũ `/public/documents/{token}` vẫn hoạt động. Web gọi public read/download API không kèm JWT, vì vậy Web/API phải dùng HTTPS. Startup cần tạo thêm unique sparse index `short_code`; record cũ không có short code phải revoke rồi tạo lại nếu cần hiển thị URL trong modal.
- `/` là landing page public và form xác thực nằm tại `/login`. Khi một route nội bộ hết phiên hoặc được mở khi chưa có JWT, Web chuyển tới `/login?returnTo=...`; đăng nhập thành công quay lại đúng path/query/hash đã định mở. Chỉ các route nội bộ đã biết được chấp nhận và User thường không được trả về `/admin/*`.
- Thu hồi share, soft-delete document hoặc chuyển document khỏi `READY` làm link mất hiệu lực ở request tiếp theo. Public download chỉ hoạt động khi share bật `allow_download`; media và relation tiếp tục qua public-share validation, không dùng raw storage URL.
- Public viewer có các tab `Thông tin`, `Nội dung`, `Âm thanh`, `Bản gốc`, `Tóm tắt` tương ứng viewer User. Tab âm thanh phát Audio Version đã lưu do ADMIN tạo bằng Piper hoặc ElevenLabs; tab `Bản gốc` chỉ mở PDF khi share bật `allow_download`.

## Tái lập chỉ mục nội dung

- Admin có thể gọi `POST /api/v1/documents/{documentId}/process/reindex` cho tài liệu `READY` đã có `document_contents` để bổ sung schema chunk mới hoặc tạo lại embedding mà không tải lại tệp.
- Endpoint chuyển document sang `PENDING`; search/RAG chỉ thấy lại tài liệu sau khi worker hoàn tất và đặt `indexed_content_revision` bằng `content_revision`.
- Nhánh re-index `CONTENT` luôn force-normalize bảng từ `rows` raw đã giữ lại trước khi tạo chunk/embedding. Đây là chủ đích migration để rule sửa cột, Unicode hoặc repeated header mới cập nhật được `headers/normalized_rows` cũ; viewer phải đọc canonical `headers/normalized_rows`, không trình bày trực tiếp `rows` raw/debug khi canonical rows tồn tại.
- `token_count` hiện là số từ tách theo khoảng trắng đúng với chunker, không phải số token chính xác của model Ollama.
- Với dữ liệu PDF được tạo trước parser `4.2.0-ocr-media`, phải dùng `POST /api/v1/documents/{documentId}/process/reextract` để nhận layout mới cùng OCR/media reference; `reindex` từ `document_contents` không thể khôi phục physical line, ảnh hoặc text scan đã bị bỏ qua. Re-extract ghi physical structured output vào `document_extractions`, logical canonical output vào `document_contents`, rồi tạo lại toàn bộ `document_chunks` và embedding của đúng document đó.
- DOCX cũ chỉ nhận `runs`, paragraph spacing và indentation sau khi Admin gọi `process/reextract`; reindex từ canonical cũ không thể khôi phục formatting đã bị parser trước bỏ qua. PDF cũ cũng cần re-extract để bổ sung style hình học mới. DOC legacy tiếp tục dùng presentation fallback.
- Với DOCX tạo trước parser `2.1.0-structured-lines`, re-extract từ tệp gốc để khôi phục paragraph/explicit break từng bị whitespace normalization làm mất trong table cell; re-index từ canonical đã flatten không thể suy ra lại các dòng này.
- Trước khi reprocess dữ liệu thật, chạy `npm run inspect:pipeline -- <path-to-file> [maxWords] [overlapWords]` để xem JSON của từng tầng mà không ghi database hoặc gọi Ollama. Output chứa nội dung tài liệu nên chỉ dùng trong môi trường developer được kiểm soát, không đưa vào production log.

## 1. Điểm bắt đầu cho người/AI mới

Đọc theo thứ tự:

1. `AGENTS.md`.
2. `docs/PROJECT_BRIEF.md`.
3. `docs/SCOPE_DEMO_1.md`.
4. `docs/AI_ROLE.md` khi feature dùng OCR, embedding, semantic retrieval, summary hoặc RAG.
5. `docs/CURRENT_STATE.md`.
6. Feature đang thực hiện.
7. Phần API, Data Model và Security liên quan.
8. Các file mã nguồn được `docs/CODEBASE_MAP.md` chỉ ra.

Không cần đọc toàn bộ repository trước khi bắt đầu một feature.

## 2. Môi trường đã chốt

- Node.js LTS và npm.
- MongoDB Atlas project/cluster có quyền tạo search index.
- Gemini API key được cấu hình trong backend environment; không cần Ollama cục bộ.
- Thư mục lưu tệp có quyền ghi và không nằm trong public web root.

Biến môi trường phải được mô tả trong `.env.example`; không đưa giá trị bí mật vào tài liệu hoặc commit.

### Chọn private storage

- Local development tiếp tục dùng `STORAGE_DRIVER=local` và `STORAGE_LOCAL_ROOT=./var/private-files`; không cần biến Google Drive.
- Viewer dùng PDF.js cho mọi định dạng. Cài LibreOffice trên host/container API để tạo PDF rendition cho DOC/DOCX/XLS/XLSX; đặt `LIBREOFFICE_EXECUTABLE` thành `soffice` hoặc đường dẫn tuyệt đối, đồng thời cấu hình `PREVIEW_CONVERSION_TIMEOUT_MS` và `MAX_PREVIEW_BYTES`. Conversion chạy với profile tạm riêng cho từng request và không cần ONLYOFFICE Document Server.
- Deployment có persistent Google Drive dùng `STORAGE_DRIVER=google_drive` cùng `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` và `GOOGLE_DRIVE_FOLDER_ID` trong secret manager của backend.
- Credential phải thuộc tài khoản Google Drive vận hành riêng, không liên quan tài khoản/connector Codex. Dùng OAuth offline access với scope tối thiểu `https://www.googleapis.com/auth/drive.file`; folder đích phải được chính OAuth client tạo hoặc được cấp cho app qua file picker để scope này truy cập được.
- Quy trình một lần: bật Google Drive API trong Google Cloud project của tài khoản vận hành; cấu hình OAuth consent và thêm tài khoản làm test user nếu app còn Testing; tạo OAuth client có redirect URI của công cụ cấp token; authorize bằng đúng tài khoản Drive với `access_type=offline`; lưu refresh token vào secret manager; dùng cùng token/client tạo folder riêng rồi lấy `id` làm `GOOGLE_DRIVE_FOLDER_ID`.
- Không tạo public link cho folder/file. API ứng dụng vẫn là đường duy nhất để download sau ACL. Khi chuyển một deployment đã có document từ local sang Google Drive, phải migrate bytes và cập nhật từng `storage_key` có kiểm soát trước; chỉ đổi biến driver sẽ làm các key cũ không đọc được.

### Vận hành F00

1. Dùng Node.js 22 trở lên để đáp ứng các thư viện của API.
2. Chạy `npm ci`.
3. Sao chép `.env.example` thành `.env` và thay toàn bộ placeholder nhạy cảm bằng giá trị cục bộ.
4. Chạy `npm run dev` để `scripts/dev.mjs` khởi động Web và API đồng thời. Không chạy root workspace scripts tuần tự cho dev server; nếu gặp `EADDRINUSE`, đóng tiến trình cũ đang giữ `API_PORT` hoặc `WEB_PORT` rồi chạy lại.
5. Kiểm tra `GET /api/v1/health`; endpoint này là liveness và không yêu cầu JWT.

API validate cấu hình MongoDB/Gemini khi khởi động; endpoint health không kiểm tra độ sẵn sàng của Gemini. Build production chạy `contracts`, sau đó `api`, rồi `web`; API artifact nằm tại `apps/api/dist/server.js`.

### Vận hành F01

- Điền `MONGODB_URI`, `MONGODB_DATABASE`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL`, `BCRYPT_ROUNDS`, `LOGIN_RATE_LIMIT_PER_15_MINUTES`, `API_BASE_URL`, `NEXT_PUBLIC_API_BASE_URL` và `LOGIN_PROXY_TIMEOUT_MS` từ `.env.example`. Trên Vercel, cả hai URL trỏ tới cùng Express API public HTTPS và phải kết thúc ở `/api/v1`; redeploy sau khi đổi biến build-time `NEXT_PUBLIC_API_BASE_URL`. Trang đăng nhập gửi credential tới route cùng origin `/api/auth/login`; Next.js đọc `API_BASE_URL` ở server và proxy tới Express, nên request password không phụ thuộc CORS và không lộ URL cấu hình server-side trong bundle. Next development chạy trong `apps/web` có fallback `http://localhost:4000/api/v1` vì không tự nạp `.env` ở root monorepo; production không dùng fallback khi thiếu cấu hình. HTTP chỉ được chấp nhận khi API host là loopback (`localhost`, `127.0.0.1`, `::1`) để chạy local; mọi host production bên ngoài vẫn bắt buộc HTTPS. Timeout proxy mặc định 45 giây và cấu hình trong khoảng 1–60 giây để chịu được Render cold start nhưng không giữ request vô hạn.
- API kết nối MongoDB lúc khởi động và bảo đảm các index của collection `users`; lỗi kết nối/index làm startup thất bại thay vì chạy ở trạng thái giả khỏe.
- Nếu Node báo `querySrv ECONNREFUSED` trong khi `Resolve-DnsName -Type SRV` vẫn thành công, đặt `MONGODB_DNS_SERVERS` thành danh sách IP DNS phân cách bằng dấu phẩy (ví dụ DNS do tổ chức cung cấp). Để trống biến này để dùng DNS mặc định của Node.
- F01 không có public registration. Tài khoản Admin đầu tiên phải được nạp bởi dữ liệu quản trị/seed được kiểm soát; bộ seed Demo chính thức thuộc F09 và mật khẩu không được đặt trong source.
- Production phải đi qua HTTPS. API tin một reverse proxy (`trust proxy = 1`) và từ chối endpoint nhận password nếu request không được đánh dấu secure.
- Web giữ access token trong `sessionStorage` và gửi Bearer token; `/admin/users` có search/filter/sort/pagination và `/admin/users/{id}` hiển thị chi tiết, chỉnh sửa và khóa/mở khóa tài khoản LOCAL, còn quyền thật luôn được kiểm tra ở API. Trạng thái NKS trên UI là lần xác minh gần nhất, không phải realtime; UI không cho thay đổi trạng thái NKS.
- NKS contract hiện chỉ cho lấy hồ sơ của phiên đang đăng nhập; không có API Admin get-by-id/list/lock đã xác minh. `last_synced_at` chỉ được cập nhật sau phản hồi NKS thành công; lỗi refresh đặt `account_sync_status=FAILED` nhưng không xóa snapshot hoặc tự đổi account status.
- Mặc định `ADMIN_AUTH_DRIVER=local` giữ đăng nhập bcrypt hiện tại. Để bật NKS trên Render, đặt `ADMIN_AUTH_DRIVER=nks`, các URL `NKS_ACCOUNT_LOGIN_URL`, `NKS_ACCOUNT_PROFILE_URL`, `NKS_ACCOUNT_UPDATE_PROFILE_URL`, `NKS_ACCOUNT_UPDATE_PASSWORD_URL`, `NKS_ACCOUNT_UPDATE_AVATAR_URL`, `NKS_ACCOUNT_UPDATE_CCCD_URL`, `NKS_ACCOUNT_MEDIA_BASE_URL`, cùng `NKS_ACCOUNT_API_TIMEOUT_MS`, `NKS_ACCOUNT_UPLOAD_TIMEOUT_MS`, `NKS_PROFILE_IMAGE_MAX_BYTES`, `NEXT_PUBLIC_NKS_PROFILE_IMAGE_MAX_BYTES`, `NKS_ADMIN_IDENTIFIER`, `NKS_ADMIN_IDENTIFIERS` và `NKS_LOCAL_ADMIN_USERNAME` theo `.env.example`. Đặt `NKS_DEFAULT_USER_DEPARTMENT_NAME=Tài chính` trước khi cho phép provision User NKS mới; tài khoản đã tồn tại không phụ thuộc biến này. Phòng ban phải tồn tại và active tại thời điểm tạo User mới. Adapter gửi tất cả endpoint tài khoản NKS bằng `POST multipart/form-data`; không đổi sang JSON hoặc tự đặt header `Content-Type` vì NKS sẽ không đọc được `access_token` trong JSON và multipart boundary phải do runtime sinh. Hai biến giới hạn ảnh phải cùng giá trị để frontend chặn tệp quá lớn trước khi giải mã và backend tiếp tục kiểm tra tại ranh giới API. Timeout upload mặc định 60 giây, tách khỏi timeout 10 giây của request hồ sơ thông thường. Media base cần trỏ tới thư mục public HTTPS mà NKS dùng cho avatar/CCCD tương đối. Chạy lệnh sync sau khi đổi allowlist: script giữ/nâng các identifier được cấu hình thành Admin, hạ mọi Admin còn lại thành USER thuộc phòng ban cấu hình, tăng `token_version` và audit từng thay đổi. Script dừng nếu biến phòng ban trống hoặc phòng ban không tồn tại/inactive.
- Khi driver NKS bật, login luôn thử credential MongoDB trước rồi mới fallback NKS. Vì vậy Admin nội bộ vẫn đăng nhập được bằng mật khẩu MongoDB; chỉ credential nội bộ không khớp mới tạo outbound request. Identifier chưa có record được provision sau khi NKS xác thực thành công: allowlist nhận `ADMIN`, ngoài allowlist nhận `USER` thuộc phòng Tài chính cấu hình. Nếu phòng ban cấu hình không tồn tại hoặc inactive, request bị từ chối và không tạo record.
- Phiên access token NKS chỉ nằm trong RAM của process API và hết hạn cùng JWT nội bộ; đổi mật khẩu xóa phiên và thu hồi JWT. Sau restart/deploy, người dùng phải đăng nhập lại. Không triển khai nhiều instance nếu chưa có sticky session hoặc thiết kế session store dùng mã hóa/TTL; tuyệt đối không chuyển token NKS xuống browser hay lưu plaintext trong MongoDB.
- Log `server_started` cho biết `auth_driver` và revision Git. Khi login NKS thất bại, tìm event `nks_auth_rejected` để biết `stage=login|profile`, `reason` và HTTP status upstream; log này không chứa identifier, credential, token hoặc response body.
- Khi đăng nhập Admin NKS, cả `NKS_ADMIN_IDENTIFIER` và alias `NKS_LOCAL_ADMIN_USERNAME` đều được chấp nhận ở API nội bộ; alias được đổi về identifier NKS trước khi gửi multipart lên upstream.

#### Nạp hai tài khoản đăng nhập demo

1. Đặt `DEMO_ADMIN_PASSWORD` và `DEMO_EMPLOYEE_PASSWORD` trong environment cục bộ; hai giá trị phải khác nhau và dài 8–128 ký tự.
2. Chạy `npm run seed:demo-users`.
3. Đăng nhập bằng `admin` (role `ADMIN`) hoặc `user_tchc` (role `USER`, phòng `TCHC`).

Lệnh có thể chạy lại: nó dùng username/code làm khóa, không tạo trùng tài khoản hoặc phòng ban. Nếu mật khẩu environment thay đổi, seed cập nhật hash và thu hồi token cũ. Seed không ghi mật khẩu hay hash vào log/repository.

Lưu ý bảo mật: một credential có dạng thật từng xuất hiện trong phiên bản được Git theo dõi của `.env.example`. File hiện tại đã dùng placeholder, nhưng người quản trị phải rotate credential nếu từng có hiệu lực và xử lý lịch sử Git trước khi chia sẻ repository ra ngoài.

### Vận hành F02

- API khởi động sẽ bảo đảm index `departments.code`, `departments(status,name)` và `categories.code`; lỗi tạo index làm startup thất bại.
- Trang `/admin/departments` và `/admin/categories` dùng cùng JWT trong `sessionStorage`. UI chỉ hiện thao tác ghi sau khi xác nhận role qua `/auth/me`; API vẫn là lớp phân quyền quyết định.
- F03 DONE: upload `multipart/form-data` dùng Multer stream vào tệp tạm có giới hạn; file được chuyển vào local private storage ngoài static path với key sinh phía server. UI tài liệu có tại `/admin/documents` và `/documents`; worker nội dung đã được triển khai trong phần mã nguồn F04.
- Startup tạo unique index và timeline index cho `recently_opened_documents` và `document_bookmarks`. `POST /documents/{id}/open` chỉ chạy sau khi trang chi tiết tải được; các API gần đây/bookmark luôn lọc lại ACL hiện tại, vì vậy không dùng hai collection này như bằng chứng quyền truy cập.
- Startup bảo đảm unique token/short-code, unique share active theo tài liệu và index creator timeline cho `document_public_shares`; `GET /document-shares` trả danh sách cá nhân cho User hoặc toàn hệ thống kèm creator cho Admin.
- F02 đã DONE: mọi list/count tài liệu production dùng ACL filter BSON `ObjectId`; upload/update từ F03 cũng bắt buộc master data active và allowlist tồn tại, khử trùng đúng access level.
- Khi triển khai F03/F05/F06/F07, mọi MongoDB query tài liệu và relation target phải dùng `DocumentAccessService` qua `documentAccessFilters.ts`; không sao chép biểu thức ACL vào repository/controller mới.
- F05 cho phép relation tới URL HTTP(S). Khi API khởi động, repository tạo index `relations_unique_v2` gồm source/target document/target URL/type rồi bỏ index cũ `relations_unique`; tài khoản MongoDB cần quyền quản lý index. URL ngoài chỉ được lưu và mở, không được backend tải hoặc lập chỉ mục.
- Deactivate phòng ban trả conflict nếu còn User active hoặc tài liệu chưa soft-delete. Phải chuyển các tham chiếu trước rồi gửi lại yêu cầu.

### Vận hành F04

- API khởi động bảo đảm index thường của `document_chunks`/`document_extractions`, chuyển lease hết hạn sang `FAILED/PROCESSING_STALE`, rồi enqueue các tài liệu `PENDING` chưa xóa.
- OCR mặc định tắt. Để bật OCR cơ bản qua Gemini Vision, đặt `OCR_ENABLED=true`, cấu hình `GEMINI_OCR_MODEL`, `OCR_MAX_PAGES`, `OCR_MIN_TEXT_CHARACTERS`, `OCR_TIMEOUT_MS` và `OCR_MAX_IMAGE_BYTES`. Ảnh được gửi tới Google qua `generateContent` dạng inline data có giới hạn kích thước.
- PDF/DOCX đã xử lý trước khi có OCR/media reference phải dùng `process/reextract`; `reindex` không thể dựng ảnh hoặc text OCR từ canonical cũ. Endpoint `GET /documents/{id}/media/{mediaRef}` kiểm tra ACL trước khi đọc tệp gốc và không chấp nhận raw storage path.
- Gemini Embedding dùng `GEMINI_EMBEDDING_MODEL` (mặc định `gemini-embedding-001`) và `EMBEDDING_DIMENSIONS` (mẫu 768); vector trả về phải đúng kích thước. Chunk dùng `RETRIEVAL_DOCUMENT`, Search/RAG dùng `RETRIEVAL_QUERY`. Pipeline chỉ gửi nội dung chunk theo batch, không gửi metadata quyền hay tệp gốc. Không cần Ollama local.
- AI Summary dùng Gemini; cấu hình `GEMINI_API_BASE_URL`, `GEMINI_SUMMARY_MODEL` và secret `GEMINI_API_KEY` chỉ ở backend runtime/secret manager; không commit key. Các giới hạn dùng `AI_SUMMARY_TIMEOUT_MS`, `AI_SUMMARY_MAX_INPUT_CHARS`, `AI_SUMMARY_MAX_OUTPUT_CHARS`; input là canonical semantic content đã cắt giới hạn, không phải tệp gốc. Khi provider lỗi, document vẫn `READY` với `ai_summary_status=FAILED`; reindex/reextract sẽ thử lại. Không log prompt, key hoặc summary.
- Sau khi bật AI Summary và restart API, startup tự chuyển các tài liệu `READY` chưa có summary hoặc từng `DISABLED` sang re-index `CONTENT`, rồi hàng đợi tạo summary bằng provider hiện hành. Đây là migration một lần cho dữ liệu dẫn xuất; summary `READY` hoặc `FAILED` không tự chạy lại. Trong thời gian re-index, tài liệu tạm rời `READY` nên không tham gia Search/RAG. Nếu thiếu `document_contents`, summary được đánh dấu `FAILED/SUMMARY_NO_CANONICAL_CONTENT` và Admin phải re-extract đúng tài liệu từ tệp gốc.
- Tạo Atlas Vector Search index tên bằng `MONGODB_VECTOR_INDEX` trên collection `document_chunks`. Với cấu hình mẫu `EMBEDDING_DIMENSIONS=768`, dùng definition:

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
    { "type": "filter", "path": "document_id" }
  ]
}
```

- Nếu đổi model hoặc dimensions, cập nhật `numDimensions` đồng thời và đợi Atlas báo index `READY` trước khi kiểm thử semantic search. Không dùng index thường `createIndex()` thay cho Atlas Vector Search index.
- Metrics trong process gồm queue depth, số job thành công/thất bại, thời gian xử lý trung bình và embedding latency trung bình; structured log chỉ ghi ID, attempt, model, batch size, latency/chunk count/error code, không ghi nội dung.
- Manifest `data/demo/documents.csv` hiện không chứa tệp đã xác minh và không có bản ghi PDF, nên acceptance “một PDF và một DOCX từ manifest đạt READY” phải chờ dữ liệu F09 hoặc người vận hành cung cấp tệp/provenance đã xác minh.
- Quy trình reprocess an toàn: chọn một PDF `READY`; lưu/đối chiếu checksum và ID; gọi `POST /documents/{id}/process/reextract` bằng Admin đúng một lần; chờ `READY`; kiểm tra `document_extractions.raw_structured_document` có `bbox/line_id/region_id/column_index/alignment`, canonical có `source_bboxes/source_line_ids`, cùng `document_chunks.element_ids` và embedding model/dimensions; chỉ sau khi người vận hành duyệt kết quả mới lặp lại cho document khác. Không chạy batch tự động trong Demo 1.

### Vận hành F06

- API vẫn cung cấp `GET /api/v1/search` với ba mode `KEYWORD`, `SEMANTIC`, `HYBRID` để giữ tương thích backend. UI nhiều tài liệu cũ không còn điểm vào; `/search` và `/admin/search` chuyển hướng về kho tương ứng. Trang chi tiết `READY` mở mặc định ở `Nội dung`; tìm keyword tương đối/tuyệt đối chỉ xuất hiện tại chế độ này. Tab `Bản gốc` hỗ trợ PDF/DOC/DOCX/XLS/XLSX ở Admin/User.
- Startup tạo text index `documents_search_text` trên mã/tiêu đề/mô tả và `document_chunks_search_text` trên nội dung với `default_language: none` để không stem sai tiếng Việt. Cả Search F06 và từ khóa trong `GET /documents` dùng lại `documents_search_text`; không tạo text index thứ hai trên collection `documents`.
- Semantic/hybrid dùng Atlas Vector Search index `MONGODB_VECTOR_INDEX` mô tả ở F04. Filter `document_id` phải tồn tại trong definition; API luôn lấy danh sách document `READY` có quyền trước rồi đưa danh sách đó vào keyword và vector retrieval.
- `SEARCH_KEYWORD_CANDIDATES`, `SEARCH_VECTOR_CANDIDATES`, `SEARCH_RRF_K`, `EMBEDDING_DIMENSIONS`, `GEMINI_EMBEDDING_MODEL` và `SEARCH_RATE_LIMIT_PER_MINUTE` phải khớp môi trường. Keyword vẫn dùng được khi Gemini lỗi; semantic/hybrid trả `503 DEPENDENCY_UNAVAILABLE`.
- Structured log Search chỉ có mode, latency và các count; không ghi query, chunk đầy đủ, vector hoặc ACL. Search response chỉ trả metadata tài liệu an toàn, excerpt tối đa và trang/vị trí nguồn.

### Vận hành F07

- Endpoint `POST /api/v1/rag/query` và trang `/ask` dùng hybrid retrieval F06. Chỉ document `READY`, chưa xóa và trong ACL mới vào candidate pool; backend đọc lại quyền trước khi dựng context và sau model call trước khi trả answer/citation.
- Runtime AI dùng Gemini cho RAG generation, query/document embedding, AI Summary và OCR tùy chọn. Cấu hình `GEMINI_RAG_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_SUMMARY_MODEL`, `GEMINI_OCR_MODEL`, `GEMINI_API_KEY`; `AI_SUMMARY_PROVIDER` và `RAG_LLM_PROVIDER` chỉ nhận `gemini`. Thiếu key không chặn khởi động hoặc đăng nhập, nhưng các tác vụ AI sẽ thất bại cho đến khi backend có key hợp lệ.
- Chunk cũ nhúng bằng Ollama không tương thích vector Gemini dù đều 768 chiều. Trước khi nghiệm thu semantic/RAG, Admin phải reindex từng document `READY` từ canonical content qua `POST /documents/{id}/process/reindex`, chờ `READY`, kiểm tra `embedding_model=GEMINI_EMBEDDING_MODEL` và vector/index đúng chiều; không chạy batch tự động. Tài liệu không có canonical content cần re-extract riêng. Giữ checksum/tệp gốc và đối chiếu kết quả trước khi tiếp tục document kế tiếp.
- Chỉ bật Gemini sau khi chủ dữ liệu chấp thuận việc question và chunk đã lọc quyền được gửi tới Google. API key không được đưa vào URL, source, browser, log hoặc DTO. F07 không gửi JWT, ACL, storage key, metadata người dùng hay tệp gốc.
- Các giới hạn vận hành gồm `RAG_TOP_K`, `RAG_MAX_CONTEXT_TOKENS`, `RAG_MIN_VECTOR_SCORE`, `RAG_LLM_TIMEOUT_MS`, `RAG_MAX_CONCURRENT_REQUESTS`, `RAG_MAX_ANSWER_CHARS`, `RAG_CIRCUIT_FAILURE_THRESHOLD`, `RAG_CIRCUIT_OPEN_MS` và `RAG_RATE_LIMIT_PER_MINUTE`. Trích dẫn trả toàn bộ chunk đã kiểm tra quyền, không cắt ở 500 ký tự.
- `COMPLETED` chỉ được trả khi model dùng ít nhất một citation key hợp lệ; citation DTO do backend dựng từ chunk. Thiếu bằng chứng trả `NO_CONTEXT` mà không gọi chat model; provider/retrieval lỗi trả `503`, không dùng kiến thức model để bù nguồn.
- Startup tạo index timeline và TTL của `chats`; F08 dùng cùng repository để đọc lịch sử.

### Vận hành F08

- `CHAT_RETENTION_DAYS` là số ngày giữ chat và feedback, mặc định 90. Khi startup, chat cũ chưa có `expires_at` được backfill từ `created_at`; MongoDB TTL xóa bất đồng bộ. Thay đổi giá trị chỉ áp dụng trực tiếp cho chat mới; muốn đổi hạn hàng loạt cho dữ liệu cũ phải dùng migration được duyệt riêng.
- `GET /chats` chỉ trả lịch sử của chính tài khoản đăng nhập, kể cả Admin; tham số `user_id` bị từ chối 403 và chi tiết chat của người khác trả 404. Lượt xem lịch sử cá nhân của Admin được ghi audit không chứa question/answer. Khi đọc, kiểm tra lại mọi nguồn bằng ACL/trạng thái hiện tại; nếu mất quyền hoặc không tái dựng đủ nguồn, giữ câu hỏi nhưng ẩn câu trả lời và nguồn ngoài quyền.
- `POST /feedback` là upsert idempotent theo `chat_id + user_id`; unique index và retry duplicate-key chống race. Admin không được phản hồi thay User. Feedback chỉ dùng cho đo lường thủ công, không được đưa thẳng vào prompt hoặc fine-tune.
- `GET /admin/metrics` chỉ trả count tài liệu chưa soft-delete, user, query và hai loại feedback; không trả nội dung câu hỏi, câu trả lời hoặc tài liệu. Demo 1 không có API xóa lịch sử thủ công.

### Chuẩn hóa bảng F04

- Pipeline giữ Camelot làm extractor PDF và chạy `TableNormalizer` ngay sau extraction. `document_contents.rows` là raw/debug; `headers` và `normalized_rows` là canonical semantic source.
- Tài liệu cũ có raw table trong `document_contents` có thể dùng re-index từ `CONTENT`; worker ghi lại normalized canonical content bằng lease guard trước khi tạo chunk. Nếu bản cũ đã mất raw row/provenance thì dùng re-extract từ tệp gốc.
- Bảng record tạo một chunk cho mỗi data row, không overlap giữa các row. Chunk/search provenance có `table_id`, `source_row_ids`, page và source element ID.
- PDF.js hiện có word coordinates trong extractor nhưng word trong bbox bảng bị loại trước khi tạo element; bridge Camelot chỉ xuất bbox toàn bảng và `table.data`, không xuất cell boundary/word bbox/span. Vì vậy repair PDF hiện dùng span thật khi có (DOCX/XLSX), còn PDF chỉ suy luận group row và repair 13-digit ID khi header/schema đủ chắc chắn; trường hợp khác được đánh dấu `needs_review`.

## 3. Quy trình một feature

1. Kiểm tra branch và working tree.
2. Đọc đặc tả và xác nhận dependency đã `DONE`.
3. Triển khai đúng phạm vi.
4. Chạy lint/typecheck/test/integration/build.
5. Review `git diff` bằng prompt độc lập.
6. Sửa finding hợp lệ và chạy lại kiểm tra.
7. Cập nhật `docs/CURRENT_STATE.md`, `docs/CODEBASE_MAP.md`, OpenAPI/Data Model nếu cần.
8. Người dùng quyết định commit/merge.

## 4. Những điều không được tự quyết

- Thay stack hoặc thêm database/queue mới.
- Mở đăng ký công khai.
- Bỏ qua lọc quyền trong search/RAG.
- Tự coi relation AI gợi ý là chính thức.
- Chấp nhận `.doc`/`.xls` trực tiếp mà không cập nhật scope và parser.

## 5. Khi gặp mâu thuẫn

Ghi vào phần Blocker của `docs/CURRENT_STATE.md`, nêu file và yêu cầu mâu thuẫn, sau đó dừng phần bị ảnh hưởng. Không âm thầm chọn một phương án.
# Re-extract dữ liệu pipeline cũ

Sau khi triển khai parser PDF `4.2.0-ocr-media` và DOCX `2.3.0-ocr-media`, tài liệu cũ không tự có ảnh/OCR. Admin gọi `POST /api/v1/documents/{documentId}/process/reextract`; worker đọc lại tệp gốc, dựng cấu trúc và media reference, chạy OCR khi được bật, ghi đè `document_contents`, rồi tái tạo toàn bộ chunk/embedding. Re-index từ `CONTENT` không sửa được cấu trúc đã flatten và không bổ sung được media/OCR. Biến cấu hình chunk là `CHUNK_SIZE_WORDS` và `CHUNK_OVERLAP_WORDS`; tên `*_TOKENS` cũ vẫn được đọc làm fallback migration.
# Bàn giao F03.3 — DocumentAudio legacy (được thay thế bởi giọng đọc trình duyệt)

- Khởi động API bình thường để tạo unique index `document_audio_document_unique`. Không cần dependency mới hoặc backfill Audio; share cũ mặc định không có quyền nghe/tải Audio. `allow_original_view` thiếu ở link cũ kế thừa allow_download.
- Bật `TTS_ENABLED=true` và cấu hình ElevenLabs server-side hiện có khi muốn tạo Audio. READY vẫn nghe được khi tắt TTS vì playback chỉ dùng MongoDB/private storage. Không đặt key vào NEXT_PUBLIC.
- Cấu hình mới trong `.env.example`: `DOCUMENT_AUDIO_MAX_SECTIONS`, `DOCUMENT_AUDIO_MAX_BYTES`, `DOCUMENT_AUDIO_LEASE_MS`; lease phải lớn hơn ELEVENLABS_TIMEOUT_MS và đủ cho một thao tác provider/storage. Giới hạn section tính cả title và hàng bảng. Private local storage phải nằm trên volume bền vững; nếu dùng Google Drive thì tiếp tục dùng driver hiện có.
- Admin mở tài liệu READY → tab Âm thanh → chọn giọng → Tạo phiên bản âm thanh. POST trả 202, UI poll status. Sẵn sàng rồi mới bật “Nghe phiên bản âm thanh” trong modal chia sẻ; tùy chọn tải Audio độc lập, tải theo từng phần của playlist.
- Tạo lại dùng cùng endpoint với regenerate=true. Retry FAILED dùng POST; khi process/API restart làm gián đoạn job, đợi lease hết hạn rồi retry. Không tự resume/call provider sau restart. File phần cũ được dọn khi retry/regenerate/delete; xóa document chờ Audio cleanup và từ chối nếu Audio đang xử lý.
- Public xem PDF/Office rendition qua `/original` với grant xem bản gốc riêng; LibreOffice vẫn là điều kiện vận hành Office preview. Cấp quyền xem gửi bytes PDF cho trình duyệt; download grant điều khiển endpoint/nút tải riêng, không phải DRM.
- Chưa chạy nghiệm thu bằng ElevenLabs/Atlas/storage thật. Browser runtime không có phiên khả dụng nên chưa xác nhận responsive/nghe thực tế trên desktop/tablet/mobile. Timing dùng alignment, không đo thời lượng container file bằng decoder; nếu cần timing từng từ/độ chính xác media tuyệt đối thì bổ sung sau.
- MongoDB và object storage không có transaction chung: process chết đúng giữa save file và save manifest có thể để file orphan không có storage key trong record; cần đối soát storage khi vận hành dài hạn. Generation fencing vẫn chặn worker cũ xuất bản record.

## Tạo Audio Version bằng ElevenLabs hoặc Piper
Bật ELEVENLABS_TTS_ENABLED=true và cấu hình ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL; thêm giọng qua ELEVENLABS_VOICES dạng Tên|id,Tên|id. TTS_ENABLED chỉ bật Piper và có thể chạy đồng thời. Restart API sau khi đổi môi trường. Admin chọn giọng có nhãn ElevenLabs/Piper trong tab Âm thanh rồi tạo hoặc tạo lại. ElevenLabs gửi nội dung canonical ra dịch vụ và dùng hạn mức tài khoản; key không đưa ra client. Không tự fallback. Cấu hình local đã bật ElevenLabs với key/voice có sẵn. Voice ID API có namespace piper__ hoặc elevenlabs__; file cũ vẫn nghe được.

## Audio history và giao diện — ADR-030
Deploy Web/API/contracts đồng bộ. Tab Âm thanh chọn bản đã lưu để nghe; Tạo lại giữ bản cũ, Xóa âm thanh chỉ xóa bản đang chọn. Bản READY mới nhất được dùng cho share; bản cũ đúng nguồn vẫn nghe được khi tạo bản mới thất bại/đang chạy. ADMIN xóa riêng bằng DELETE documents/{documentId}/audio/{audioId}; endpoint DELETE gốc xóa tất cả. DOCUMENT_AUDIO_MAX_VERSIONS mặc định 10, có thể cấu hình và restart API. Khi đầy, trả 409 yêu cầu xóa bản không cần dùng, không tự loại bản cũ. Nếu xóa storage lỗi, retry cùng ID hoặc xóa tất cả để hoàn tất cleanup. Lịch sử cũ chỉ nghe sau ACL, public không chọn lịch sử. Mongo không cần đổi index/migration; retained_versions là trường optional.

## Xử lý lỗi tạo âm thanh ElevenLabs
Nếu trạng thái FAILED báo hết hạn mức: mở tài khoản ElevenLabs tương ứng key đang cấu hình, kiểm tra credit còn lại và giới hạn usage của API key. Cần phục hồi hạn mức hợp lệ hoặc cấu hình key có quyền Text to Speech và đủ hạn mức; restart API nếu đổi key rồi bấm Thử lại. Không sửa model/voice chỉ vì nhận quota_exceeded. API có thể trả HTTP 401 cho quota; phải đọc mã detail.status, không kết luận mọi 401 là key sai. Adapter chỉ ánh xạ mã allowlist sang thông báo cố định, không lưu/log upstream message. Bản READY cũ vẫn được giữ và phát; không tự retry job FAILED. Lời gọi thử local ngày 2026-10-06 nhận 401 quota_exceeded, chưa tạo file thật thành công.

Cập nhật chẩn đoán credit: quota_exceeded nghĩa hạn mức khả dụng không đủ cho yêu cầu, không đồng nghĩa balance bằng 0. Lời gọi local với key trong .env ngày 2026-10-06 được ElevenLabs báo quota 10000, remaining 8, required 9; endpoint thường và timestamps giống nhau. Khi dashboard cho số khác, kiểm tra đúng tài khoản/workspace/key và xem % là used hay remaining. Thông báo mới chỉ trích xuất remaining/required là số nguyên an toàn từ mẫu quota; không đưa raw response vào metadata/log. Job FAILED cũ giữ thông báo lúc thất bại; bấm Thử lại sau khi xử lý hạn mức để nạp thông báo hiện tại.
## F04 — Vận hành file lớn và worker nền (2026-11-10)

- Restart API để nạp worker và cấu hình mới. Không cần dependency hay migration bắt buộc; field tùy chọn tương thích dữ liệu cũ. Không tự reset trạng thái tất cả tài liệu hoặc gọi reextract hàng loạt.
- `PROCESSING_CONCURRENCY=1`: giới hạn số file chạy đồng thời trong một API process, tránh quá tải RAM/Ollama. Tăng sau khi đo tài nguyên thực tế. `PROCESSING_EMBEDDING_BATCH_SIZE=32`: số đoạn tối đa/request; giảm nếu model hoặc RAM không chịu được. Không tăng giới hạn upload trong thay đổi này.
- `PROCESSING_SWEEP_INTERVAL_MS=15000`: quét backlog Mongo và recover lease đã hết hạn; `PROCESSING_STALE_MINUTES` hiện có là khoảng lease, heartbeat gia hạn mỗi 1/3 khoảng này. JWT TTL không giới hạn thời gian xử lý file.
- `PROCESSING_MAX_RECOVERIES=3`: số lần tự phục hồi sau lease hết hạn; vượt ngưỡng ghi `PROCESSING_RECOVERY_EXHAUSTED`, Admin kiểm tra host/storage/provider rồi bấm xử lý lại. 0 nghĩa không tự phục hồi. Lỗi provider/parser thường vẫn FAILED, không tự retry vô hạn. Các file đã FAILED/PROCESSING_STALE từ bản cũ cần Admin retry một lần.
- `PDF_TABLE_EXTRACTION_TIMEOUT_MS=60000`: giới hạn một lần gọi helper Camelot; timeout dùng layout parser hiện có. OCR vẫn theo cấu hình riêng. Checkpoint extraction lưu sau khi bóc tách xong toàn tài liệu; nếu bị tắt giữa extraction thì phải bóc tách lại. Embedding checkpoint theo từng batch, tái dùng chỉ khi hash/model/dimensions hợp lệ.
- Host API, MongoDB và private storage phải bền vững/hoạt động. Máy chủ sleep/tắt thì Node không thể tiếp tục chạy; tác vụ chờ khi host sống lại và lease hết hạn để được recover. Dùng host chạy liên tục cho file lớn. Không tự đổi gói hosting hoặc triển khai trong lượt này. Cần đo thời gian/RAM trên file lớn thật; chưa có số liệu tốc độ trước/sau để cam kết hệ số tăng tốc.
- Upload có byte progress riêng; sau 100% byte có thể còn chờ server lưu tệp. Danh sách và chi tiết Admin hiển thị processing percent theo stage cùng đơn vị thật; đây là estimate công việc, không phải ETA. Sau nhận tệp có thể rời trang/đăng xuất, không giữ trình duyệt để duy trì job.
- Tab Nội dung Admin/User của PDF/DOC/DOCX hiển thị trang giấy liên tục theo nguồn, bỏ nhóm Mục/mục lục do UI tạo; giữ định dạng trích xuất có giới hạn responsive, hiển thị thêm từng 8 trang. Tìm kiếm mở mọi trang hoặc tới trang chứa ID nguồn/alias để giữ navigation. XLS/XLSX giữ chọn sheet; UI public không bật chế độ này. Build/restart frontend để nhận giao diện mới; tài liệu READY cũ dùng ngay định dạng đang lưu, không cần reprocess/reindex hoặc tạo revision. Nếu parser/OCR chưa lưu căn lề/cỡ chữ, viewer dùng kiểu đọc mặc định, không thể khôi phục bố cục chưa có trong canonical.
## OCR CPU/GPU — 2026-11-10

- Restart API để áp dụng pipeline và `.env` OCR mới. Không restart/đổi cấu hình toàn hệ thống Ollama hoặc tải thêm model. Model giữ `qwen3.5:4b` theo cấu hình local có sẵn.
- Local: `OCR_PREFETCH_PAGES=2`, `OCR_MAX_CONCURRENT_REQUESTS=1`, `OCR_CONTEXT_LENGTH=4096`, `OCR_NUM_THREADS=6`, `OCR_GPU_LAYERS=-1`, `OCR_KEEP_ALIVE_SECONDS=300`. `.env.example` để context=0, threads=0 (kế thừa/tự chọn) cho các host khác; GPU=-1 là bỏ override, không phải tắt GPU. `num_gpu` chỉ gửi khi giá trị không âm, 0 ép CPU. Các thiết lập chỉ đi vào request OCR, không đổi RAG/Summary.
- CPU dựng/nén JPEG bằng native async encoder; prefetch chồng chuẩn bị trang sau lên inference trang trước. Ollama tự quyết định CPU/GPU offload. Shared provider semaphore giới hạn toàn process, không phải mỗi file. Chỉ tăng OCR concurrency sau khi đo VRAM/RAM và Ollama có khả năng phục vụ parallel; không tự chỉnh `OLLAMA_NUM_PARALLEL` toàn máy.
- Giữ giới hạn trang/ảnh và độ phân giải JPEG hiện có. Không đổi OCR prompt, không viết lại/chỉnh nghĩa nội dung. Context nhỏ có thể không đủ cho trang dày: `done_reason=length` bị từ chối để không lưu text thiếu; tăng OCR_CONTEXT_LENGTH rồi xử lý lại nếu gặp trường hợp này.
- Đã thử local với ảnh chữ tổng hợp tự tạo, không gửi nội dung doanh nghiệp: lượt đầu khoảng 17,9s gồm nạp model, các lượt nóng khoảng 1,1–1,8s. Đây không phải đo trước/sau cùng trạng thái. PDF scan tổng hợp 2 trang JPEG đi qua extractor/Ollama thật nhận đúng marker 2/2 trang, các lượt khoảng 3,9–9,3s (gồm renderer/import và bước helper). `ollama ps` báo 50% CPU/50% GPU, context4096; nvidia-smi khoảng2621MiB VRAM. Không coi đây là benchmark cho file lớn thực tế.
- Script thử cục bộ ở `tmp/ocr-runtime-smoke.cjs` (ignored, không cần deploy); đọc cấu hình local, tạo ảnh/PDF thử và chỉ in số liệu/marker đúng-sai, không log text hoặc secret. Bộ render OCR dùng PDF.js hiện có mở lazy một lần/file, đóng sau drain; tránh lỗi legacy JPEG `Image is not defined`.
## Bật OpenAI hiểu ngữ cảnh, Ollama trả lời — 2026-11-30

Trong `.env` ở thư mục gốc (chỉ backend), cấu hình:

```dotenv
RAG_SEMANTIC_PLANNER_ENABLED=true
RAG_PLANNER_PROVIDER=auto
OPENAI_API_KEY=
OPENAI_PLANNER_MODEL=gpt-6-luna
OPENAI_PLANNER_TIMEOUT_MS=10000
OPENAI_PLANNER_MAX_OUTPUT_TOKENS=1024
```

Dán key sau dấu `=` của OPENAI_API_KEY bằng editor trên máy, không gửi key trong chat. Local đã thêm các mục còn thiếu; không ghi đè key/cấu hình có sẵn. Khởi động lại backend sau chỉnh `.env`; chạy bản dist thì build API trước. Frontend không cần key. Model phải khả dụng với tài khoản và hỗ trợ Responses API, JSON mode, reasoning low. Nếu tài khoản báo model unavailable thì đổi model phù hợp; không tự thay model hay đoán hạn mức. API có thể phát sinh phí. Blank key ở auto tiếp tục Ollama; `RAG_PLANNER_PROVIDER=ollama` quay về hoàn toàn local.

OpenAI chỉ nhận câu hỏi/lịch sử câu hỏi, trạng thái và tên/mã tài liệu đã lọc quyền. Không nhận chunk hoặc câu trả lời cũ. Những tham chiếu như “ý thứ hai trong câu trả lời” có thể phải làm rõ khi không còn câu trả lời cũ ở remote planner. `store:false` không đồng nghĩa zero retention.

Chạy `npm run benchmark:planner -- both` tại root để đo cùng câu giả lập, không khởi động server hoặc truy cập MongoDB. Có thể dùng `ollama` hay `openai` thay both. Xem JSON trong `tmp/planner-benchmark/`; không có key thì ghi not_run. Đo này chỉ bao gồm diễn giải, không bao gồm retrieval/sinh câu trả lời. Kiểm thử toàn luồng trên UI cần so sánh nhiều câu tương đương bằng `rag_timing`: `planner_provider`, `planner_model`, `planner_openai_request_ms`, `interpretation_ms`, `model_ms`, `total_ms`. Shortcut không có planner_provider vì không gọi model. Tổng thời gian vẫn phụ thuộc Ollama CPU/GPU, độ dài ngữ cảnh và câu trả lời; không bảo đảm dưới 10 giây.
## OpenAI sinh toàn bộ câu trả lời và tóm tắt — 2026-11-30

Phần này mở rộng hướng dẫn planner-only bên trên theo ADR-043. Local đã giữ nguyên key và bật:

```dotenv
RAG_LLM_PROVIDER=openai
RAG_PLANNER_PROVIDER=openai
AI_SUMMARY_PROVIDER=openai
OPENAI_CHAT_MODEL=gpt-6-luna
OPENAI_CHAT_TIMEOUT_MS=45000
OPENAI_CHAT_MAX_OUTPUT_TOKENS=2048
OPENAI_TOOL_REASONING_EFFORT=none
```

Giữ `OPENAI_API_KEY` private trong `.env` backend. `OPENAI_PLANNER_MODEL`, timeout và budget của planner vẫn độc lập. Example mặc định vẫn Ollama để clone repo không tự phát sinh API traffic. Text/JSON cần model hỗ trợ Responses reasoning low; function tools cần Chat Completions và effort đã chọn (gpt-6-luna dùng none, đã kiểm tra thật).

Khởi động lại backend để áp dụng. Nếu đang dùng `npm run dev`, dừng rồi chạy lại cả lệnh này: launcher nạp `.env` và truyền env cho tiến trình con, watcher reload source có thể tiếp tục dùng giá trị cũ. Nếu chạy dist, `npm run build --workspace @document-rag/api` trước khi chạy lại server. Bản dist API của lượt này đã build. Kiểm tra `server_started.llm_provider=openai`, `planner_provider=openai`, `summary_provider=openai`; `rag_timing` có `llm_provider=openai`, `llm_model` và các số đo `openai_*` khi có gọi API. Mở Hỏi mới hoặc hỏi “tóm tắt lại” để đo request mới thay vì dùng tác vụ/câu trả lời đã có trong lịch sử.

Embedding và chỉ mục hiện tại giữ nguyên, không cần reindex; vẫn cần Ollama cho embedding khi upload/search. OCR/TTS giữ provider cũ. Chunk/ngữ cảnh và lịch sử hợp lệ sẽ gửi OpenAI; không gửi credential hay file gốc; store:false không là zero retention. Không tự sinh lại lịch sử/ai_summary cũ chỉ vì đổi model. Quay lại local bằng cả ba cờ `RAG_LLM_PROVIDER=ollama`, `RAG_PLANNER_PROVIDER=ollama`, `AI_SUMMARY_PROVIDER=ollama` rồi khởi động lại.

Đã gọi thật API bằng dữ liệu giả lập, không đọc MongoDB/tài liệu doanh nghiệp: Responses sinh câu trả lời JSON đạt trong 7.307 ms (298 output tokens) và lượt sau 2.534 ms (140 output tokens); tool call 4.003 ms và nhận kết quả tool 4.828 ms. Đây là các mẫu nhỏ khác độ dài output, không phải so sánh latency toàn RAG trên cùng tài liệu production. Báo cáo `tmp/openai-generation-live.json`. Planner riêng cũng đạt khoảng 5.058 ms trong `tmp/planner-benchmark/1796056450641.json`. Tổng latency phụ thuộc độ dài/các bước, không bảo đảm mọi câu dưới 10 giây.

Đã kiểm tra tiếp đúng RagService (nhận diện selected-document summary, dựng prompt, gọi API, kiểm tra và lưu citation) với repository giả lập: tổng 2.444 ms, input 675/output 123 tokens, COMPLETED và một citation hợp lệ. Báo cáo `tmp/openai-rag-live.json`; có thể chạy lại `node tmp/validate-openai-rag.cjs` khi helper local còn tồn tại, sẽ phát sinh API usage. Không gọi MongoDB hoặc lấy nội dung doanh nghiệp; thời gian thực tế còn phụ thuộc database và tài liệu được chọn.
## Tải bản mới và lịch sử tệp — 2026-12-02

Admin vào Kho tài liệu → mở tài liệu → **Phiên bản tài liệu**. Nhập nhãn mới (ví dụ2.0), chọn PDF/DOC/DOCX/XLS/XLSX và bấm tải lên. ID/mã/metadata/quyền/quan hệ/link hiện có không đổi; bản mới đi qua PENDING → PROCESSING → READY. Trong lúc đó không hỏi đáp/search bản chưa lập chỉ mục. Worker nền có thể khôi phục enqueue từ backlog nếu queue tạm lỗi. UI không cho thay tiếp khi đang xử lý; lỗi409 cần tải lại trang rồi kiểm tra bản hiện tại trước gửi lại.

Trong dialog, lịch sử hiển thị current trước, các bản cũ sau. Chỉ Admin tải được historical originals, kể cả tệp cũ khi bản mới chưa READY. Đây là lưu tệp gốc, không phải snapshot toàn bộ chỉnh sửa text/AI/audio. Muốn quay về nội dung cũ, tải file lịch sử rồi upload dưới nhãn mới; không có thao tác restore tự động. Các link chia sẻ hiện có theo tài liệu hiện tại khi READY, không cấp quyền xem lịch sử. Lưu nhiều bản làm tăng dung lượng storage. Xóa tài liệu xóa cả current/archive; storage lỗi giữ tombstone/keys để retry.

Không thêm dependency, biến môi trường, collection hoặc migration. Deploy API/frontend/contracts cùng bản; khởi động lại backend nếu dùng dist. Dữ liệu cũ coi file_revision=0. Không tự thay phiên bản hay xử lý lại tài liệu doanh nghiệp trong lượt triển khai này. RAG đã chặn history/source của file cũ; lịch sử câu trả lời cũ có thông báo hỏi lại.

Tóm tắt dài đã dùng candidate trải theo chunk_count: đầu/giữa/cuối (đầu/cuối khi chỉ có2slot), vẫn giới hạn ngân sách hiện có; chưa phải tóm tắt phân cấp toàn văn. Không thêm API call để thực hiện lấy mẫu. Các số đo chất lượng trên model/tài liệu doanh nghiệp thật vẫn cần bộ đánh giá riêng, không suy ra từ regression giả lập.
## Nội dung cuộn liên tục — 2026-12-02

Ở trang chi tiết User/Admin, chọn Nội dung để đọc bản chữ đã xử lý từ đầu đến cuối, không cần chọn “Xem nội dung trích xuất” hoặc bấm Xem tiếp. Bản đọc giữ đoạn, tiêu đề, bảng, ảnh và liên kết đã gắn. Dùng ô Tìm trong tài liệu, chọn khớp tương đối/tuyệt đối rồi Tìm kiếm: highlight hiện trực tiếp, Trước/Sau chuyển giữa các vị trí; Xóa chỉ bỏ bộ lọc/tô sáng. Tab Bản gốc dùng khi cần hình thức của tệp PDF/Office. XLS/XLSX vẫn chọn sheet như trước.

Thay đổi frontend, không cần cài thư viện, migration hoặc xử lý lại file. Restart/build frontend khi triển khai. Không thay text/chunk/embedding hoặc API/quyền. Nội dung hiển thị phụ thuộc kết quả trích xuất/OCR hiện có; không lấy PDF gốc để thay thế khi văn bản thiếu. Các endpoint rendition/source-reading cũ còn nguyên, nhưng không còn là mặc định của tab Nội dung.

Bổ sung 2026-12-03: đoạn văn trong Nội dung nối các xuống dòng mềm của nguồn, giữ dòng trống/ngắt đoạn và các vùng danh sách/bảng/chữ ký nhận diện được. Chữ tự xuống dòng theo màn hình, không kéo tràn ngang. Áp dụng ngay khi tải lại frontend, không cần upload hay lập chỉ mục lại; nguồn/canonical và Bản gốc không thay đổi. Nếu parser đã tách từng dòng thành block độc lập và không giữ geometry đáng tin cậy, không tự gộp vì có thể làm sai các đoạn/vùng ký.
## Nghiệm thu RAG và quản trị — 2026-12-06

- `npm run test:rag-eval` chạy150ca mock, không gọi model. `npm run test:rag-live` chạy60ca opt-in dùng RAG_LLM_PROVIDER/RAG_PLANNER_PROVIDER và model/key trong cấu hình hiện hành; có thể dùng quota API. Không in key hoặc dùng dữ liệu Atlas. Report `tmp/rag-evaluation/real-model-60.json`, có latency/model calls/status/source/fact checks và limitations; đây không phải benchmark retrieval Atlas hay tải đồng thời. Không chạy live trong CI thông thường nếu chưa cấu hình quota.
- Deploy API/frontend cùng phiên bản, restart API để tạo3index audit (cần quyền createIndex trên audit_logs như các collection hiện có). Không migration/backfill/xóa dữ liệu. Admin vào /admin/audit-logs; không có metadata nhạy cảm hoặc chức năng export/sửa/xóa. Action filter dùng mã chính xác hiển thị dưới mỗi hàng.
- USER vào Tài liệu đã gửi, bản REJECTED chọn Sửa và gửi lại, có thể giữ hoặc thay tệp. Bản quay về chờ duyệt trên cùng ID/v1; history giữ lý do cũ.409 thì tải lại danh sách, không gửi lại POST tự động. Tệp cũ giữ trong file_versions; storage cần dung lượng cho archive. Không tự enqueue hoặc xử lý lại kho. Các ghi chú cũ “chưa có resubmit” được thay bằng ADR-057.
## Gợi ý câu hỏi theo tài liệu — ADR-059, 2026-12-06

Build/restart API và frontend cùng phiên bản. Không migration hoặc reindex. DOCUMENT_QUESTIONS_CACHE_TTL_MS=3600000(max86400000), DOCUMENT_QUESTIONS_CACHE_MAX_ENTRIES=100(max1000), DOCUMENT_QUESTIONS_MAX_CONCURRENT=1(max8); biến thiếu dùng default, .env local không sửa/key không in. Provider/model, token/context budget, samplingTopK, timeout và account rate lấy cấu hình generation/RAG hiện có. Khi dùng OpenAI, mở tab Hỏi đáp có thể gọi API để tạo gợi ý; model/nguồn cũ được reuse cache RAM, restart xóa cache.

Gợi ý không chặn nhập câu hỏi, bấm vào chỉ điền composer. Lỗi503/429 có retry thủ công; không gọi lại vòng lặp. Cache lỗi không lưu, nguồn chưa READY/ngoài quyền trả404. Source/version/ACL thay đổi kiểm tra lại server; mở lại tab để lấy phiên bản mới. Dùng chunk đại diện, không cam kết bao phủ toàn bộ tài liệu dài. Mặc định một job gợi ý, nên giữ thấp trên VPS CPU.

`npm run test:document-questions-live` gọi model thật với nguồn giả định, có thể dùng quota API; không thuộc test/unit/integration mặc định. Report tmp/rag-evaluation/document-questions-live.json. Smoke lần này OpenAI gpt-6-luna tạo5 câu trong5204ms, cache hit sau đó không thêm model call; đây không phải cam kết thời gian tài liệu thật/VPS. `test:rag-live` giữ riêng60ca cũ bằng --runTestsByPath.
## Quan trọng: triển khai chính sách public-share mới — ADR-060, 2026-12-06

Build/deploy API và frontend cùng phiên bản, restart API. Không chạy migration hoặc script auto approve. **Mọi liên kết ngoài cũ sẽ ngừng hoạt động khi API mới chạy**, kể cả link do Admin tạo trước đó. Bản ghi/tệp không xóa. Admin mở Quản lý chia sẻ (tối đa200record mới nhất) hoặc tài liệu cụ thể → Chia sẻ → Người có liên kết → xem cảnh báo và tick xác nhận → Duyệt và tạo liên kết mới. Gửi URL mới cho người nhận qua kênh của đơn vị; agent không tự gửi hoặc tự phát hành bất kỳ link thật nào.

USER chỉ copy nội bộ. Admin list/status API có state APPROVAL_REQUIRED/approval_required; link bị chặn không có URL đểcopy, có thể thu hồi. Nguồn/ACL/phiên bản/updated_at/title thay đổi, khóa/hạ quyền/xóa Admin duyệt hoặc token_version đổi cũng đòi duyệt lại. Cập nhật settings của link còn hợp lệ giữ URL; linkexpired hoặc cần duyệt lại được xoay URL mới. Giữ expiry tùy chọn và quyền download/audio tách biệt như cũ; không bật original viewer.

Không có biến môi trường, dependency, index mới. Rollback API cũ có thể làm legacy link hoạt động trở lại vì API cũ không biết stamp; cần giữ bản hardening hoặc cô lập public endpoints nếu rollback, không chỉ rollback frontend.

## Đường dẫn kho tệp
Với cấu hình tương đối mặc định var/private-files, khi không thấy tệp, API thử thêm thư mục tương ứng ở gốc dự án hoặc apps/api. Không tự di chuyển tệp. Khi triển khai nên đặt STORAGE_LOCAL_ROOT tuyệt đối trỏ đến kho đang dùng.

## Đối chiếu bản gốc trước khi khôi phục Lam Hải

- Với từng tài liệu, ghi HTTP preview/download bằng tài khoản hợp lệ. Tra journal theo request ID và đối chiếu bản phát hành đang chạy. HTTP 409 trên bản cũ có thể do revision bản đọc, 503 có thể do storage hoặc chuyển đổi. Kiểm tra file PDF và DOCX hoạt động làm đối chứng.
- Đối chiếu mã, ID, phiên bản, checksum và khóa lưu của phiên bản hiện tại với đúng bản trong thư mục phục hồi và bộ gốc. Chỉ đọc trường cấu hình storage cần thiết. Kiểm tra quyền đọc file bằng tài khoản service, kiểm tra LibreOffice bằng cùng tài khoản và dùng thư mục tạm riêng.
- Nếu xác nhận file thiếu, sao lưu metadata và mọi file liên quan ra thư mục có quyền hạn chế. Chỉ phục hồi khi tệp khớp SHA-256 của đúng phiên bản được ghi nhận và đường đích còn trống. Giữ nguyên owner/mode theo mẫu file đang hoạt động. Kiểm tra dung lượng, hash, tải xuống và preview sau khi phục hồi. Nếu file hiện có hoặc hash khác, dừng phục hồi để đối chiếu phiên bản.
- Bản đọc đã lưu giữ nguyên sau khi sửa extractor. Để sửa một bảng đã lưu, so sánh kết quả trích xuất mới với bản hiện tại và giữ các chỉnh sửa thủ công. Đồng bộ bản đọc và chỉ mục qua quy trình xử lý tài liệu đã được phê duyệt.

### Giới hạn tệp và proxy sau đợt UI/UX 14

- UI lấy `max_bytes` từ `GET /api/v1/upload-limits` và hiển thị MiB. Direct upload, gửi duyệt, gửi lại và tải phiên bản dùng cùng `MAX_UPLOAD_BYTES`. 25 MiB = 26.214.400 byte.
- Khi quản trị viên áp dụng template Nginx, chạy `node deploy/linode/request-size.mjs /đường/dẫn/api.env` và dùng kết quả (byte) cho `REQUEST_SIZE`. Giá trị đó bao gồm multipart, đính kèm hỏi đáp và ảnh hồ sơ theo cấu hình. Với env mẫu kết quả là 27.262.976 byte. Backend vẫn kiểm giới hạn tệp thực tế. `client_body_timeout` là khoảng chờ giữa hai lần đọc. Client upload có timeout toàn yêu cầu 180 giây và nhắc kiểm tra danh sách trước khi gửi lại.
- Giữ mốc 25 MiB đến khi đo trên Linode với concurrency hiện hành. Đo RSS đỉnh của Node/Ollama/LibreOffice, bộ nhớ khả dụng, thời gian p95 OCR/index và dung lượng tạm khi có upload đồng thời, qua Nginx. Giới hạn byte đơn thuần không khống chế số trang scan hoặc số ô Excel. Chỉ chốt mức tăng khi còn dư tài nguyên trên cả hai luồng tải/gửi, với mẫu PDF scan, DOCX và XLSX riêng.
