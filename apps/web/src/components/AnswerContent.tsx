import { Fragment } from "react";
import { parseAnswer } from "./answerPresentation";

function InlineText({ text }: { text: string }) {
  // React escapes all text, including model-supplied HTML and URLs.
  const parts = text.split(/(`+[^`\n]+`+|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/g);
  return <>{parts.map((part, index) => {
    if (/^(`+)([^`\n]+)\1$/.test(part)) return <code key={index}>{part.replace(/^`+|`+$/g, "")}</code>;
    if (/^(\*\*[^*\n]+\*\*|__[^_\n]+__)$/.test(part)) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (/^(\*[^*\n]+\*|_[^_\n]+_)$/.test(part)) return <em key={index}>{part.slice(1, -1)}</em>;
    return <Fragment key={index}>{part}</Fragment>;
  })}</>;
}

export default function AnswerContent({ content }: { content: string }) {
  return <div className="rag-answer-text rag-answer-content">{parseAnswer(content.replace(/(\[\d+\])(?:[ \t]*\1)+/g, "$1")).map((block, index) => {
    switch (block.type) {
      case "heading": {
        const Heading = block.level <= 2 ? "h4" : "h5";
        return <Heading key={index}><InlineText text={block.text} /></Heading>;
      }
      case "list": {
        const items = block.items.map((item, itemIndex) => <li key={itemIndex}><InlineText text={item} /></li>);
        return block.ordered ? <ol key={index} start={block.start}>{items}</ol> : <ul key={index}>{items}</ul>;
      }
      case "table": return <div className="rag-answer-table-shell" key={index}>
        <div className="rag-answer-table-heading"><span>Bảng thông tin</span><small>{block.rows.length} dòng · {block.headers.length} cột</small></div>
        <div className="rag-answer-table-scroll" role="region" aria-label={`Bảng thông tin ${block.headers.join(", ")}. Có thể cuộn ngang.`} tabIndex={0}>
          <table><caption className="sr-only">Bảng thông tin trong câu trả lời</caption><thead><tr>{block.headers.map((header, column) => <th key={column} scope="col" style={{ textAlign: block.align[column] }}><InlineText text={header} /></th>)}</tr></thead>
            <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, column) => <td key={column} style={{ textAlign: block.align[column] }}><InlineText text={cell} /></td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>;
      case "code": return <div className="rag-answer-code" key={index}>{block.language && <span>{block.language}</span>}<pre tabIndex={0} aria-label="Đoạn mã"><code>{block.text}</code></pre></div>;
      case "quote": return <blockquote key={index}><InlineText text={block.text} /></blockquote>;
      case "paragraph": return <p key={index}><InlineText text={block.text} /></p>;
    }
  })}</div>;
}
