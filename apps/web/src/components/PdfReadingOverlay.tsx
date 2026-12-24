"use client";

import { useEffect, useState, type RefObject } from "react";
import { citationTextRange, pdfHighlightMatches, pdfReadingMatches, type PdfReadingLink } from "./pdfReadingLinks";
import { searchHighlightTerms } from "./HighlightedText";

interface Box { left: number; top: number; width: number; height: number; link?: PdfReadingLink }
export default function PdfReadingOverlay({ paper, revision, links, highlight, citation }: { paper: RefObject<HTMLDivElement>; revision: number; links: PdfReadingLink[]; highlight: string; citation?: string }) {
  const [boxes, setBoxes] = useState<Box[]>([]);
  useEffect(() => {
    const root = paper.current, layer = root?.querySelector(".react-pdf__Page__textContent");
    if (!root || !layer) { setBoxes([]); return; }
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT), nodes: Array<{ node: Node; start: number; end: number }> = [];
    let text = "", node: Node | null;
    while ((node = walker.nextNode())) { const start = text.length; text += node.textContent ?? ""; nodes.push({ node, start, end: text.length }); }
    const position = (offset: number, end: boolean) => nodes.find(item => end ? item.start < offset && item.end >= offset : item.start <= offset && item.end > offset);
    const bounds = root.getBoundingClientRect(), next: Box[] = [];
    const evidence = citation ? citationTextRange(text, citation) : undefined;
    const ranges = [...pdfReadingMatches(text, links), ...pdfHighlightMatches(text, searchHighlightTerms(highlight)).map(match => ({ ...match, link: undefined })), ...(evidence ? [{ ...evidence, link: undefined }] : [])];
    for (const match of ranges) {
      const first = position(match.start, false), last = position(match.end, true);
      if (!first || !last) continue;
      const range = document.createRange(); range.setStart(first.node, match.start - first.start); range.setEnd(last.node, match.end - last.start);
      for (const rect of Array.from(range.getClientRects())) if (rect.width > 0 && rect.height > 0) next.push({ left: rect.left - bounds.left, top: rect.top - bounds.top, width: rect.width, height: rect.height, link: match.link });
    }
    setBoxes(next);
  }, [paper, revision, links, highlight, citation]);
  return <div className="pdf-reading-overlay">{boxes.map((box, index) => box.link
    ? <a key={index} className="pdf-reading-link" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} href={box.link.href} title={box.link.label} aria-label={`Mở tài liệu: ${box.link.label}`} target={box.link.external ? "_blank" : undefined} rel={box.link.external ? "noopener noreferrer" : undefined} />
    : <mark key={index} data-search-highlight className="pdf-reading-highlight" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />)}</div>;
}
