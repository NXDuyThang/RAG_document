import { readPersonalDocumentView } from "../../../web/src/components/documentListFilters";

describe("home page personal document destination", () => {
  it.each(["bookmarks", "recent"] as const)("opens the existing %s view", (view) => {
    expect(readPersonalDocumentView(view)).toBe(view);
  });
  it.each([null, "", "admin", "BOOKMARKS", "<script>", "bookmarks&role=ADMIN"])("ignores an unsupported view %s", (value) => {
    expect(readPersonalDocumentView(value)).toBe("");
  });
});
