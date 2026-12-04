export type ShareExpiryOption = "NONE" | "1" | "7" | "30" | "CUSTOM";

/** Date inputs use the viewer's local calendar, not the preceding UTC day. */
export function shareExpiryDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Resolve at save time so reopening a dialog never reuses an old relative date. */
export function resolveShareExpiry(option: ShareExpiryOption, custom: string, now = new Date()): string | undefined {
  if (option === "NONE") return undefined;
  if (option !== "CUSTOM") return new Date(now.getTime() + Number(option) * 86_400_000).toISOString();
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(custom)) throw new Error("Hãy chọn ngày hết hạn hợp lệ (năm có 4 chữ số).");
  const date = new Date(`${custom}T23:59:59`);
  if (!Number.isFinite(date.getTime()) || shareExpiryDate(date) !== custom) throw new Error("Ngày hết hạn không hợp lệ.");
  if (date.getTime() <= now.getTime()) throw new Error("Ngày hết hạn phải ở hiện tại hoặc tương lai.");
  return date.toISOString();
}
