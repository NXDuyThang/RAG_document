"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { SESSION_IDLE_TIMEOUT_MS } from "@document-rag/contracts";
import { buildLoginUrl, currentProtectedDestination, workspaceDestination } from "./authNavigation";
import { expireSession, readSessionActivity, tokenNavigationRole } from "./sessionRecovery";
import { watchSessionActivity } from "./watchSessionActivity";
import { workspaceApiBase, workspaceSessionFetch } from "./workspaceSessionFetch";

// These pages redirect on the server. Their destination performs the session check.
const redirectOnlyPaths = new Set(["/search", "/history", "/admin/search", "/admin/history"]);

export default function WorkspaceEntry({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const protectedPath = redirectOnlyPaths.has(pathname)
    ? null
    : currentProtectedDestination({ pathname, search: "", hash: "" });
  const [readyPath, setReadyPath] = useState<string | null>(null);
  const inWorkspace = Boolean(protectedPath);

  useEffect(() => {
    if (!protectedPath) {
      setReadyPath(null);
      return;
    }

    const location = window.location;
    const token = sessionStorage.getItem("access_token");
    if (!token) {
      location.replace(buildLoginUrl(location));
      return;
    }
    const lastActivity = readSessionActivity(sessionStorage);
    if (lastActivity !== null && Date.now() - lastActivity >= SESSION_IDLE_TIMEOUT_MS) {
      expireSession("idle");
      return;
    }

    const current = currentProtectedDestination(location);
    if (current) {
      const destination = workspaceDestination(current, tokenNavigationRole(token));
      if (destination !== current) {
        location.replace(destination);
        return;
      }
    }
    setReadyPath(protectedPath);
  }, [protectedPath]);
  useEffect(() => {
    if (!inWorkspace) return;
    const originalFetch = window.fetch;
    const sessionFetch = workspaceSessionFetch(originalFetch.bind(window), () => sessionStorage.getItem("access_token"), expireSession, new URL(workspaceApiBase, window.location.href), window.location.href);
    window.fetch = sessionFetch;
    const stopWatching = watchSessionActivity();
    return () => {
      stopWatching?.();
      if (window.fetch === sessionFetch) window.fetch = originalFetch;
    };
  }, [inWorkspace]);

  return !protectedPath || readyPath === protectedPath ? children : null;
}
