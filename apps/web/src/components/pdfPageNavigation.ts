export function visiblePdfPage(pages: Array<{ number: number; bottom: number }>, viewportTop: number, scrollTop: number, scrollHeight: number, clientHeight: number): number | undefined {
  if (!pages.length || scrollHeight - clientHeight <= 1) return undefined;
  // A short last page cannot always be aligned to the viewport's top.
  if (scrollHeight - clientHeight - scrollTop <= 2) return pages.at(-1)?.number;
  return pages.find(page => page.bottom > viewportTop + 64)?.number;
}
