# Mô tả luồng xử lý tài liệu PDF

## 1. Mục tiêu

Hệ thống quản lý tài liệu cần xử lý file PDF theo hướng **giữ lại cấu trúc tài liệu**, thay vì chỉ trích xuất toàn bộ nội dung thành plain text.

Mục tiêu của luồng xử lý mới:

- Nhận diện được đoạn văn.
- Nhận diện được tiêu đề.
- Nhận diện được bảng.
- Giữ đúng thứ tự xuất hiện của các thành phần trong tài liệu.
- Giữ thông tin trang và vị trí của từng thành phần.
- Cho phép frontend dựng lại tài liệu ở chế độ **"Xem văn bản có liên kết"**.
- Cho phép tạo liên kết giữa các tài liệu dựa trên mã tài liệu.
- Vẫn sử dụng nội dung tài liệu cho RAG.
- Không sử dụng các chunk embedding để dựng lại giao diện tài liệu.
- Structured Document dùng cho hiển thị và dữ liệu chunk/vector dùng cho RAG phải được xử lý riêng.

---

# 2. Công nghệ sử dụng

## 2.1. PyMuPDF

Python package:

```bash
pip install pymupdf
```

Import:

```python
import fitz
```

PyMuPDF được sử dụng làm parser chính cho PDF có lớp text.

Nhiệm vụ:

- Mở PDF.
- Lấy số trang.
- Lấy kích thước trang.
- Trích xuất text.
- Trích xuất text block.
- Lấy bounding box `bbox` của text.
- Lấy thứ tự và vị trí của nội dung trên trang.
- Có thể hỗ trợ phát hiện hình ảnh.
- Kiểm tra sơ bộ PDF có text hay là PDF scan.

Phương thức chính:

```python
doc = fitz.open(file_path)
```

Lấy text:

```python
page.get_text()
```

Lấy các block:

```python
page.get_text("blocks")
```

Mỗi block có dạng gần như:

```python
(
    x0,
    y0,
    x1,
    y1,
    text,
    block_no,
    block_type
)
```

Trong đó:

```text
x0, y0
```

là tọa độ góc trên bên trái.

```text
x1, y1
```

là tọa độ góc dưới bên phải.

Tọa độ này được gọi là:

```text
Bounding Box - bbox
```

và phải được giữ lại để phục vụ:

- xác định thứ tự tài liệu;
- loại text nằm trong bảng;
- highlight nguồn;
- mở tài liệu tại đúng vị trí;
- phục vụ liên kết giữa kết quả RAG và tài liệu gốc.

---

# 3. pdfplumber

Cài đặt:

```bash
pip install pdfplumber
```

Import:

```python
import pdfplumber
```

pdfplumber được sử dụng chủ yếu để **phát hiện và trích xuất bảng**.

Không sử dụng pdfplumber để thay thế hoàn toàn PyMuPDF.

Phân chia trách nhiệm:

```text
PyMuPDF
    ↓
Text
Paragraph
Position
Bounding box
Page information

pdfplumber
    ↓
Table
Rows
Cells
Table bounding box
```

Phương thức phát hiện bảng:

```python
page.find_tables()
```

Lấy dữ liệu:

```python
table.extract()
```

Lấy vùng bảng:

```python
table.bbox
```

Ví dụ kết quả:

```json
{
  "type": "table",
  "bbox": [50, 250, 550, 500],
  "rows": [
    [
      "STT",
      "Tên hồ sơ",
      "Nơi lưu"
    ],
    [
      "1",
      "Sổ công văn đến",
      "Phòng TC-HC"
    ]
  ]
}
```

---

# 6. Luồng xử lý PDF tổng thể

```text
PDF Upload
    ↓
Validate PDF
    ↓
PyMuPDF mở file
    ↓
Kiểm tra loại PDF
    ↓
┌────────────────────┐
│                    │
PDF có text       PDF scan
│                    │
↓                    ↓
Xử lý hiện tại      OCR pipeline
                     xử lý sau
```

Trong giai đoạn hiện tại ưu tiên xử lý:

```text
Digital PDF / Text-based PDF
```

PDF scan sẽ được xử lý sau bằng:

```text
OCR
+
Layout Recognition
+
Table Recognition
```

---

# 7. Luồng xử lý PDF có text

```text
PDF
 ↓
PyMuPDF
 ↓
Extract page information
 ↓
Extract text blocks + bbox
 ↓
pdfplumber
 ↓
Detect tables + bbox
 ↓
Loại text nằm trong table
 ↓
Classify text
 ↓
Paragraph / Heading
 ↓
Merge:
Paragraph + Heading + Table
 ↓
Sort theo vị trí
 ↓
Structured Document
```

---

# 8. Bước 1 - Kiểm tra PDF scan

Có thể kiểm tra một số trang đầu:

```python
def is_scanned_pdf(doc):
    text = ""

    pages_to_check = min(3, len(doc))

    for i in range(pages_to_check):
        text += doc[i].get_text().strip()

    return len(text) < 50
```

Nếu:

```python
is_scanned_pdf(doc) == True
```

thì không tiếp tục pipeline PDF text.

Trả về:

```json
{
  "status": "OCR_REQUIRED"
}
```

OCR sẽ được bổ sung sau.

---

# 9. Bước 2 - Extract bảng trước

Bảng phải được phát hiện trước khi xử lý text để tránh trường hợp nội dung trong bảng bị xử lý thành paragraph.

Ví dụ:

```python
def extract_tables(file_path):
    result = {}

    with pdfplumber.open(file_path) as pdf:

        for page_index, page in enumerate(pdf.pages):

            page_tables = []

            tables = page.find_tables()

            for table_index, table in enumerate(tables):

                page_tables.append({
                    "type": "table",
                    "tableIndex": table_index,
                    "bbox": list(table.bbox),
                    "rows": table.extract()
                })

            result[page_index] = page_tables

    return result
```

---

# 10. Bước 3 - Extract text block

Sử dụng:

```python
page.get_text("blocks")
```

Ví dụ:

```python
def extract_text_blocks(doc):
    result = {}

    for page_index, page in enumerate(doc):

        page_blocks = []

        for block in page.get_text("blocks"):

            x0, y0, x1, y1, text, block_no, block_type = block[:7]

            text = text.strip()

            if not text:
                continue

            page_blocks.append({
                "type": "text",
                "bbox": [x0, y0, x1, y1],
                "text": text,
                "blockNo": block_no
            })

        result[page_index] = page_blocks

    return result
```

---

# 11. Bước 4 - Loại text nằm trong bảng

Đây là bước bắt buộc.

Ví dụ PDF có bảng:

```text
┌─────────────┬──────────────┐
│ Mã hiệu     │ QT.TCHC.03   │
└─────────────┴──────────────┘
```

PyMuPDF vẫn có thể trả:

```text
Mã hiệu
QT.TCHC.03
```

Nếu đồng thời pdfplumber trả lại bảng, dữ liệu sẽ bị lặp.

Vì vậy:

```text
Text block
   ↓
kiểm tra bbox
   ↓
nếu nằm trong bbox của table
   ↓
không tạo paragraph
```

Hàm cơ bản:

```python
def bbox_inside(inner, outer):
    ix0, iy0, ix1, iy1 = inner
    ox0, oy0, ox1, oy1 = outer

    return (
        ix0 >= ox0 and
        iy0 >= oy0 and
        ix1 <= ox1 and
        iy1 <= oy1
    )
```

Phiên bản production nên sử dụng:

```text
bbox intersection ratio
```

thay vì chỉ kiểm tra `inside` tuyệt đối.

---

# 12. Bước 5 - Phân loại text

Text block cần được chuyển thành:

```text
paragraph
heading
list
```

Phiên bản đầu có thể sử dụng heuristic.

Ví dụ:

```python
def classify_text(text):

    text = text.strip()

    if len(text) < 100 and text.isupper():
        return "heading"

    return "paragraph"
```

Sau này cần nâng cấp dựa trên:

```text
font size
font weight
numbering
text pattern
position
line spacing
```

Ví dụ:

```text
1. Mục đích
```

→ heading.

```text
Quy trình này quy định...
```

→ paragraph.

---

# 13. Bước 6 - Ghép các thành phần theo layout

Các element:

```text
Paragraph
Heading
Table
Image
```

phải giữ đúng thứ tự xuất hiện.

Ví dụ:

```text
Heading
Paragraph
Table
Paragraph
Heading
```

Không được biến thành:

```text
Tất cả text
→ tất cả table
```

Sort element theo:

```text
Y coordinate
sau đó
X coordinate
```

Ví dụ:

```python
def sort_elements(elements):
    return sorted(
        elements,
        key=lambda item: (
            item["bbox"][1],
            item["bbox"][0]
        )
    )
```

---

# 14. Structured Document

Kết quả cuối cùng của parser phải là một Structured Document.

Ví dụ:

```json
{
  "type": "structured_document",

  "pages": [
    {
      "pageNumber": 1,

      "width": 595,
      "height": 842,

      "elements": [
        {
          "id": "p1-e1",

          "type": "heading",

          "order": 1,

          "text": "QUY TRÌNH QUẢN LÝ THÔNG TIN NỘI BỘ",

          "bbox": [
            100,
            100,
            500,
            140
          ]
        },

        {
          "id": "p1-e2",

          "type": "table",

          "order": 2,

          "bbox": [
            50,
            180,
            550,
            400
          ],

          "rows": [
            [
              "Mã hiệu",
              "QT.TCHC.03"
            ],

            [
              "Lần ban hành",
              "01"
            ]
          ]
        },

        {
          "id": "p1-e3",

          "type": "paragraph",

          "order": 3,

          "text": "Quy trình này quy định...",

          "bbox": [
            50,
            450,
            550,
            500
          ]
        }
      ]
    }
  ]
}
```

---

# 15. Structured Document dùng để hiển thị

Structured Document được lưu vào MongoDB.

Ví dụ collection:

```text
document_contents
```

Mục đích:

```text
Frontend
↓
Xem văn bản có liên kết
```

Frontend không lấy dữ liệu từ chunk để dựng tài liệu.

Frontend render theo:

```text
heading
→ <h1>, <h2>, ...

paragraph
→ <p>

table
→ <table>

image
→ <img>

list
→ <ul>/<ol>
```

---

# 16. Hai luồng dữ liệu phải tách biệt

Sau khi có Structured Document, chia thành:

```text
                 Structured Document
                         │
          ┌──────────────┴──────────────┐
          │                             │
          ↓                             ↓
     DISPLAY FLOW                    RAG FLOW
          │                             │
          ↓                             ↓
 heading / paragraph               Normalize
 table / image / list                  ↓
          │                       Semantic text
          ↓                             ↓
      MongoDB                         Chunk
          │                             ↓
          ↓                     nomic-embed-text
 React Renderer                        ↓
          │                           Vector
          ↓                             ↓
 Văn bản có liên kết              Vector Database
```

---

# 17. Semantic Conversion cho bảng

Không đưa JSON bảng trực tiếp vào embedding model.

Ví dụ bảng:

```text
STT | Tên hồ sơ        | Nơi lưu       | Thời gian lưu
1   | Sổ công văn đến  | Phòng TC-HC   | Không thời hạn
```

Structured data:

```json
{
  "type": "table",

  "rows": [
    [
      "STT",
      "Tên hồ sơ",
      "Nơi lưu",
      "Thời gian lưu"
    ],

    [
      "1",
      "Sổ công văn đến",
      "Phòng TC-HC",
      "Không thời hạn"
    ]
  ]
}
```

Trước embedding phải chuyển thành:

```text
Bảng hồ sơ.

Hồ sơ: Sổ công văn đến.
Nơi lưu: Phòng TC-HC.
Thời gian lưu: Không thời hạn.
```

Sau đó mới:

```text
Semantic text
↓
Chunk
↓
Embedding
```

---

# 18. Chunk phải liên kết với Structured Document

Không tạo chunk dạng:

```json
{
  "text": "...",
  "embedding": []
}
```

Mà phải có source metadata.

Ví dụ:

```json
{
  "_id": "chunk123",

  "documentId": "doc001",

  "page": 8,

  "elementIds": [
    "p8-e12"
  ],

  "elementType": "table",

  "text": "Hồ sơ Sổ công văn đến, nơi lưu Phòng TC-HC...",

  "embedding": []
}
```

Nhờ đó có thể xác định:

```text
RAG result
↓
Chunk
↓
Document
↓
Page
↓
Element
```

Frontend có thể hỗ trợ:

```text
Xem nguồn
Mở tại nguồn
Highlight nguồn
```

---

# 19. Document Reference Extraction

Sau khi Structured Document được tạo, thực hiện bước tìm tham chiếu tài liệu.

Ví dụ:

```text
Yêu cầu tuyển dụng được lập theo BM.01-QT.TCHC.01.
```

Backend nhận diện:

```text
BM.01-QT.TCHC.01
```

Có thể sử dụng Regex.

Ví dụ:

```python
pattern = r'\b(?:QT\.[A-Z]+\.\d+|BM\.\d+[a-z]?-QT\.[A-Z]+\.\d+)\b'
```

Sau đó query MongoDB:

```text
documents.code
```

Nếu tìm thấy:

```text
BM.01-QT.TCHC.01
↓
targetDocumentId
```

thì tạo document link.

---

# 20. Document Relations

Có thể lưu quan hệ tài liệu trong:

```text
document_relations
```

Ví dụ:

```json
{
  "sourceDocumentId": "doc_qt01",

  "targetDocumentId": "doc_bm01",

  "relationType": "REFERENCE",

  "sourcePage": 7,

  "sourceElementId": "p7-e8",

  "referenceText": "BM.01-QT.TCHC.01"
}
```

Các loại relation nên tách rõ:

```text
REFERENCE
```

Tài liệu thực sự nhắc tới tài liệu khác.

```text
USES_FORM
```

Quy trình sử dụng một biểu mẫu.

```text
RELATED
```

Quan hệ được AI/RAG gợi ý dựa trên nội dung tương đồng.

Không được coi `RELATED` là một tham chiếu chính thức trong tài liệu.

---

# 21. PDF Scan

PDF scan không được xử lý như PDF text thông thường.

Luồng tương lai:

```text
Scanned PDF
     ↓
Render page to image
     ↓
OCR
     ↓
Layout Detection
     ↓
Table Detection
     ↓
Cell Recognition
     ↓
Reading Order
     ↓
Structured Document
```

Chỉ OCR text là chưa đủ.

OCR phải kết hợp với:

```text
Layout Recognition
Table Recognition
```

để biết:

```text
đâu là paragraph
đâu là heading
đâu là table
đâu là row
đâu là column
đâu là image
```

---

# 22. Module backend đề xuất

```text
document-processing/
│
├── pdf_processor.py
│
├── pdf_detector.py
│
├── pdf_text_extractor.py
│
├── pdf_table_extractor.py
│
├── layout_merger.py
│
├── document_normalizer.py
├── reference_extractor.py
├── semantic_converter.py
├── chunker.py
└── embedding_service.py
```

---

# 23. Trách nhiệm từng module

## pdf_processor.py

Module orchestration.

Chịu trách nhiệm gọi toàn bộ pipeline:

```text
detect
extract
merge
normalize
return structured document
```

---

## pdf_detector.py

Chịu trách nhiệm:

```text
PDF validation
detect digital PDF
detect scanned PDF
```

---

## pdf_text_extractor.py

Sử dụng:

```text
PyMuPDF
```

Trả về:

```text
text
bbox
page
block
font information nếu cần
```

---

## pdf_table_extractor.py

Sử dụng:

```text
pdfplumber
```

Trả về:

```text
table
bbox
rows
cells
```

---

## layout_merger.py

Chịu trách nhiệm:

```text
loại text bên trong bảng
merge các element
sort reading order
assign order
```

---

## document_normalizer.py

Chuyển kết quả parser về schema chuẩn:

```text
Structured Document
```

---

## reference_extractor.py

Tìm:

```text
QT.*
BM.*
các mã tài liệu khác
```

sau đó resolve với database.

---

## semantic_converter.py

Chuyển:

```text
paragraph
table
heading
list
```

thành semantic text phù hợp cho RAG.

---

## chunker.py

Chia semantic content thành chunk.

Chunk phải giữ:

```text
documentId
page
elementIds
elementType
```

---

## embedding_service.py

Gọi:

```text
Ollama
```

với model:

```text
nomic-embed-text-v2-moe:latest
```

để tạo vector.

---

# 24. Hàm điều phối chính

Pseudo-code:

```python
def process_pdf(file_path, document_id):

    doc = open_pdf(file_path)

    if is_scanned_pdf(doc):
        return {
            "status": "OCR_REQUIRED",
            "documentId": document_id
        }

    tables = extract_tables(file_path)

    text_blocks = extract_text_blocks(doc)

    pages = []

    for page_index in range(len(doc)):

        page_tables = tables.get(
            page_index,
            []
        )

        page_text = text_blocks.get(
            page_index,
            []
        )

        clean_text = remove_table_text(
            page_text,
            page_tables
        )

        clean_text = classify_blocks(
            clean_text
        )

        elements = (
            clean_text
            +
            page_tables
        )

        elements = sort_elements(
            elements
        )

        elements = assign_element_ids(
            page_index,
            elements
        )

        pages.append({
            "pageNumber": page_index + 1,

            "width": doc[page_index].rect.width,

            "height": doc[page_index].rect.height,

            "elements": elements
        })

    return {
        "documentId": document_id,

        "type": "structured_document",

        "parserVersion": "1.0",

        "pages": pages
    }
```

---

# 25. Thứ tự triển khai

AI Agent phải ưu tiên triển khai theo thứ tự sau.

## Phase 1

```text
PDF
→ PyMuPDF
→ lấy text block + bbox
```

Kiểm tra kết quả trước.

---

## Phase 2

```text
PDF
→ pdfplumber
→ nhận diện bảng
```

Kiểm tra:

```text
table bbox
rows
cells
```

---

## Phase 3

Merge:

```text
text
+
table
```

và loại text trùng trong vùng bảng.

---

## Phase 4

Tạo:

```text
Structured Document JSON
```

---

## Phase 5

Lưu Structured Document vào MongoDB.

---

## Phase 6

Frontend React render:

```text
heading
paragraph
table
```

Mục tiêu ở giai đoạn này là:

```text
Xem văn bản có liên kết
```

phải hiển thị được cấu trúc tài liệu tương đối giống bản gốc.

---

## Phase 7

Thực hiện:

```text
Document Reference Extraction
```

và tạo hyperlink tới tài liệu khác.

---

## Phase 8

Tạo semantic content:

```text
Structured Document
→ Semantic Converter
→ Chunker
```

---

## Phase 9

Tạo embedding:

```text
Ollama
+
nomic-embed-text-v2-moe:latest
```

và lưu vector.

---

## Phase 10

Bổ sung:

```text
PDF Scan
OCR
Layout Recognition
Table Recognition
```

---

# 26. Nguyên tắc bắt buộc

AI Agent khi sửa code phải tuân thủ các nguyên tắc sau:

1. Không dùng plain text extraction làm representation chính của tài liệu.

2. Không dùng chunk RAG để dựng lại giao diện tài liệu.

3. Structured Document phải được giữ độc lập với dữ liệu embedding.

4. Table phải được giữ dưới dạng cấu trúc hàng/cột.

5. Mỗi element phải có `page`.

6. Nếu có thể, mỗi element phải có `bbox`.

7. Mỗi element phải có ID ổn định dạng:

```text
p{page}-e{element}
```

Ví dụ:

```text
p8-e12
```

8. Chunk phải tham chiếu ngược về element gốc bằng:

```text
elementIds
```

9. Không OCR PDF nếu PDF đã có text tốt.

10. Không đưa trực tiếp JSON table vào embedding.

11. Table phải được semantic conversion trước embedding.

12. Document link chính thức chỉ được tạo khi reference trong tài liệu resolve được tới một document thực trong database.

13. AI-generated related document phải phân biệt với reference thực.

14. Parser phải được thiết kế modular để sau này có thể thêm:

```text
DOCX parser
DOC parser
Excel parser
OCR parser
Layout AI
```

mà không thay đổi schema `Structured Document`.

---

# 27. Kiến trúc mục tiêu

```text
                         DOCUMENT
                             │
                             ↓
                      Document Parser
                             │
              ┌──────────────┴──────────────┐
              │                             │
              ↓                             ↓
       Structured Document           Original Document
              │                             │
        MongoDB Storage                  PDF File
              │
     ┌────────┴────────┐
     │                 │
     ↓                 ↓
 Display Pipeline    RAG Pipeline
     │                 │
     │             Semantic Converter
     │                 ↓
     │               Chunker
     │                 ↓
     │          nomic-embed-text-v2-moe
     │                 ↓
     │               Vector
     │                 ↓
     │            Vector Database
     │
     ↓
React Renderer
     │
     ↓
Văn bản có liên kết
```

---

# 28. Kết quả mong muốn

Sau khi hoàn thành pipeline, một tài liệu PDF phải hỗ trợ đồng thời hai chế độ.

### Chế độ 1 - Xem bản gốc

```text
Original PDF
→ PDF Viewer
```

Giữ chính xác giao diện gốc.

### Chế độ 2 - Xem văn bản có liên kết

```text
Structured Document
→ React renderer
```

Có khả năng:

- hiển thị heading;
- hiển thị paragraph;
- hiển thị table;
- giữ thứ tự nội dung;
- tạo hyperlink tới tài liệu khác;
- mở nguồn;
- highlight nguồn;
- hỗ trợ RAG;
- hỗ trợ tài liệu liên quan.

Mục tiêu cuối cùng không phải dựng lại PDF pixel-perfect bằng HTML, mà là tạo một **structured, semantic and linked representation** của tài liệu, vừa giữ được cấu trúc quan trọng của tài liệu gốc, vừa phục vụ tìm kiếm, RAG và liên kết tài liệu.