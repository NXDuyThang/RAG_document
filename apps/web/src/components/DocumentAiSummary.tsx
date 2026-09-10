interface SummaryDocument {
  status?: string;
  ai_summary?: string | null;
  ai_summary_status?: "PENDING" | "READY" | "FAILED" | "DISABLED";
}

export default function DocumentAiSummary({ document }: { document: SummaryDocument }) {
  if (document.ai_summary_status === "DISABLED") return null;
  const summaryReady = document.status === "READY" && document.ai_summary_status === "READY" && document.ai_summary;
  return <section className="document-ai-summary" aria-labelledby="document-ai-summary-heading">
    <div><span aria-hidden="true">✦</span><h3 id="document-ai-summary-heading">Tóm tắt nhanh bằng AI</h3></div>
    {summaryReady
      ? <p>{document.ai_summary}</p>
      : document.status === "READY" && document.ai_summary_status === "FAILED"
        ? <p className="document-ai-summary-state">Chưa thể tạo tóm tắt. Nội dung tài liệu vẫn sẵn sàng để đọc.</p>
        : <p className="document-ai-summary-state">AI đang tạo bản tóm tắt sau khi xử lý tài liệu.</p>}
  </section>;
}
