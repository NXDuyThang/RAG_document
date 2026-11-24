import type { RagProgressStage, RagResponse } from "@document-rag/contracts";

const stages: RagProgressStage[] = ["understanding", "finding", "building_context", "generating", "checking"];
export const ragStageLabels: Record<RagProgressStage, string> = {
  understanding: "Đang xử lý câu hỏi",
  finding: "Đang tìm tài liệu", building_context: "Đang chuẩn bị ngữ cảnh",
  generating: "Đang tổng hợp câu trả lời", checking: "Đang kiểm tra nguồn trả lời",
};

export class RagRequestError extends Error {
  constructor(readonly status: number, readonly retryAfterSeconds?: number) { super("RAG request failed"); }
}

export function retryAfterSeconds(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000;
  return Number.isFinite(seconds) && seconds >= 0 ? Math.min(3600, Math.max(1, Math.ceil(seconds))) : undefined;
}

export async function readRagResponse(response: Response, progress: (stage: RagProgressStage) => void): Promise<RagResponse> {
  if (!response.ok) throw new RagRequestError(response.status, retryAfterSeconds(response.headers.get("Retry-After")));
  if (!response.headers.get("content-type")?.includes("text/event-stream")) return response.json() as Promise<RagResponse>;
  if (!response.body) throw new Error("Missing stream");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (frame.startsWith(":")) continue;
        const event = /^event: (.+)$/m.exec(frame)?.[1];
        const data = /^data: (.+)$/m.exec(frame)?.[1];
        if (!data) continue;
        const payload = JSON.parse(data) as { stage?: RagProgressStage; status?: number; data?: RagResponse["data"] };
        if (event === "progress" && payload.stage && stages.includes(payload.stage)) progress(payload.stage);
        if (event === "failure") throw new RagRequestError(payload.status ?? 503);
        if (event === "result") {
          if (!payload.data || typeof payload.data.answer !== "string" || !Array.isArray(payload.data.citations)) throw new Error("Invalid result");
          return { data: payload.data };
        }
      }
      if (buffer.length > 2_000_000) throw new Error("Stream too large");
      if (done) throw new Error("Stream ended before a verified answer");
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}
