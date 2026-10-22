"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminMetricsDto } from "@document-rag/contracts";
import AdminLayout from "../../../components/AdminLayout";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const statusLabels = { PENDING: "Chờ xử lý", PROCESSING: "Đang xử lý", READY: "Sẵn sàng", FAILED: "Xử lý lỗi" };
const number = (value: number) => value.toLocaleString("vi-VN");
type PeriodDays = AdminMetricsDto["document_readership"]["period_days"];
const periodLabel = (days: PeriodDays) => days === 365 ? "1 năm" : `${days} ngày`;

export default function AdminMetricsPage() {
  const [data, setMetrics] = useState<AdminMetricsDto>();
  const [days, setDays] = useState<PeriodDays>(30);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    const token = sessionStorage.getItem("access_token") ?? "";
    void fetch(`${apiBase}/admin/metrics?days=${days}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store", signal: controller.signal }).then(async (response) => { if (!response.ok) throw new Error(); const body = await response.json() as { data: AdminMetricsDto }; if (!controller.signal.aborted) setMetrics(body.data); }).catch(() => { if (!controller.signal.aborted) setError("Không thể tải Dashboard. Hãy thử làm mới."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision, days]);
  const metrics = data;
  const readership = data?.document_readership.period_days === days ? data.document_readership : undefined;
  return <AdminLayout title="Dashboard" activePath="/admin/metrics">
    <div className="dashboard-intro"><div><h2>Tổng quan kho tài liệu</h2><p>Theo dõi tình trạng tài liệu, hoạt động hỏi đáp và những tài liệu đang được quan tâm.</p></div></div>
    {error && <p className="error" role="alert">{error}</p>}
    {loading && <p role="status">Đang tải số liệu…</p>}
    {metrics && <>
      <div className="metrics-summary">
        <article><span>Tổng tài liệu</span><strong>{number(Object.values(metrics.documents_by_status).reduce((sum, value) => sum + value, 0))}</strong><small>{number(metrics.documents_by_status.READY)} tài liệu sẵn sàng</small></article>
        <article><span>Tài khoản</span><strong>{number(metrics.total_users)}</strong><small>Toàn hệ thống</small></article>
        <article><span>Lượt hỏi</span><strong>{number(metrics.total_queries)}</strong><small>Lịch sử hiện được lưu</small></article>
        <article><span>Phản hồi câu trả lời</span><strong>{number(metrics.feedback.helpful + metrics.feedback.not_helpful)}</strong><small>{number(metrics.feedback.helpful)} đánh giá hữu ích</small></article>
        <article><span>Người đọc trong {periodLabel(days)}</span><strong>{readership ? number(readership.unique_readers) : "—"}</strong><small>Tài khoản khác nhau đã mở tài liệu</small></article>
        <article><span>Tài liệu được đọc trong {periodLabel(days)}</span><strong>{readership ? number(readership.documents_viewed) : "—"}</strong><small>Chỉ tính tài liệu đang sẵn sàng</small></article>
      </div>
    </>}
      <section className="dashboard-popular" aria-labelledby="dashboard-popular-title" aria-busy={loading}>
        <div className="dashboard-section-heading"><div><span className="dashboard-kicker">ĐANG ĐƯỢC QUAN TÂM</span><h2 id="dashboard-popular-title">Tài liệu được xem nhiều nhất</h2><p>Top 10 trong {periodLabel(days)} gần nhất, xếp theo số người xem khác nhau.</p></div><div className="dashboard-period-controls"><select className="dashboard-period" aria-label="Khoảng thời gian thống kê" value={days} onChange={(event) => setDays(Number(event.target.value) as PeriodDays)}><option value={7}>7 ngày</option><option value={30}>30 ngày</option><option value={365}>1 năm</option></select><button type="button" className="btn-secondary dashboard-refresh" disabled={loading} aria-label="Làm mới Dashboard" aria-busy={loading} title={loading ? "Đang tải…" : "Làm mới"} onClick={() => setRevision((value) => value + 1)}>{loading ? "Đang tải…" : "Làm mới"}</button></div></div>
        {!readership ? <p className="dashboard-empty">{error ? "Chưa thể tải số liệu. Hãy thử làm mới." : "Đang tải bảng xếp hạng…"}</p> : readership?.popular_documents.length ? <div className="dashboard-table-scroll" role="region" aria-label="Bảng tài liệu được xem nhiều nhất" tabIndex={0}><table className="dashboard-popular-table"><thead><tr><th scope="col">Hạng</th><th scope="col">Tài liệu</th><th scope="col">Định dạng</th><th scope="col">Người xem</th><th scope="col">Lần mở gần nhất</th></tr></thead><tbody>{readership.popular_documents.map((document, index) => <tr key={document.document_id}><td><span className={`dashboard-rank${index < 3 ? " is-leading" : ""}`}>{index + 1}</span></td><th scope="row"><Link href={`/admin/documents/${document.document_id}`}>{document.title}</Link>{document.document_code && <small>{document.document_code}</small>}</th><td>{document.file_type}</td><td className="dashboard-viewer-count">{number(document.viewer_count)}</td><td><time dateTime={document.last_opened_at}>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(document.last_opened_at))}</time></td></tr>)}</tbody></table></div> : <p className="dashboard-empty">Chưa có lượt mở tài liệu nội bộ trong khoảng thời gian này.</p>}
        <p className="dashboard-data-note">Mỗi tài khoản được tính một lần cho mỗi tài liệu. Không bao gồm lượt xem ẩn danh qua liên kết chia sẻ hoặc tài liệu đã xóa; chỉ thống kê tài liệu đang sẵn sàng.</p>
      </section>
      {metrics && <div className="metrics-charts">
        <MetricBarChart title="Tài liệu theo trạng thái" items={Object.entries(metrics.documents_by_status).map(([label, value]) => ({ label: statusLabels[label as keyof typeof statusLabels], value }))} />
        <MetricBarChart title="Đánh giá câu trả lời" items={[{ label: "Hữu ích", value: metrics.feedback.helpful }, { label: "Chưa hữu ích", value: metrics.feedback.not_helpful }]} />
      </div>}
  </AdminLayout>;
}

function MetricBarChart({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return <section className="metrics-chart" aria-label={title}>
    <h3>{title}</h3>
    <div className="metrics-chart-rows">{items.map((item) => <div className="metrics-chart-row" key={item.label}>
      <span className="metrics-chart-label">{item.label}</span>
      <span className="metrics-chart-track" role="progressbar" aria-label={item.label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={item.value}><span style={{ width: `${Math.max(item.value > 0 ? 3 : 0, (item.value / max) * 100)}%` }} /></span>
      <strong>{item.value.toLocaleString("vi-VN")}</strong>
    </div>)}</div>
  </section>;
}
