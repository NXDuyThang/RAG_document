import { DependencyUnavailableError } from "../../common/errors/httpErrors";

export type VieNeuFailure = "INVALID_INPUT" | "RUNTIME" | "TIMEOUT" | "PROCESS" | "AUDIO" | "QUEUE_FULL" | "QUEUE_TIMEOUT" | "CANCELLED";
const messages: Record<VieNeuFailure, string> = {
  INVALID_INPUT: "Giọng đọc hoặc nội dung VieNeu không hợp lệ",
  RUNTIME: "Không thể tạo âm thanh bằng VieNeu. Hãy kiểm tra runtime và model đã cài.",
  TIMEOUT: "VieNeu mất quá lâu để đọc một phần. Hãy giảm độ dài mỗi phần hoặc tăng thời gian xử lý.",
  PROCESS: "Không thể tạo âm thanh bằng VieNeu do tiến trình đọc bị gián đoạn. Bạn có thể thử lại.",
  AUDIO: "Không thể tạo âm thanh hợp lệ bằng VieNeu hoặc phần âm thanh vượt giới hạn dung lượng.",
  QUEUE_FULL: "VieNeu đang xử lý nhiều yêu cầu. Hãy thử lại khi tác vụ khác hoàn tất.",
  QUEUE_TIMEOUT: "Đã chờ VieNeu quá lâu. Hãy thử lại khi tác vụ khác hoàn tất.",
  CANCELLED: "Tác vụ tạo âm thanh đã hết hiệu lực hoặc quyền truy cập đã thay đổi.",
};
export class VieNeuSpeechError extends DependencyUnavailableError {
  constructor(readonly reason: VieNeuFailure) { super(messages[reason]); }
}
