import { MAX_BULK_USERS } from "@document-rag/contracts";

export interface BulkUserRow { username: string; display_name: string; password: string; email?: string }
const decodeCell = (value: string) => value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1).replace(/""/gu, '"') : value;

/** Plain Excel/TSV rows; passwords retain their exact spaces and Unicode. */
export function parseBulkUserInput(text: string): BulkUserRow[] {
  const rows: BulkUserRow[] = [];
  for (const [index, line] of text.replace(/\r\n?/gu, "\n").split("\n").entries()) {
    if (!line.trim()) continue;
    const cells = line.split("\t").map(decodeCell);
    if (cells.length < 3 || cells.length > 4) throw new Error(`Dòng ${index + 1}: cần 3 hoặc 4 cột, ngăn bằng Tab (sao chép từ Excel).`);
    const [username = "", name = "", password = "", email = ""] = cells;
    if (!/^[a-z0-9._-]{3,64}$/iu.test(username.trim())) throw new Error(`Dòng ${index + 1}: tên đăng nhập cần 3–64 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.`);
    if (!name.trim() || name.trim().length > 200) throw new Error(`Dòng ${index + 1}: họ tên cần từ 1 đến 200 ký tự.`);
    if (password.length < 8 || password.length > 128) throw new Error(`Dòng ${index + 1}: mật khẩu cần từ 8 đến 128 ký tự.`);
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email.trim())) throw new Error(`Dòng ${index + 1}: email không hợp lệ.`);
    rows.push({ username: username.trim().toLowerCase(), display_name: name.trim(), password, ...(email.trim() ? { email: email.trim() } : {}) });
    if (rows.length > MAX_BULK_USERS) throw new Error(`Mỗi lần chỉ tạo tối đa ${MAX_BULK_USERS} tài khoản.`);
  }
  if (!rows.length) throw new Error("Hãy nhập ít nhất một tài khoản.");
  return rows;
}

export function formatBulkUserInput(rows: BulkUserRow[]): string {
  const cell = (value: string) => value.includes('"') ? `"${value.replace(/"/gu, '""')}"` : value;
  return rows.map(row => [row.username, row.display_name, row.password, row.email ?? ""].map(cell).join("\t")).join("\n");
}
