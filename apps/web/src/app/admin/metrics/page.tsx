"use client";

import { useEffect, useState } from "react";
import type { AdminMetricsDto } from "@document-rag/contracts";
import AdminLayout from "../../../components/AdminLayout";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function AdminMetricsPage() {
  const [metrics, setMetrics] = useState<AdminMetricsDto>();
  const [error, setError] = useState("");
  useEffect(() => {
    const token = sessionStorage.getItem("access_token") ?? "";
    void fetch(`${apiBase}/admin/metrics`, { headers: { authorization: `Bearer ${token}` } }).then(async (response) => { if (!response.ok) throw new Error(); setMetrics((await response.json() as { data: AdminMetricsDto }).data); }).catch(() => setError("Không thể tải số liệu quản trị."));
  }, []);
  return <AdminLayout title="Số liệu hệ thống" activePath="/admin/metrics">
    {error && <p className="error" role="alert">{error}</p>}
    {metrics && <div className="metrics-grid">
      <article><span>Người dùng</span><strong>{metrics.total_users}</strong></article><article><span>Lượt hỏi</span><strong>{metrics.total_queries}</strong></article><article><span>Phản hồi hữu ích</span><strong>{metrics.feedback.helpful}</strong></article><article><span>Phản hồi chưa hữu ích</span><strong>{metrics.feedback.not_helpful}</strong></article>
      {Object.entries(metrics.documents_by_status).map(([status, count]) => <article key={status}><span>Tài liệu {status}</span><strong>{count}</strong></article>)}
    </div>}
  </AdminLayout>;
}
