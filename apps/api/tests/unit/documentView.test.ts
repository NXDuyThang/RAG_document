import { DOCUMENT_VIEW_STORAGE_KEY, formatDocumentDate, formatDocumentFileSize, parseDocumentViewMode, readDocumentViewPreference, storeDocumentViewPreference } from "../../../web/src/components/documentView";

describe("document view preference", () => {
  it("accepts only the supported list value and otherwise falls back to grid", () => {
    expect(parseDocumentViewMode("list")).toBe("list");
    expect(parseDocumentViewMode("grid")).toBe("grid");
    expect(parseDocumentViewMode("table")).toBe("grid");
    expect(parseDocumentViewMode(null)).toBe("grid");
  });

  it("reads, writes and safely handles unavailable browser storage", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    expect(readDocumentViewPreference(storage)).toBe("grid");
    storeDocumentViewPreference("list", storage);
    expect(values.get(DOCUMENT_VIEW_STORAGE_KEY)).toBe("list");
    expect(readDocumentViewPreference(storage)).toBe("list");
    expect(readDocumentViewPreference({ getItem: () => { throw new Error("blocked"); } })).toBe("grid");
    expect(() => storeDocumentViewPreference("grid", { setItem: () => { throw new Error("blocked"); } })).not.toThrow();
  });

  it("formats file metadata without exposing invalid values", () => {
    expect(formatDocumentFileSize(0)).toBe("0 B");
    expect(formatDocumentFileSize(1536)).toBe("2 KB");
    expect(formatDocumentFileSize(1_572_864)).toContain("1,5");
    expect(formatDocumentFileSize(-1)).toBe("—");
    expect(formatDocumentDate("invalid")).toBe("—");
    expect(formatDocumentDate("2026-09-10T12:00:00.000Z")).not.toBe("—");
  });
});
