"use client";
import { confirmAction } from "./confirmAction";
import Link from "next/link";

import WorkspaceFormDialog from "./WorkspaceFormDialog";
import { useEffect, useState } from "react";
import type { DocumentFileVersionDto } from "@document-rag/contracts";
import styles from "./DocumentWorkflows.module.css";
import AnimatedIcon from "./AnimatedIcon";
import { ControlIcon } from "./ControlIcon";

const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
async function request<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(base + path, { method, signal, cache: "no-store",
    headers: { authorization: "Bearer " + sessionStorage.getItem("access_token"), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new Error(response.status === 409 ? "Dữ liệu đã thay đổi hoặc bị trùng. Hãy kiểm tra lại." :
    response.status === 404 ? "Dữ liệu không còn khả dụng." : "Không thể thực hiện thao tác. Vui lòng thử lại.");
  return (await response.json()).data;
}
function useResource<T>(path: string) {
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<{ path: string; value?: T; error?: string }>({ path: "" });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setResult({ path });
    void request<T>(path, "GET", undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setResult({ path, value });
    }).catch(e => { if (!controller.signal.aborted) setResult({ path, error: e.message }); });
    return () => controller.abort();
  }, [path, revision]);
  return { ...(result.path === path ? result : {}), reload: () => refresh(v => v + 1) };
}
function Pages({ page, more, set }: { page: number; more: boolean; set: (n:number)=>void }) {
  return page > 1 || more ? <div className={styles.row}>
    <button aria-label="Trang trước" title="Trang trước" disabled={page === 1} onClick={() => set(page - 1)}><AnimatedIcon name="arrow" direction="left" size={18}/></button>Trang {page}
    <button aria-label="Trang sau" title="Trang sau" disabled={!more} onClick={() => set(page + 1)}><AnimatedIcon name="arrow" size={18}/></button>
  </div> : null;
}
type TrashItem = {id:string; title:string; deleted_at:string; purge_started?:boolean};
export function Trash({ onChange }: {onChange: () => void}) {
  const [filter, setFilter] = useState("");
  const [open, toggle] = useState(false), [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const {value, error: loadError, reload} = useResource<{more:boolean; items:TrashItem[]}>(open ? "/admin/trash?page=" + page : "");
  const visible = value?.items.filter(item => item.title.toLowerCase().includes(filter.trim().toLowerCase()));
  async function act(item: TrashItem, purge: boolean) {
    if (busy || !await confirmAction(purge ?
      `Xóa “${item.title}” cùng mọi phiên bản, bản âm thanh và dữ liệu đã lập chỉ mục? Sau khi bắt đầu, bạn không thể khôi phục tài liệu này.` :
      `Khôi phục “${item.title}” với quyền truy cập cũ? Liên kết công khai cũ sẽ không hoạt động lại.`,
      purge ? "Xóa vĩnh viễn" : "Khôi phục", purge)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (purge) await request("/admin/trash/" + item.id, "DELETE", {deleted_at:item.deleted_at});
      else await request("/documents/" + item.id + "/restore", "POST", {});
      if (value?.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
      setNotice(purge ? "Đã xóa vĩnh viễn tài liệu." : "Đã khôi phục tài liệu.");
      onChange();
    } catch(e) { setError((e as Error).message); reload(); }
    finally { setBusy(false); }
  }
  return <section className="library-tools">
    <div className={styles.libraryTools}>
      <Link className="doc-secondary" href="/admin/documents/submissions"><AnimatedIcon name="check" size={18}/>Duyệt tài liệu</Link>
      <button className="doc-secondary" aria-expanded={open} onClick={() => { setPage(1); setFilter(""); toggle(true); setError(""); setNotice(""); reload(); }}><AnimatedIcon name="trash" size={18}/>Thùng rác</button>
    </div>
    {open && <WorkspaceFormDialog titleId="trash-title" busy={busy} onClose={() => toggle(false)}>
      <section className="hub-trash">
        <header><h2 id="trash-title">Thùng rác</h2><button disabled={busy} aria-label="Đóng thùng rác" onClick={() => toggle(false)}><AnimatedIcon name="close" size={18}/></button></header>
        <input type="search" aria-label="Tìm trên trang thùng rác" placeholder="Tìm trên trang này" value={filter} onChange={event => setFilter(event.target.value)} />
        {(error || loadError) && <p role="alert">{error || loadError} <button onClick={reload}>Thử lại</button></p>}
        <div className="trash-list" aria-busy={busy || (!value && !loadError)}>
          {!value && !loadError && <p role="status">Đang tải…</p>}
          {visible?.length === 0 && <p>{filter ? "Không có tài liệu phù hợp." : "Thùng rác trống."}</p>}
          {visible?.map(item => <article key={item.id}>
            <div><strong>{item.title}</strong><small>{item.purge_started ? "Đã bắt đầu xóa. Chỉ có thể tiếp tục xóa." : "Đã xóa " + new Date(item.deleted_at).toLocaleString("vi-VN")}</small></div>
            <button disabled={busy || item.purge_started} onClick={() => void act(item,false)}><ControlIcon name="restore"/>Khôi phục</button>
            <button data-danger="true" disabled={busy} onClick={() => void act(item,true)}><AnimatedIcon name="trash" size={18}/>Xóa vĩnh viễn</button>
          </article>)}
        </div>
        <div role="status">{busy ? "Đang xử lý…" : notice}</div>
        {value && <Pages page={page} more={value.more} set={setPage} />}
      </section>
    </WorkspaceFormDialog>}
  </section>;
}
export function Follow({id}: {id:string}) {
  const path = "/documents/" + id + "/follow";
  const {value, error, reload} = useResource<{following:boolean}>(path);
  const [busy, setBusy] = useState(false), [failure, fail] = useState("");
  async function change() {
    setBusy(true); fail("");
    try { await request(path, "PUT", {following: !value?.following}); reload(); }
    catch(e) { fail((e as Error).message); }
    finally { setBusy(false); }
  }
  const label = error ? "Tải lại theo dõi" : value?.following ? "Bỏ theo dõi" : "Theo dõi tài liệu";
  return <>
    <button type="button" disabled={busy || (!value && !error)} aria-pressed={!!value?.following}
      aria-label={label} title={!value && !error ? "Đang tải trạng thái theo dõi" : label} onClick={() => error ? reload() : void change()}>
      <ControlIcon name={value?.following ? "following" : "follow"} />
    </button>
    {(failure || error) && <small role="alert">{failure || error}</small>}
  </>;
}

type Delta = {count:number;items:{line:number;text:string}[]};
type Comparison = {identical:boolean;changes:null | {added:Delta;removed:Delta}};
export function VersionComparison({id,versions}:{id:string;versions:DocumentFileVersionDto[]}) {
  const [from, setFrom] = useState(versions[1]!.revision), [to, setTo] = useState(versions[0]!.revision);
  const [path, setPath] = useState("");
  const {value,error,reload} = useResource<Comparison>(path);
  const options = versions.map(v => <option key={v.revision} value={v.revision}>{v.version || "Bản đầu tiên"} · #{v.revision}</option>);
  return <section className={styles.panel}><h3>So sánh phiên bản</h3>
    <div className={styles.row}>
      <label>Bản gốc <select value={from} onChange={e=>{setFrom(+e.target.value);setPath("");}}>{options}</select></label>
      <label>Bản đối chiếu <select value={to} onChange={e=>{setTo(+e.target.value);setPath("");}}>{options}</select></label>
      <button type="button" disabled={from === to || Boolean(path && !value && !error)}
        onClick={()=>{setPath("/documents/"+id+"/versions/compare?from="+from+"&to="+to);reload();}}><ControlIcon name="compare"/>So sánh</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {path && !value && !error && <p role="status">Đang đối chiếu hai tệp…</p>}
    {value && <><p>{value.identical ? "Hai tệp giống hệt nhau." : !value.changes ? "Hai tệp khác nhau. Không đủ văn bản để so sánh, hãy tải hai tệp để xem." :
      !value.changes.added.count && !value.changes.removed.count ? "Tệp khác nhau nhưng văn bản trích xuất giống nhau." : "So sánh văn bản từ tệp gốc, bỏ dòng trống. Hiển thị tối đa 100 dòng mỗi bên, 1.000 ký tự mỗi dòng."}</p>
      {value.changes && <div className={styles.columns}>{(["removed","added"] as const).map(k=><div key={k}>
        <strong>{k === "removed" ? "Đã bỏ" : "Đã thêm"} · {value.changes![k].count}</strong>
        {value.changes![k].items.map(line=><p key={line.line} data-kind={k}>{line.line} · {line.text}</p>)}
      </div>)}</div>}</>}
  </section>;
}
