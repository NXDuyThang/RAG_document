import { resolveShareExpiry, shareExpiryDate } from "../../../web/src/components/shareExpiry";

const now = new Date(2026, 11, 4, 12);

test("uses the local calendar day for an existing ISO expiry and the minimum date", () => {
  const local = new Date(2026, 11, 4, 0, 30);
  expect(shareExpiryDate(local.toISOString())).toBe("2026-12-04");
  expect(shareExpiryDate(local)).toBe("2026-12-04");
  expect(shareExpiryDate("invalid")).toBe("");
});

test("no expiry omits the field and today's expiry ends at the local day's end", () => {
  expect(resolveShareExpiry("NONE", "", now)).toBeUndefined();
  expect(resolveShareExpiry("CUSTOM", "2026-12-04", now)).toBe(new Date(2026, 11, 4, 23, 59, 59).toISOString());
});

test.each(["", "10000-01-01", "2028-02-30", "2026-12-03", "2026-00-10", "not-a-date"])("rejects malformed, impossible or past custom expiry %s without a render-time exception", custom => {
  expect(() => resolveShareExpiry("CUSTOM", custom, now)).toThrow(Error);
});

test("permits leap days and rejects invalid non-leap dates", () => {
  expect(resolveShareExpiry("CUSTOM", "2028-02-29", now)).toBe(new Date(2028, 1, 29, 23, 59, 59).toISOString());
  expect(() => resolveShareExpiry("CUSTOM", "2027-02-29", now)).toThrow();
});

test.each(["1", "7", "30"] as const)("calculates the %s-day interval from save time, including when reopening later", option => {
  const later = new Date(now.getTime() + 3_600_000);
  expect(Date.parse(resolveShareExpiry(option, "", now)!)).toBe(now.getTime() + Number(option) * 86_400_000);
  expect(Date.parse(resolveShareExpiry(option, "", later)!) - Date.parse(resolveShareExpiry(option, "", now)!)).toBe(3_600_000);
});
