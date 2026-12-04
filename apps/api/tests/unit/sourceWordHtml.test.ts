import { renderSourceWordHtml } from "../../src/domain/documents/SourceWordHtml";
import { sourceWordFixture, wordParagraph as p } from "../helpers/sourceWordFixture";

const render = async (body: string, files?: Record<string, string | Buffer>) => renderSourceWordHtml(await sourceWordFixture(body, files), 1_000_000);
test("keeps Word paragraphs, source alignment/indents, headings and inline emphasis instead of flattened RAG blocks", async () => {
  const html = await render(p("Tiêu đề", '<w:pStyle w:val="Heading1"/><w:jc w:val="center"/>') + '<w:p><w:pPr><w:jc w:val="both"/><w:ind w:firstLine="360"/><w:spacing w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:i/><w:sz w:val="28"/><w:rFonts w:ascii="Times New Roman"/></w:rPr><w:t>Đậm nghiêng</w:t></w:r><w:r><w:br/><w:t>Dòng tiếp</w:t></w:r></w:p>', {
    "word/styles.xml": '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>',
  });
  expect(html).toContain('<h1 style="text-align:center;text-align-last:auto">Tiêu đề</h1>');
  expect(html).toContain("text-indent:18pt"); expect(html).toContain("text-align:justify");
  expect(html).toContain("<em><strong>Đậm nghiêng</strong></em>"); expect(html).toContain("<br>Dòng tiếp"); expect(html).toContain("font-size:14pt");
});
test("keeps cell paragraphs, column proportions, merged cells and borderless signature tables", async () => {
  const html = await render(`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="6000"/></w:tblGrid><w:tr><w:tc>${p("Nơi nhận")}${p("Bộ phận lưu")}</w:tc><w:tc>${p("Người ký", '<w:jc w:val="center"/>')}</w:tc></w:tr><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr>${p("Nội dung chung")}</w:tc></w:tr></w:tbl>`);
  expect(html).toContain('class="source-word-layout-table"'); expect(html).toContain("width:33.333%");
  expect(html).toContain("<p>Nơi nhận</p><p>Bộ phận lưu</p>"); expect(html).toContain('colspan="2"');
});
test("recovers right-half centered signature tabs and inherited paragraph styles", async () => {
  const html = await render('<w:p><w:pPr><w:pStyle w:val="Signature"/><w:tabs><w:tab w:val="center" w:pos="7000"/></w:tabs></w:pPr><w:r><w:tab/><w:t>Người hướng dẫn</w:t></w:r></w:p>', {
    "word/styles.xml": '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:styleId="Base"><w:pPr><w:spacing w:after="200"/></w:pPr></w:style><w:style w:styleId="Signature"><w:basedOn w:val="Base"/></w:style></w:styles>',
  });
  expect(html).toContain("margin-left:50%"); expect(html).toContain("text-align:center"); expect(html).toContain("margin-bottom:10pt"); expect(html).not.toContain("&#8195;");
});
test("does not apply legacy grid widths when they no longer match visible table cells", async () => {
  const html = await render(`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="1000"/><w:gridCol w:w="1000"/><w:gridCol w:w="8000"/></w:tblGrid><w:tr><w:tc>${p("Cột trái")}</w:tc><w:tc>${p("Cột phải")}</w:tc></w:tr></w:tbl>`);
  expect(html).not.toContain("<colgroup>"); expect(html).toContain("Cột trái"); expect(html).toContain("Cột phải");
});
test("does not emit source HTML, malicious hyperlinks, external requests or embedded style maps", async () => {
  const html = await render('<w:p><w:hyperlink r:id="evil"><w:r><w:t>&lt;img src=x onerror=alert(1)&gt;</w:t></w:r></w:hyperlink></w:p>', {
    "word/_rels/document.xml.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="evil" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/></Relationships>',
    "mammoth/style-map": "p => script:fresh",
  });
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;"); expect(html).not.toMatch(/<script|<img|href=|javascript:/u);
});
test("preserves nested ordered/bullet lists instead of merging them into text", async () => {
  const html = await render([0,1,0].map((level,index) => p(`Mục ${index}`, `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="1"/></w:numPr>`)).join(""), {
    "word/numbering.xml": '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>',
  });
  expect(html).toContain("<ol><li><p>Mục 0</p><ul><li><p>Mục 1</p></li></ul></li><li><p>Mục 2</p></li></ol>");
});
test("rejects invalid archives and oversized HTML without returning partial output", async () => {
  await expect(renderSourceWordHtml(Buffer.from("invalid"), 1000)).rejects.toThrow();
  await expect(renderSourceWordHtml(await sourceWordFixture(p("A".repeat(200))), 100)).rejects.toThrow("too large");
});
test("does not move a long body paragraph with a leading tab into the signature column", async () => {
  const html = await render(`<w:p><w:pPr><w:tabs><w:tab w:val="center" w:pos="7000"/></w:tabs></w:pPr><w:r><w:tab/><w:t>${"Nội dung thân bài. ".repeat(15)}</w:t></w:r></w:p>`);
  expect(html).not.toContain("margin-left:50%"); expect(html).not.toContain("text-align:right");
});
test("resolves inherited fonts and guards cyclic style inheritance", async () => {
  const html = await render(p("Văn bản", '<w:pStyle w:val="Child"/>'), {
    "word/styles.xml": '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:styleId="Base"><w:basedOn w:val="Child"/><w:rPr><w:rFonts w:ascii="Cambria"/><w:b/></w:rPr></w:style><w:style w:styleId="Child"><w:basedOn w:val="Base"/><w:rPr><w:sz w:val="26"/></w:rPr></w:style></w:styles>',
  });
  expect(html).toContain("font-family:'Cambria'"); expect(html).toContain("font-size:13pt"); expect(html).toContain("font-weight:700");
});
test("retains footnote text without creating external or intra-document links", async () => {
  const html = await render('<w:p><w:r><w:t>Đoạn văn</w:t><w:footnoteReference w:id="1"/></w:r></w:p>', {
    "word/footnotes.xml": '<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:id="1"><w:p><w:r><w:t>Chú thích nguồn</w:t></w:r></w:p></w:footnote></w:footnotes>',
  });
  expect(html).toContain("<sup>[1]</sup>"); expect(html).toContain("Chú thích nguồn"); expect(html).not.toContain("href=");
});
test("keeps embedded raster images while refusing executable image types", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aIuoAAAAASUVORK5CYII=", "base64");
  const drawing = '<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:docPr id="1" name="picture"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:blipFill><a:blip r:embed="image"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  const files = { "word/_rels/document.xml.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="image" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image.png"/></Relationships>', "word/media/image.png": png };
  expect(await render(drawing, files)).toContain("data:image/png;base64,");
  expect(await render(drawing, { ...files, "word/media/image.png": Buffer.from("<svg onload=alert(1)>") })).not.toContain("<img");
});
