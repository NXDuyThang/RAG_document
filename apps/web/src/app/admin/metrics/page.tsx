"use client";

import { useEffect, useState } from "react";
import type { AdminMetricsDto } from "@document-rag/contracts";
import AdminLayout from "../../../components/AdminLayout";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function AdminMetricsPage() {
  const [metrics, setMetrics] = useState<AdminMetricsDto>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const token = sessionStorage.getItem("access_token") ?? "";
    void fetch(`${apiBase}/admin/metrics`, { headers: { authorization: `Bearer ${token}` } }).then(async (response) => { if (!response.ok) throw new Error(); setMetrics((await response.json() as { data: AdminMetricsDto }).data); }).catch(() => setError("Không thể tải số liệu quản trị.")).finally(() => setLoading(false));
  }, []);
  return <AdminLayout title="Số liệu hệ thống" activePath="/admin/metrics">
    {error && <p className="error" role="alert">{error}</p>}
    {loading && <p role="status">Đang tải số liệu…</p>}
    {metrics && <>
      <div className="metrics-summary">
        <article><span>Người dùng</span><strong>{metrics.total_users.toLocaleString("vi-VN")}</strong></article>
        <article><span>Lượt hỏi</span><strong>{metrics.total_queries.toLocaleString("vi-VN")}</strong></article>
      </div>
      <div className="metrics-charts">
        <MetricBarChart title="Tài liệu theo trạng thái" items={Object.entries(metrics.documents_by_status).map(([label, value]) => ({ label, value }))} />
        <MetricBarChart title="Đánh giá câu trả lời" items={[{ label: "Hữu ích", value: metrics.feedback.helpful }, { label: "Chưa hữu ích", value: metrics.feedback.not_helpful }]} />
      </div>
    </>}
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
