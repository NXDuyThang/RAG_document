import { documentMasterDataPresentation } from "../../../web/src/components/documentMasterDataPresentation";

describe("document master data presentation", () => {
  const options = [
    { id: "reference-one", code: "TCHC", name: "Tổ chức Hành chính" },
    { id: "reference-two", code: "BIEU_MAU", name: "Biểu mẫu" },
  ];

  it("shows only the name for a document category or department", () => {
    expect(documentMasterDataPresentation("reference-one", options)).toBe("Tổ chức Hành chính");
    expect(documentMasterDataPresentation("reference-two", options)).toBe("Biểu mẫu");
  });

  it("uses a non-sensitive fallback when reference data has no match", () => {
    expect(documentMasterDataPresentation("missing-reference", options)).toBe("Không xác định");
  });
});
