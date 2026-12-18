import { MAX_BULK_USERS } from "@document-rag/contracts";
import { formatBulkUserInput, parseBulkUserInput } from "../../../web/src/components/bulkUserInput";

test("parses Excel columns, Unicode names and optional emails without trimming passwords", () => {
  expect(parseBulkUserInput(" USER01\tNguyễn Văn A\t  passWord123  \ta@example.com\r\n\r\nuser02\tNgười dùng B\tOtherPass123!")).toEqual([
    { username: "user01", display_name: "Nguyễn Văn A", password: "  passWord123  ", email: "a@example.com" },
    { username: "user02", display_name: "Người dùng B", password: "OtherPass123!" },
  ]);
});
test("formats failed rows for retry with lossless quoted passwords and names", () => {
  const rows = [{ username: "retry", display_name: 'Name "A"', password: '" secret123 "' }];
  expect(parseBulkUserInput(formatBulkUserInput(rows))).toEqual(rows);
});
test.each(["", "bad data", "u\tName\tpassWord123", "user\t\tpassWord123", "user\tName\tshort", "user\tName\tpassWord123\temail\textra"])("rejects malformed input without partial truncation: %s", text => {
  expect(() => parseBulkUserInput(text)).toThrow();
});
test("enforces the same batch limit as the API", () => {
  const rows = Array.from({ length: MAX_BULK_USERS }, (_v, i) => `user${i}\tName ${i}\tpassWord123`).join("\n");
  expect(parseBulkUserInput(rows)).toHaveLength(MAX_BULK_USERS);
  expect(() => parseBulkUserInput(rows + "\nextra\tName\tpassWord123")).toThrow();
});

test("imports UTF-8 CSV headers, quoted commas, escaped quotes and exact passwords", () => {
  const csv = '\uFEFFusername,display_name,password,email\r\nUser01,"Nguyễn, Văn A","  pass,""word""123  ",\r\n';
  const rows = parseBulkUserInput(csv, "csv", true);
  expect(rows).toEqual([{ username: "user01", display_name: "Nguyễn, Văn A", password: '  pass,"word"123  ' }]);
  expect(parseBulkUserInput(formatBulkUserInput(rows))).toEqual(rows);
});

test("imports TSV headers and rejects invalid CSV records", () => {
  expect(parseBulkUserInput("username\tdisplay_name\tpassword\nuser01\tNguyễn Văn A\tpassWord123", "tsv", true)).toHaveLength(1);
  expect(() => parseBulkUserInput('user01,"missing quote,passWord123', "csv", true)).toThrow(/ngoặc kép/);
  expect(() => parseBulkUserInput("username,display_name,password,email", "csv", true)).toThrow(/ít nhất/);
});
