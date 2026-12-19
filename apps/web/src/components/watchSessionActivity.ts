import { SESSION_IDLE_TIMEOUT_MS } from "@document-rag/contracts";
import type { SessionActivityResponse } from "@document-rag/contracts";
import { expireSession, readSessionActivity, renewedAccessToken, startSessionActivity } from "./sessionRecovery";
import { workspaceApiBase } from "./workspaceSessionFetch";

const interactionEvents = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "click"] as const;
const heartbeatInterval = 15_000;

export function watchSessionActivity(): (() => void) | undefined {
  const storage = window.sessionStorage;
  const firstToken = storage.getItem("access_token");
  if (!firstToken) return;
  let token = firstToken;
  const rememberedActivity = readSessionActivity(storage);
  let lastActivity = rememberedActivity ?? startSessionActivity(storage);
  let lastPersistedActivity = lastActivity;
  let confirmedActivity = rememberedActivity === null ? lastActivity : lastActivity - 1;
  let lastSentAt = 0;
  let idleTimer: number | undefined;
  let heartbeatTimer: number | undefined;
  let sending = false;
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

  async function sendActivity() {
    window.clearTimeout(heartbeatTimer);
    heartbeatTimer = undefined;
    if (sending || !stillCurrent() || lastActivity <= confirmedActivity || !checkIdle()) return;
    lastSentAt = Date.now();
    const activity = lastActivity;
    sending = true;
    try {
      const response = await fetch(`${workspaceApiBase}/auth/session/activity`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ activity_age_ms: Math.max(0, lastSentAt - activity) }),
        keepalive: true, signal: AbortSignal.timeout(heartbeatInterval),
      });
      if (!stillCurrent()) return;
      if (response.status === 401) { expireSession(); return; }
      if (!response.ok) return;
      if (response.status === 200) {
        const { data } = await response.json() as SessionActivityResponse;
        if (!stillCurrent() || !checkIdle()) return;
        if (typeof data?.access_token !== "string" || !renewedAccessToken(token, data.access_token)) return;
        storage.setItem("access_token", data.access_token);
        token = data.access_token;
      }
      confirmedActivity = activity;
    } catch { /* Retry a pending interaction while it is still within the idle window. */ }
    finally { sending = false; scheduleActivity(); }
  }

  function scheduleActivity() {
    if (!stillCurrent() || sending || heartbeatTimer !== undefined || lastActivity <= confirmedActivity) return;
    const delay = heartbeatInterval - (Date.now() - lastSentAt);
    if (delay <= 0) void sendActivity();
    else heartbeatTimer = window.setTimeout(sendActivity, delay);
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
    scheduleActivity();
  }

  // Persist the final interaction before a reload or a full-page navigation.
  function persistActivity() {
    if (!stillCurrent()) return;
    startSessionActivity(storage, lastActivity);
    void sendActivity();
  }

  if (!checkIdle()) return;
  for (const type of interactionEvents) window.addEventListener(type, recordActivity, { capture: true, passive: true });
  document.addEventListener("visibilitychange", checkIdle);
  window.addEventListener("pageshow", checkIdle);
  window.addEventListener("pagehide", persistActivity);
  scheduleActivity();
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
