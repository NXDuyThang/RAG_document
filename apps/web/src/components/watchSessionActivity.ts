import { SESSION_IDLE_TIMEOUT_MS } from "@document-rag/contracts";
import { expireSession, readSessionActivity, startSessionActivity } from "./sessionRecovery";

const interactionEvents = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
const heartbeatInterval = 15_000;

export function watchSessionActivity(): (() => void) | undefined {
  const storage = window.sessionStorage;
  const token = storage.getItem("access_token");
  if (!token) return;
  const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1").replace(/\/$/, "");
  let lastActivity = readSessionActivity(storage) ?? startSessionActivity(storage);
  let lastPersistedActivity = lastActivity;
  let lastSentActivity = lastActivity;
  let lastSentAt = 0;
  let idleTimer: number | undefined;
  let heartbeatTimer: number | undefined;
  let stopped = false;
  const stillCurrent = () => !stopped && storage.getItem("access_token") === token;

  function checkIdle() {
    window.clearTimeout(idleTimer);
    if (!stillCurrent()) return false;
    const remaining = SESSION_IDLE_TIMEOUT_MS - (Date.now() - lastActivity);
    if (remaining <= 0) {
      expireSession("idle");
      return false;
    }
    idleTimer = window.setTimeout(checkIdle, remaining);
    return true;
  }

  function sendActivity() {
    window.clearTimeout(heartbeatTimer);
    heartbeatTimer = undefined;
    if (!stillCurrent() || lastActivity === lastSentActivity || !checkIdle()) return;
    lastSentAt = Date.now();
    lastSentActivity = lastActivity;
    void fetch(`${apiBase}/auth/session/activity`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ activity_age_ms: lastSentAt - lastActivity }),
      keepalive: true,
    }).then(response => {
      if (response.status === 401 && stillCurrent()) expireSession();
    }).catch(() => { /* A later interaction can send the next update. */ });
  }

  function recordActivity(event: Event) {
    if (!event.isTrusted || document.visibilityState === "hidden" || !stillCurrent()) return;
    const now = Date.now();
    if (now - lastActivity >= SESSION_IDLE_TIMEOUT_MS) {
      expireSession("idle");
      return;
    }
    // A single timestamp write per second is enough. The timer checks the live deadline.
    if (now - lastPersistedActivity >= 1000) lastPersistedActivity = startSessionActivity(storage, now);
    lastActivity = now;
    if (heartbeatTimer === undefined) {
      const delay = heartbeatInterval - (now - lastSentAt);
      if (delay <= 0) sendActivity();
      else heartbeatTimer = window.setTimeout(sendActivity, delay);
    }
  }

  // Persist the final interaction before a reload or a full-page navigation.
  function persistActivity() {
    if (!stillCurrent()) return;
    startSessionActivity(storage, lastActivity);
    sendActivity();
  }

  if (!checkIdle()) return;
  for (const type of interactionEvents) window.addEventListener(type, recordActivity, { capture: true, passive: true });
  document.addEventListener("visibilitychange", checkIdle);
  window.addEventListener("pageshow", checkIdle);
  window.addEventListener("pagehide", persistActivity);
  return () => {
    stopped = true;
    window.clearTimeout(idleTimer);
    window.clearTimeout(heartbeatTimer);
    for (const type of interactionEvents) window.removeEventListener(type, recordActivity, true);
    document.removeEventListener("visibilitychange", checkIdle);
    window.removeEventListener("pageshow", checkIdle);
    window.removeEventListener("pagehide", persistActivity);
  };
}
