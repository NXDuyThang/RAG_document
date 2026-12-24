"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminMetricsDto } from "@document-rag/contracts";
import AdminLayout from "../../../components/AdminLayout";
import AnimatedIcon, { type AnimatedIconName } from "../../../components/AnimatedIcon";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const statusLabels = { PENDING: "Chờ xử lý", PROCESSING: "Đang xử lý", READY: "Sẵn sàng", FAILED: "Xử lý lỗi" };
const number = (value: number) => value.toLocaleString("vi-VN");
type PeriodDays = AdminMetricsDto["document_readership"]["period_days"];
const periodLabel = (days: PeriodDays) => days === 365 ? "1 năm" : `${days} ngày`;
type MetricCard = { label: string; value: string; detail: string; icon: AnimatedIconName; tone: string };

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
  const summaryCards: MetricCard[] = metrics ? [
    { label: "Tổng tài liệu", value: number(Object.values(metrics.documents_by_status).reduce((sum, value) => sum + value, 0)), detail: `${number(metrics.documents_by_status.READY)} tài liệu sẵn sàng`, icon: "document", tone: "blue" },
    { label: "Tài khoản", value: number(metrics.total_users), detail: "Toàn hệ thống", icon: "user", tone: "green" },
    { label: "Lượt hỏi", value: number(metrics.total_queries), detail: "Lịch sử hiện được lưu", icon: "chat", tone: "violet" },
    { label: "Phản hồi câu trả lời", value: number(metrics.feedback.helpful + metrics.feedback.not_helpful), detail: `${number(metrics.feedback.helpful)} đánh giá hữu ích`, icon: "check", tone: "amber" },
  ] : [];
  const readershipCards: MetricCard[] = [
    { label: `Người đọc trong ${periodLabel(days)}`, value: readership ? number(readership.unique_readers) : "—", detail: "Tài khoản khác nhau đã mở tài liệu", icon: "eye", tone: "rose" },
    { label: `Tài liệu được đọc trong ${periodLabel(days)}`, value: readership ? number(readership.documents_viewed) : "—", detail: "Chỉ tính tài liệu đang sẵn sàng", icon: "chart", tone: "green" },
  ];
  return <AdminLayout title="Tổng quan" activePath="/admin/metrics" hideTitle>
    <div className="admin-workspace-page dashboard-shell">
    <header className="admin-page-intro">
      <div className="admin-page-title">
        <span className="admin-page-icon"><AnimatedIcon name="chart" size={25} /></span>
        <div><h1>Tổng quan</h1><p>Tổng quan kho tài liệu, hỏi đáp và lượt đọc nội bộ.</p></div>
      </div>
      <button type="button" className="admin-page-button" disabled={loading} aria-label="Làm mới tổng quan" aria-busy={loading} onClick={() => setRevision((value) => value + 1)}><AnimatedIcon name="reload" size={18} />{loading ? "Đang tải…" : "Làm mới"}</button>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    {loading && !metrics && <p className="dashboard-loading" role="status">Đang tải số liệu…</p>}
    {metrics && <>
      <section className="dashboard-group" aria-labelledby="dashboard-overview-title">
        <h2 className="sr-only" id="dashboard-overview-title">Chỉ số hệ thống</h2>
        <MetricCards cards={summaryCards} />
      </section>
      <div className="metrics-charts">
        <MetricBarChart title="Tài liệu theo trạng thái" icon="document" items={Object.entries(statusLabels).map(([status, label]) => ({ label, value: metrics.documents_by_status[status as keyof typeof statusLabels] }))} />
        <MetricBarChart title="Đánh giá câu trả lời" icon="like" items={[{ label: "Hữu ích", value: metrics.feedback.helpful }, { label: "Chưa hữu ích", value: metrics.feedback.not_helpful }]} />
      </div>
    </>}
    <section className="dashboard-group" aria-labelledby="dashboard-readership-title">
      <div className="dashboard-section-heading">
        <h2 id="dashboard-readership-title">Lượt đọc tài liệu</h2>
        <div className="dashboard-period-controls"><label htmlFor="dashboard-period">Khoảng thống kê</label><select id="dashboard-period" className="dashboard-period" value={days} onChange={(event) => setDays(Number(event.target.value) as PeriodDays)}><option value={7}>7 ngày gần nhất</option><option value={30}>30 ngày gần nhất</option><option value={365}>1 năm gần nhất</option></select></div>
      </div>
      {metrics && <MetricCards cards={readershipCards} />}
      <section className="dashboard-popular" aria-labelledby="dashboard-popular-title" aria-busy={loading}>
        <div className="dashboard-section-heading"><div><h3 id="dashboard-popular-title"><AnimatedIcon name="eye" size={19} />Tài liệu được xem nhiều nhất</h3><p>10 tài liệu đứng đầu theo số người xem khác nhau.</p></div></div>
        {!readership ? <p className="dashboard-empty">{error ? "Chưa thể tải số liệu. Hãy thử làm mới." : "Đang tải bảng xếp hạng…"}</p> : readership?.popular_documents.length ? <div className="dashboard-table-scroll" role="region" aria-label="Bảng tài liệu được xem nhiều nhất" tabIndex={0}><table className="dashboard-popular-table"><thead><tr><th scope="col">Hạng</th><th scope="col">Tài liệu</th><th scope="col">Định dạng</th><th scope="col">Người xem</th><th scope="col">Lần mở gần nhất</th></tr></thead><tbody>{readership.popular_documents.map((document, index) => <tr key={document.document_id}><td><span className="dashboard-rank" data-medal={["gold", "silver", "bronze"][index]}>{index + 1}</span></td><th scope="row"><Link href={`/admin/documents/${document.document_id}`}>{document.title}</Link>{document.document_code && <small>{document.document_code}</small>}</th><td>{document.file_type}</td><td className="dashboard-viewer-count">{number(document.viewer_count)}</td><td><time dateTime={document.last_opened_at}>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(document.last_opened_at))}</time></td></tr>)}</tbody></table></div> : <p className="dashboard-empty">Chưa có lượt mở tài liệu nội bộ trong khoảng thời gian này.</p>}
        <p className="dashboard-data-note">Mỗi tài khoản được tính một lần cho mỗi tài liệu. Không bao gồm lượt xem ẩn danh qua liên kết chia sẻ hoặc tài liệu đã xóa; chỉ thống kê tài liệu đang sẵn sàng.</p>
      </section>
    </section>
    </div>
  </AdminLayout>;
}

function MetricCards({ cards }: { cards: MetricCard[] }) {
  return <div className="metrics-summary">{cards.map((card) => <article key={card.label}>
    <div className="dashboard-metric-heading"><span className={`dashboard-metric-icon is-${card.tone}`}><AnimatedIcon name={card.icon} size={19} /></span><h3>{card.label}</h3></div>
    <strong>{card.value}</strong><small>{card.detail}</small>
  </article>)}</div>;
}

function MetricBarChart({ title, icon, items }: { title: string; icon: AnimatedIconName; items: { label: string; value: number }[] }) {
  const total = items.reduce((count, item) => count + item.value, 0);
  return <section className="metrics-chart" aria-label={title}>
    <div className="metrics-chart-heading"><h2><AnimatedIcon name={icon} size={19} />{title}</h2><span className="metrics-chart-total" aria-label={`Tổng ${number(total)}`}>{number(total)}</span></div>
    <div className="metrics-chart-rows">{items.map((item) => <div className="metrics-chart-row" key={item.label}>
      <span className="metrics-chart-label">{item.label}</span>
      <span className="metrics-chart-track" aria-hidden="true"><span style={{ width: `${total ? (item.value / total) * 100 : 0}%` }} /></span>
      <strong>{item.value.toLocaleString("vi-VN")}</strong>
    </div>)}</div>
  </section>;
}
