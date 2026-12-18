/** Fit a verified turn into a serialized prompt budget; history is context, not evidence. */
export function fitHistoryEntry(entry: Record<string, unknown>, budget: number, answerLimit: number): Record<string, unknown> | undefined {
  if (budget < 2) return undefined;
  const answer = typeof entry.answer === "string" ? entry.answer : undefined;
  if (answer === undefined) return JSON.stringify(entry).length <= budget ? entry : undefined;
  const capped = answer.slice(0, Math.max(0, answerLimit)).replace(/[\uD800-\uDBFF]$/u, "");
  const candidate = { ...entry, answer: capped, ...(capped.length < answer.length ? { answer_truncated: true } : {}) };
  if (JSON.stringify(candidate).length <= budget) return candidate;
  const base = { ...entry, answer: "", answer_truncated: true };
  if (JSON.stringify(base).length > budget) {
    const withoutAnswer = { ...entry };
    delete withoutAnswer.answer;
    const omitted = { ...withoutAnswer, answer_truncated: true };
    return JSON.stringify(omitted).length <= budget ? omitted : undefined;
  }
  let low = 0, high = capped.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const text = capped.slice(0, middle).replace(/[\uD800-\uDBFF]$/u, "");
    if (JSON.stringify({ ...base, answer: text }).length <= budget) low = middle;
    else high = middle - 1;
  }
  return { ...base, answer: capped.slice(0, low).replace(/[\uD800-\uDBFF]$/u, "") };
}
