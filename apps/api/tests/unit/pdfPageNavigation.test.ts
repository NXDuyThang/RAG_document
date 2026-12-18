import { visiblePdfPage } from "../../../web/src/components/pdfPageNavigation";

test("selects the last page at a clamped bottom even if the first page is still visible",()=>{
  expect(visiblePdfPage([{number:1,bottom:750},{number:2,bottom:1140}],408,37,782,745)).toBe(2);
});
test("tracks the first page before the viewport threshold when scrolled to the start",()=>{
  expect(visiblePdfPage([{number:1,bottom:700},{number:2,bottom:1100}],400,0,782,745)).toBe(1);
});
test("preserves explicit navigation when all pages fit and there is no scrolling",()=>{
  expect(visiblePdfPage([{number:1,bottom:400},{number:2,bottom:700}],0,0,745,745)).toBeUndefined();
});
test("uses the next visible page in the middle of a long document",()=>{
  expect(visiblePdfPage([{number:1,bottom:-50},{number:2,bottom:600},{number:3,bottom:1200}],0,850,3000,745)).toBe(2);
});
test("does not invent a page for empty content",()=>{
  expect(visiblePdfPage([],0,0,1000,745)).toBeUndefined();
});
