import { forgetDocumentChatSession, readDocumentChatSession, rememberDocumentChatSession } from "../../../web/src/components/documentChatSession";

const owner = "user-a";
const documentId = "document-a";
const first = "1".repeat(32);
const second = "2".repeat(32);

function browser() {
  const values = new Map<string, string>();
  return {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    } as Storage,
  };
}

test("restores a session only for the same account and document", () => {
  const client = browser();
  rememberDocumentChatSession(client, owner, documentId, first);
  expect(readDocumentChatSession(client, owner, documentId)).toBe(first);
  expect(readDocumentChatSession(client, owner, "document-b")).toBeUndefined();
  expect(readDocumentChatSession(client, "user-b", documentId)).toBeUndefined();
});

test("Hỏi mới forgets the current session without clearing a newer session from another tab", () => {
  const client = browser();
  rememberDocumentChatSession(client, owner, documentId, first);
  rememberDocumentChatSession(client, owner, documentId, second);
  forgetDocumentChatSession(client, owner, documentId, first);
  expect(readDocumentChatSession(client, owner, documentId)).toBe(second);
  forgetDocumentChatSession(client, owner, documentId, second);
  expect(readDocumentChatSession(client, owner, documentId)).toBeUndefined();
});

test("ignores invalid stored IDs and unavailable browser storage", () => {
  const client = browser();
  rememberDocumentChatSession(client, owner, documentId, "invalid session");
  expect(readDocumentChatSession(client, owner, documentId)).toBeUndefined();
  const blocked = { get localStorage(): Storage { throw new Error("Storage blocked"); } };
  expect(readDocumentChatSession(blocked, owner, documentId)).toBeUndefined();
  expect(() => rememberDocumentChatSession(blocked, owner, documentId, first)).not.toThrow();
  expect(() => forgetDocumentChatSession(blocked, owner, documentId, first)).not.toThrow();
});
