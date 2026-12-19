type BrowserStorage = Pick<Window, "localStorage">;

function storageKey(owner: string, documentId: string): string {
  return `document.qa.session.${owner}.${documentId}`;
}

export function readDocumentChatSession(browser: BrowserStorage, owner: string, documentId: string): string | undefined {
  try {
    const sessionId = browser.localStorage.getItem(storageKey(owner, documentId));
    return sessionId && /^[a-f0-9]{32}$/u.test(sessionId) ? sessionId : undefined;
  } catch { return undefined; }
}

export function rememberDocumentChatSession(browser: BrowserStorage, owner: string, documentId: string, sessionId: string): void {
  try { browser.localStorage.setItem(storageKey(owner, documentId), sessionId); }
  catch { /* The current session still works when browser storage is disabled. */ }
}

export function forgetDocumentChatSession(browser: BrowserStorage, owner: string, documentId: string, sessionId: string): void {
  try {
    const key = storageKey(owner, documentId);
    if (browser.localStorage.getItem(key) === sessionId) browser.localStorage.removeItem(key);
  } catch { /* Browser storage may be disabled. */ }
}
