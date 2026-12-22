"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { MAX_BULK_USERS, type BulkUsersResponse } from "@document-rag/contracts";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "./WorkspaceFormDialog";
import { ControlIcon } from "./ControlIcon";
import { formatBulkUserInput, parseBulkUserInput } from "./bulkUserInput";

interface Props {
  departments: { id: string; name: string; status: string }[];
  onCreated: () => Promise<void>;
  apiBase: string;
}

const maxImportBytes = 100 * 1024;

export default function UserCreateDialog(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="primary-btn" aria-haspopup="dialog" onClick={() => setOpen(true)}><ControlIcon name="userPlus" />Thêm tài khoản</button>
    {open && <UserCreateForm {...props} close={() => setOpen(false)} />}
  </>;
}

function UserCreateForm({ departments, onCreated, apiBase, close }: Props & { close: () => void }) {
  const [valid, setValid] = useState(false);
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [text, setText] = useState("");
  const [role, setRole] = useState<"USER" | "ADMIN">("USER");
  const [department, setDepartment] = useState("");
  const [error, setError] = useState("");
  const [imported, setImported] = useState("");
  const [result, setResult] = useState<BulkUsersResponse["data"]>();
  const [names, setNames] = useState<string[]>([]);
  const sending = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { preview, validationError } = useMemo(() => {
    try { return { preview: parseBulkUserInput(text), validationError: "" }; }
    catch (error) { return { preview: [], validationError: text.trim() ? (error as Error).message : "" }; }
  }, [text]);
  const working = busy || reading;

  function switchMode(next: typeof mode) {
    if (next === mode) return;
    setValid(false);
    setMode(next);
    setRole("USER");
    setDepartment("");
    setError("");
  }

  async function importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setError("");
    if (!/\.(csv|tsv)$/iu.test(file.name) || file.size > maxImportBytes) {
      setError("Hãy chọn tệp CSV hoặc TSV tối đa 100 KiB.");
      return;
    }
    setReading(true);
    try {
      let content: string;
      try {
        content = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      } catch {
        throw new Error("Không thể đọc tệp. Hãy lưu tệp dưới dạng UTF-8 rồi thử lại.");
      }
      const rows = parseBulkUserInput(content, /\.csv$/iu.test(file.name) ? "csv" : "tsv", true);
      setText(formatBulkUserInput(rows));
      setImported(`Đã đọc ${rows.length} tài khoản từ ${file.name}.`);
      setResult(undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể nhập tệp.");
    } finally {
      setReading(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || reading) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const common = { role, ...(role === "USER" ? { department_id: department } : {}) };
    const isBulk = mode === "bulk";
    let rows;
    try {
      rows = isBulk ? parseBulkUserInput(text) : [{
        username: String(form.get("username") ?? "").trim(),
        display_name: String(form.get("display_name") ?? "").trim(),
        password: String(form.get("password") ?? ""),
        ...(String(form.get("email") ?? "").trim() ? { email: String(form.get("email")).trim() } : {}),
      }];
    } catch (reason) {
      setError((reason as Error).message);
      return;
    }

    sending.current = true;
    setBusy(true);
    setResult(undefined);
    setNames(rows.map(row => row.username));
    try {
      const users = rows.map(row => ({ ...row, ...common }));
      const response = await fetch(`${apiBase}/users${isBulk ? "/bulk" : ""}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${sessionStorage.getItem("access_token") ?? ""}` },
        body: JSON.stringify(isBulk ? { users } : users[0]),
      });
      const body = await response.json();
      if (!response.ok) {
        if (!isBulk) throw new Error(body.error?.message ?? "Không thể thêm tài khoản.");
        const detail = body.error?.details?.[0];
        const row = typeof detail?.path === "string" ? /^users\.(\d+)\./u.exec(detail.path) : null;
        throw new Error(row ? `Dòng ${Number(row[1]) + 1}: kiểm tra tên đăng nhập, mật khẩu, email và phòng ban.` : "Chưa xác nhận đầy đủ kết quả. Kiểm tra danh sách tài khoản trước khi gửi lại.");
      }
      if (!isBulk) {
        close();
        await onCreated();
        return;
      }
      const data = (body as BulkUsersResponse).data;
      setResult(data);
      setImported("");
      setText(formatBulkUserInput(rows.filter((_row, index) => data.results[index]?.status !== "CREATED")));
      if (data.created_count) await onCreated();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chưa xác nhận được kết quả. Kiểm tra danh sách tài khoản trước khi gửi lại.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <WorkspaceFormDialog titleId="create-user-title" busy={working} onClose={close}>
    <form className={`modal bulk-users-form${mode === "single" ? " user-create-single" : ""}`} onSubmit={create} onChange={event => {
      const form = event.currentTarget;
      queueMicrotask(() => setValid(form.matches(":valid")));
    }}>
      <WorkspaceDialogHeader titleId="create-user-title" busy={working} onClose={close}>Thêm tài khoản</WorkspaceDialogHeader>
      <div className="user-create-modes" role="group" aria-label="Cách thêm tài khoản">
        <button type="button" aria-pressed={mode === "single"} disabled={working} onClick={() => switchMode("single")}>Thêm một tài khoản</button>
        <button type="button" aria-pressed={mode === "bulk"} disabled={working} onClick={() => switchMode("bulk")}>Thêm hàng loạt</button>
      </div>
      <div className="account-scroll"><fieldset disabled={working}>
        {mode === "single" && <>
          <label>Tên đăng nhập *<input type="text" name="username" autoComplete="off" required minLength={3} maxLength={64} pattern={"[A-Za-z0-9._\\-]{3,64}"} /></label>
          <label>Họ tên *<input type="text" name="display_name" required maxLength={200} /></label>
          <label>Mật khẩu * (8–128 ký tự)<input type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label>
          <label>Email (không bắt buộc)<input type="email" name="email" maxLength={254} /></label>
        </>}
        <label>{mode === "bulk" ? "Vai trò chung" : "Vai trò"}<select value={role} onChange={event => { setRole(event.target.value === "ADMIN" ? "ADMIN" : "USER"); setDepartment(""); }}><option value="USER">User</option><option value="ADMIN">Admin</option></select></label>
        <label>{mode === "bulk" ? "Phòng ban chung" : "Phòng ban"}<select required={role === "USER"} disabled={role === "ADMIN"} value={department} onChange={event => setDepartment(event.target.value)}><option value="">{role === "USER" ? "Chọn phòng ban" : "Không áp dụng"}</option>{departments.filter(item => item.status === "ACTIVE").map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {mode === "bulk" && <>
          <input ref={fileInput} type="file" accept=".csv,.tsv" hidden onChange={event => void importFile(event.currentTarget)} />
          <button type="button" className="btn-secondary" onClick={() => fileInput.current?.click()}>Chọn tệp CSV hoặc TSV</button>
          {imported && <p role="status">{imported}</p>}
          <a download="mau-tai-khoan.csv" href="data:text/csv;charset=utf-8,username%2Cdisplay_name%2Cpassword%2Cemail%0D%0A">Tải mẫu CSV</a>
          <label htmlFor="bulk-users-input">Danh sách tài khoản</label>
          <p id="bulk-users-format">Tối đa {MAX_BULK_USERS} dòng. Nhập tệp UTF-8 với thứ tự cột username, display_name, password, email (không bắt buộc). CSV dùng dấu phẩy. Có thể dán cột từ Excel bằng Tab, bỏ hàng tiêu đề. Mỗi tài khoản nằm trên một dòng và tệp chỉ được đọc trong trình duyệt.</p>
          <textarea id="bulk-users-input" aria-describedby="bulk-users-format" rows={6} maxLength={maxImportBytes} value={text} onChange={event => { setText(event.target.value); setImported(""); setResult(undefined); setError(""); }} spellCheck={false} autoComplete="off" />
          {validationError && <p role="alert" className="error">{validationError}</p>}
          {preview.length > 0 && <div className="bulk-users-preview" aria-label="Xem trước tài khoản"><p>{preview.length} dòng hợp lệ</p><table><thead><tr><th>Dòng</th><th>Tên đăng nhập</th><th>Họ tên</th></tr></thead><tbody>{preview.map((row, index) => <tr key={index}><td>{index + 1}</td><td>{row.username}</td><td>{row.display_name}</td></tr>)}</tbody></table></div>}
        </>}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      {mode === "bulk" && result && <section aria-label="Kết quả tạo tài khoản"><p role="status">Đã tạo {result.created_count} tài khoản. Còn {result.failed_count} dòng cần kiểm tra.</p><ul>{result.results.map(row => <li key={row.row}>Dòng {row.row} · {row.user?.username ?? names[row.row - 1]}: {row.status === "CREATED" ? "Đã tạo" : row.message}</li>)}</ul></section>}
      </div><div className="modal-actions workspace-dialog-actions"><button type="button" className="btn-cancel" disabled={working} onClick={close}>Hủy</button><button type="submit" className="btn-submit" data-dialog-action="primary" disabled={working || (mode === "single" ? !valid : !preview.length || (role === "USER" && !department))}>{busy ? "Đang tạo…" : mode === "bulk" ? "Tạo các tài khoản" : "Tạo tài khoản"}</button></div>
    </form>
  </WorkspaceFormDialog>;
}
