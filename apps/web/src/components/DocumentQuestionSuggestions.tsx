"use client";

import { useEffect, useState } from "react";
import type { DocumentQuestionSuggestionsResponse } from "@document-rag/contracts";
import AnimatedIcon from "./AnimatedIcon";
import QuestionPrompts from "./QuestionPrompts";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
export default function DocumentQuestionSuggestions({ documentId, token, onSelect, disabled }: { documentId: string; token: string; onSelect: (question: string) => void; disabled?: boolean }) {
  const key = `${documentId}:${token}`;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; questions: string[]; error?: string }>();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController(); let active = true;
    setLoading(true); setResult(undefined);
    void fetch(`${apiBase}/documents/${documentId}/question-suggestions`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: "{}", cache: "no-store", signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error(response.status === 429 ? "AI đang bận. Bạn vẫn có thể nhập câu hỏi trực tiếp." : "Chưa tạo được gợi ý. Bạn vẫn có thể nhập câu hỏi trực tiếp.");
      const body = await response.json() as DocumentQuestionSuggestionsResponse;
      if (!Array.isArray(body.data?.questions) || !body.data.questions.every(q => typeof q === "string")) throw new Error("Chưa tạo được gợi ý.");
      if (active) setResult({ key, questions: body.data.questions });
    }).catch(reason => { if (active) setResult({ key, questions: [], error: reason instanceof Error ? reason.message : "Chưa tạo được gợi ý." }); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [attempt, documentId, key, token]);
  const current = result?.key === key ? result : undefined;
  return <section className="document-question-suggestions" aria-label="Câu hỏi gợi ý từ tài liệu">
    {loading || !current ? <p className="document-question-suggestions-state" role="status"><span className="document-action-spinner"><AnimatedIcon name="reload" size={18} /></span>AI đang đọc tài liệu để gợi ý câu hỏi…</p>
      : current.error ? <div className="document-question-suggestions-state"><p role="status">{current.error}</p><button type="button" className="btn-secondary" disabled={disabled} onClick={() => setAttempt(value => value + 1)}>Thử lại gợi ý</button></div>
        : current.questions.length ? <QuestionPrompts draft prompts={current.questions.map(text => ({ text }))} disabled={disabled} onSelect={onSelect} />
          : <p role="status">Tài liệu chưa có đủ nội dung để tạo gợi ý. Bạn có thể nhập câu hỏi bên dưới.</p>}
  </section>;
}
