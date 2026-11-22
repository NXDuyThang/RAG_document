# F05 — Liên kết tài liệu cấp 1

## 1. Mục tiêu

Cho phép Admin tạo liên kết có chủ đích từ tài liệu nội bộ tới một tài liệu nội bộ khác hoặc một tài liệu công khai trên Internet, và cho người dùng mở đích liên quan nếu được phép.

## 2. Phụ thuộc

F03. Dùng collection `document_relations`, quyền F02 và API relation trong OpenAPI.

## 3. Phạm vi

- `GET|POST /documents/{documentId}/relations`.
- `DELETE /document-relations/{relationId}`.
- Bốn loại: `REFERENCES`, `ATTACHMENT`, `REPLACES`, `RELATED`.
- Đích relation là đúng một trong `target_document_id` hoặc `target_url` HTTP(S); hệ thống không tải hay lập chỉ mục nội dung URL.
- Admin tạo/xóa; mọi User đã xác thực có thể đọc quan hệ mà cả hai đầu đều nằm trong quyền.
- Trang chi tiết hiển thị các nhóm “Tài liệu tham chiếu”, “Biểu mẫu/đính kèm”, “Thay thế” và “Liên quan”.
- Trong chế độ văn bản của trang chi tiết Admin, nút “Thêm liên kết” mở popup có chọn tài liệu nội bộ hoặc URL Internet, loại liên kết và ghi chú tùy chọn. Popup giữ focus bàn phím; đóng bằng nút đóng, Hủy, Escape hoặc nền ngoài. Khi đang lưu, khóa thao tác gửi/đóng để tránh gửi lặp; khi API lỗi, giữ dữ liệu và báo lỗi trong popup; khi thành công, đóng popup và tải lại danh sách liên kết.

Ngoài phạm vi: đánh dấu câu/đoạn/điều khoản, tự phát hiện trích dẫn, tự tạo liên kết chính thức, crawler nội dung URL hoặc đồng bộ API bên ngoài.

## 4. Ngữ nghĩa quan hệ

- `REFERENCES`: source có tham chiếu target; có hướng.
- `ATTACHMENT`: target là biểu mẫu/phụ lục/tệp đi kèm source; có hướng.
- `REPLACES`: source là bản mới thay thế target; có hướng.
- `RELATED`: quan hệ đối xứng; service chuẩn hóa thứ tự ID để chỉ lưu một bản ghi.

Không tự suy diễn quan hệ ngược cho ba loại có hướng. UI có thể hiển thị incoming và outgoing nhưng phải gắn nhãn rõ ràng.

`GET` nhận `direction=OUTGOING|INCOMING|BOTH` (mặc định `BOTH`); với `RELATED`, API hiển thị như quan hệ hai chiều dù storage chỉ có một cặp chuẩn hóa.

## 5. Validation

- Source và target khác nhau, tồn tại, chưa soft-delete và đang `READY` tại thời điểm tạo relation.
- Popup chỉ gợi ý tài liệu đích `READY`, khác tài liệu nguồn; khi submit phải tìm trong cùng tập hợp lệ, kể cả khi người dùng gõ tay. Nhãn tài liệu là tên kèm mã nếu có, không thêm khoảng trắng cuối khi mã rỗng/null; bỏ khoảng trắng đầu/cuối của giá trị nhập trước khi so khớp. Backend vẫn kiểm tra lại trạng thái và quyền tại thời điểm tạo.
- Khi mở lại ô tài liệu đích hoặc từ khóa, danh sách hiển thị đủ mục gợi ý để chọn trực tiếp giá trị thay thế. Khi gõ, danh sách lọc theo nội dung nhập. Loại liên kết có thể đổi trực tiếp trong danh sách một lựa chọn.
- Với đích ngoài: source phải tồn tại và `READY`; URL tối đa 2.000 ký tự, chỉ nhận `http`/`https`, và không được gửi đồng thời với `target_document_id`.
- `source + target + type` unique; với `RELATED`, cặp chuẩn hóa unique.
- Với đích ngoài, `source + target_url + type` unique; backend chuẩn hóa URL bằng bộ phân tích URL chuẩn trước khi lưu.
- Note được trim, tối đa 1.000 ký tự và không render HTML thô.
- `REPLACES` không được tạo chu trình; không cho một phiên bản cũ thay thế ngược bản mới trong cùng chuỗi.
- Admin phải đọc được cả hai tài liệu trước khi liên kết; role Admin vẫn được phép theo F02.
- Nếu target bị xóa, relation không xuất hiện với User và được cleanup/soft-delete theo chính sách Data Model.

## 6. Quyền và chống lộ dữ liệu

Luồng list relation:

1. Tải document được yêu cầu bằng filter quyền; không được phép thì trả 404.
2. Truy vấn relation incoming/outgoing theo `direction`.
3. Với target nội bộ, join/tải đầu document còn lại bằng chính `buildReadableDocumentFilter`.
4. Với target URL, chỉ trả URL đã lưu và không suy diễn metadata tài liệu nội bộ.
5. Chỉ dựng DTO target nội bộ sau khi cả source và target đều hợp lệ.

Không trả relation count, target ID, tiêu đề hoặc loại quan hệ nếu target ngoài quyền. Khi mở target, API detail kiểm tra quyền lại; không tin dữ liệu UI.

## 7. Audit

Ghi `DOCUMENT_RELATION_CREATED` và `DOCUMENT_RELATION_DELETED` với relation ID, source ID, target ID, loại, actor và request ID. Không ghi toàn bộ nội dung tài liệu.

## 8. Kiểm thử bắt buộc

- Tạo/xóa bốn loại quan hệ hợp lệ.
- Tạo/list/xóa relation URL HTTP(S), từ chối scheme khác, payload thiếu/có hai target và URL trùng.
- Source bằng target, target không tồn tại, document đã xóa và duplicate nhận lỗi đúng.
- `RELATED` A–B và B–A không tạo hai bản ghi.
- Phát hiện chu trình `REPLACES`.
- User thấy quan hệ khi có quyền cả hai đầu; không thấy khi target ngoài quyền.
- User thường tạo/xóa nhận 403; chưa đăng nhập nhận 401.
- UI điều hướng được từ quy trình sang biểu mẫu trong dataset.

## 9. Tiêu chí hoàn thành

- Không có trường page, paragraph, quote offset hoặc anchor trong model/API.
- 15 relation đã xác minh từ `data/demo/document_relations.csv` seed idempotent được ở F09.
- Mỗi relation trên UI có loại, nhãn đích và hành động mở; URL ngoài mở tab mới với `noopener noreferrer`, target nội bộ không có broken link sau soft-delete.
