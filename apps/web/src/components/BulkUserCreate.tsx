"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { MAX_BULK_USERS, type BulkUsersResponse } from "@document-rag/contracts";
import WorkspaceFormDialog from "./WorkspaceFormDialog";
import { ControlIcon } from "./ControlIcon";
import { formatBulkUserInput, parseBulkUserInput } from "./bulkUserInput";

interface Props { departments: { id: string; name: string; status: string }[]; onCreated: () => Promise<void>; apiBase: string }
export default function BulkUserCreate({ departments, onCreated, apiBase }: Props) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [text, setText] = useState(""), [role, setRole] = useState("USER"), [department, setDepartment] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<BulkUsersResponse["data"]>();
  const [names, setNames] = useState<string[]>([]);
  const sending = useRef(false);
  const preview = useMemo(() => { try { return parseBulkUserInput(text); } catch { return []; } }, [text]);
  function close() { if (!sending.current) { setOpen(false); setText(""); setError(""); } }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (sending.current) return;
    setError("");
    let rows;
    try { rows = parseBulkUserInput(text); } catch (reason) { setError((reason as Error).message); return; }
    sending.current = true; setBusy(true); setResult(undefined); setNames(rows.map(row => row.username));
    try {
      const response = await fetch(`${apiBase}/users/bulk`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${sessionStorage.getItem("access_token") ?? ""}` }, body: JSON.stringify({ users: rows.map(row => ({ ...row, role, ...(role === "USER" ? { department_id: department } : {}) })) }) });
      const body = await response.json();
      if (!response.ok) {
        const detail = body.error?.details?.[0];
        const row = typeof detail?.path === "string" ? /^users\.(\d+)\./u.exec(detail.path) : null;
        throw new Error(row ? `Dòng ${Number(row[1]) + 1}: dữ liệu chưa hợp lệ. Kiểm tra tên đăng nhập, mật khẩu, email và phòng ban.` : "Không thể xác nhận đầy đủ kết quả. Kiểm tra danh sách tài khoản trước khi gửi lại.");
      }
      const data = (body as BulkUsersResponse).data;
      setResult(data);
      setText(formatBulkUserInput(rows.filter((_row, index) => data.results[index]?.status !== "CREATED")));
      if (data.created_count) await onCreated();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Chưa xác nhận được kết quả lưu. Kiểm tra danh sách tài khoản trước khi gửi lại."); }
    finally { sending.current = false; setBusy(false); }
  }
  return <>
    <button type="button" className="primary-btn" onClick={() => { setResult(undefined); setNames([]); setError(""); setRole("USER"); setDepartment(""); setOpen(true); }}><ControlIcon name="userPlus" /> Tạo tài khoản hàng loạt</button>
    {open && <WorkspaceFormDialog titleId="bulk-users-title" busy={busy} onClose={close}>
      <form className="modal bulk-users-form" onSubmit={create}>
        <h3 id="bulk-users-title">Tạo tài khoản hàng loạt</h3>
        <p>Tối đa {MAX_BULK_USERS} tài khoản mỗi lần. Tài khoản được lưu vào database của ứng dụng; tài khoản trùng không bị ghi đè.</p>
        <fieldset disabled={busy}>
          <label>Vai trò chung<select aria-label="Vai trò chung" value={role} onChange={event => { setRole(event.target.value); setDepartment(""); }}><option value="USER">User</option><option value="ADMIN">Admin</option></select></label>
          <label>Phòng ban chung<select aria-label="Phòng ban chung" required={role === "USER"} disabled={role === "ADMIN"} value={department} onChange={event => setDepartment(event.target.value)}><option value="">{role === "USER" ? "Chọn phòng ban" : "Không áp dụng"}</option>{departments.filter(item => item.status === "ACTIVE").map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label htmlFor="bulk-users-input">Danh sách tài khoản</label>
          <p id="bulk-users-format">Mỗi dòng: Tên đăng nhập → Họ tên → Mật khẩu → Email (không bắt buộc). Sao chép 3–4 cột từ Excel, không kèm hàng tiêu đề. Các cột ngăn bằng Tab; không dùng ô có Tab hoặc xuống dòng.</p>
          <textarea id="bulk-users-input" aria-describedby="bulk-users-format" rows={7} value={text} onChange={event => { setText(event.target.value); setError(""); }} spellCheck={false} autoComplete="off" placeholder={"user01\tNguyễn Văn A\tMatKhauRieng01!\tuser01@example.com"} />
          <p>{preview.length ? `${preview.length} tài khoản đã đọc.` : "Dán danh sách để kiểm tra."} Mật khẩu không được lưu trên trình duyệt sau khi đóng.</p>
          {preview.length > 0 && <div className="bulk-users-preview" aria-label="Xem trước tài khoản"><table><thead><tr><th>Dòng</th><th>Tên đăng nhập</th><th>Họ tên</th></tr></thead><tbody>{preview.map((row, index) => <tr key={index}><td>{index + 1}</td><td>{row.username}</td><td>{row.display_name}</td></tr>)}</tbody></table></div>}
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        {result && <section aria-label="Kết quả tạo tài khoản"><p role="status">Đã tạo {result.created_count} tài khoản; {result.failed_count} dòng chưa được tạo. Các dòng chưa tạo được giữ lại để kiểm tra.</p><ul>{result.results.map(row => <li key={row.row}>Dòng {row.row} · {row.user?.username ?? names[row.row - 1]}: {row.status === "CREATED" ? "Đã tạo" : row.message}</li>)}</ul></section>}
        <div className="modal-actions"><button type="button" className="btn-cancel" disabled={busy} onClick={close}>Đóng</button><button type="submit" className="btn-submit" disabled={busy || !text.trim()}>{busy ? "Đang tạo tài khoản…" : "Tạo và lưu tài khoản"}</button></div>
      </form>
    </WorkspaceFormDialog>}
  </>;
}
