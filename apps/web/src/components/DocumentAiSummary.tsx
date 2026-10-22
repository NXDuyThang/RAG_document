import AnimatedIcon from "./AnimatedIcon";
import type { ReactNode } from "react";

interface SummaryDocument {
  status?: string;
  ai_summary?: string | null;
  ai_summary_status?: "PENDING" | "READY" | "FAILED" | "DISABLED";
}

export default function DocumentAiSummary({ document, headingAction }: { document: SummaryDocument; headingAction?: ReactNode }) {
  if (document.ai_summary_status === "DISABLED") return null;
  const summaryReady = document.status === "READY" && document.ai_summary_status === "READY" && document.ai_summary;
  return <section className="document-ai-summary" aria-labelledby="document-ai-summary-heading">
    <div className="document-ai-summary-heading"><span aria-hidden="true"><AnimatedIcon name="chat" /></span><h3 id="document-ai-summary-heading">Tóm tắt bởi AI</h3>{headingAction}</div>
    {summaryReady
      ? <div className="document-ai-summary-content" aria-label="Văn bản tóm tắt">
          <p>{document.ai_summary}</p>
        </div>
      : document.status === "READY" && document.ai_summary_status === "FAILED"
        ? <p className="document-ai-summary-state">Chưa thể tạo tóm tắt. Nội dung tài liệu vẫn sẵn sàng để đọc.</p>
        : document.status === "PENDING" || document.status === "PROCESSING" || document.ai_summary_status === "PENDING"
          ? <p className="document-ai-summary-state">AI đang tạo bản tóm tắt sau khi xử lý tài liệu.</p>
          : <p className="document-ai-summary-state">Tài liệu chưa có văn bản tóm tắt.</p>}
  </section>;
}
