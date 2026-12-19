import { clearQuestionDraft, expireSession, readSessionActivity, restoreQuestionDraft, saveQuestionDraft, startSessionActivity, takeSessionNotice, tokenNavigationRole, tokenOwner, SESSION_EXPIRING_EVENT } from "../../../web/src/components/sessionRecovery";

const owner = "64a000000000000000000001";
const other = "64a000000000000000000002";
function storage(): Storage {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: (key) => { values.delete(key); }, clear: () => values.clear(), key: () => null, get length() { return values.size; } };
}

test("restores only the matching route/account draft, expires it and supports an anonymous draft", () => {
  const saved = storage();
  saveQuestionDraft(saved, "/ask", owner, "Câu hỏi đang viết", 1000);
  expect(restoreQuestionDraft(saved, "/documents/1", owner, 2000)).toBe("");
  expect(restoreQuestionDraft(saved, "/ask", owner, 2000)).toBe("Câu hỏi đang viết");
  expect(restoreQuestionDraft(saved, "/ask", other, 2000)).toBe("");
  expect(saved.length).toBe(0);
  saveQuestionDraft(saved, "/ask", owner, "Hết hạn", 1000);
  expect(restoreQuestionDraft(saved, "/ask", owner, 1_000_000)).toBe("");
  saveQuestionDraft(saved, "/ask", null, "Chưa đăng nhập", 1000);
  expect(restoreQuestionDraft(saved, "/ask", owner, 2000)).toBe("Chưa đăng nhập");
  clearQuestionDraft(saved); expect(saved.length).toBe(0);
});

test("tolerates unavailable/malformed storage and extracts only a UI partition from a JWT", () => {
  const broken = { getItem: () => { throw new Error("disabled"); }, setItem: () => { throw new Error("disabled"); }, removeItem: () => { throw new Error("disabled"); } } as unknown as Storage;
  expect(() => saveQuestionDraft(broken, "/ask", owner, "draft")).not.toThrow();
  expect(restoreQuestionDraft(broken, "/ask", owner)).toBe("");
  expect(takeSessionNotice(broken)).toBeNull();
  expect(tokenOwner(`header.${btoa(JSON.stringify({ sub: owner }))}.signature`)).toBe(owner);
  expect(tokenOwner("bad")).toBeNull();
});

test("restores a long draft without cutting off the question", () => {
  const saved = storage();
  const question = `${"Giải thích văn bản này. ".repeat(150)}Kèm hướng dẫn cho người mới.`;
  expect(question.length).toBeGreaterThan(3000);
  saveQuestionDraft(saved, "/ask", owner, question, 1000);
  expect(restoreQuestionDraft(saved, "/ask", owner, 2000)).toBe(question);
});

test("reads only a recognized role for workspace navigation", () => {
  const token = (role: unknown) => `header.${Buffer.from(JSON.stringify({ sub: owner, role })).toString("base64url")}.signature`;
  expect(tokenNavigationRole(token("ADMIN"))).toBe("ADMIN");
  expect(tokenNavigationRole(token("USER"))).toBe("USER");
  expect(tokenNavigationRole(token("unknown"))).toBeNull();
  expect(tokenNavigationRole("malformed")).toBeNull();
});

test("restores a draft for the same account when the general Ask route moves to Admin", () => {
  const saved = storage();
  saveQuestionDraft(saved, "/ask", owner, "Câu hỏi đang viết", 1000);
  expect(restoreQuestionDraft(saved, "/admin/ask", owner, 2000)).toBe("Câu hỏi đang viết");
  expect(restoreQuestionDraft(saved, "/admin/ask", other, 2000)).toBe("");
});

test("deduplicates expiry redirects, saves draft before clearing token and consumes one notice", () => {
  const saved = storage(); saved.setItem("access_token", "original");
  startSessionActivity(saved, 1000);
  expect(readSessionActivity(saved)).toBe(1000);
  const target = new EventTarget(); const replace = jest.fn();
  target.addEventListener(SESSION_EXPIRING_EVENT, () => {
    expect(saved.getItem("access_token")).toBe("original");
    saveQuestionDraft(saved, "/ask", owner, "Bản nháp mới nhất");
  });
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { dispatchEvent: (event: Event) => target.dispatchEvent(event), location: { pathname: "/ask", search: "", hash: "", replace } } });
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: saved });
  try {
    expireSession("idle"); expireSession();
    expect(replace).toHaveBeenCalledTimes(1); expect(replace).toHaveBeenCalledWith("/login?returnTo=%2Fask");
    expect(saved.getItem("access_token")).toBeNull();
    expect(readSessionActivity(saved)).toBeNull();
    expect(takeSessionNotice(saved)).toBe("idle"); expect(takeSessionNotice(saved)).toBeNull();
    expect(restoreQuestionDraft(saved, "/ask", owner)).toBe("Bản nháp mới nhất");
  } finally {
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor); else Reflect.deleteProperty(globalThis, "window");
    if (storageDescriptor) Object.defineProperty(globalThis, "sessionStorage", storageDescriptor); else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
