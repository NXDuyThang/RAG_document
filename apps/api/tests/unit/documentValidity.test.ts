import { validityStatus } from "@document-rag/contracts";

const period = { from: "2026-12-01", until: "2026-12-14" };
test.each([
  ["2026-11-30", "UPCOMING"], ["2026-12-01", "ACTIVE"],
  ["2026-12-14", "ACTIVE"], ["2026-12-15", "EXPIRED"]
])("validity includes both endpoints on %s", (day, state) => {
  expect(validityStatus(period, day)).toBe(state);
});
test("legacy records and open-ended intervals", () => {
  expect(validityStatus(undefined, period.from)).toBe("UNSPECIFIED");
  expect(validityStatus(null, period.from)).toBe("UNSPECIFIED");
  expect(validityStatus({ ...period, from: null }, "2025-01-01")).toBe("ACTIVE");
  expect(validityStatus({ ...period, until: null }, "2027-01-01")).toBe("ACTIVE");
});
