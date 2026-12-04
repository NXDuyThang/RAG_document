import type { ProcessingProgressDto } from "@document-rag/contracts";

const stages: Record<ProcessingProgressDto["stage"], string> = {
  READING: "Đọc tệp", EXTRACTING: "Bóc tách nội dung", NORMALIZING: "Sắp xếp cấu trúc",
  CHUNKING: "Chia đoạn nội dung", EMBEDDING: "Lập chỉ mục", SUMMARIZING: "Tạo tóm tắt", COMPLETED: "Hoàn tất",
};

export default function DocumentProcessingStatus({ status, progress }: { status: string; progress?: ProcessingProgressDto | null }) {
  const active = status === "PENDING" || status === "PROCESSING";
  const percent = status === "READY" ? 100 : status === "PENDING" ? 0 : progress ? Math.max(0, Math.min(99, Math.floor(progress.percent))) : undefined;
  const label = status === "PENDING_REVIEW" ? "Chờ duyệt" : status === "REJECTED" ? "Đã từ chối" : status === "WITHDRAWN" ? "Đã hủy gửi" : status === "READY" ? "Sẵn sàng" : status === "FAILED" ? "Xử lý thất bại" : status === "PENDING" ? "Đang chờ" : "Đang xử lý";
  return <div className={`document-processing-status${active ? " is-processing" : ""}`}>
    <div className="document-processing-status-line"><span className={`badge ${status === "READY" ? "active" : status === "FAILED" ? "locked" : "inactive"}`}>{label}</span>{percent !== undefined && <span className="document-processing-percent" title={active ? "Tiến độ ước tính theo công đoạn; không phải thời gian còn lại" : undefined}>{percent}%</span>}</div>
    {active && <>
      <progress max={100} value={percent} aria-label="Tiến độ phân tích tài liệu (ước tính)" />
      <small>{status === "PENDING" ? "Tác vụ đang trong hàng đợi" : progress ? stages[progress.stage] : "Đang khởi tạo"}{status === "PROCESSING" && progress?.completed_units !== undefined && <span> · {progress.completed_units}{progress.total_units !== undefined ? `/${progress.total_units} đoạn` : " trang"}</span>}</small>
    </>}
  </div>;
}
