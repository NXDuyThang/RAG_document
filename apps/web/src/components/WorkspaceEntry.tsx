"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { buildLoginUrl, currentProtectedDestination, workspaceDestination } from "./authNavigation";
import { tokenNavigationRole } from "./sessionRecovery";

// These pages redirect on the server. Their destination performs the session check.
const redirectOnlyPaths = new Set(["/search", "/history", "/admin/search", "/admin/history"]);

export default function WorkspaceEntry({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const protectedPath = redirectOnlyPaths.has(pathname)
    ? null
    : currentProtectedDestination({ pathname, search: "", hash: "" });
  const [readyPath, setReadyPath] = useState<string | null>(null);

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

  return !protectedPath || readyPath === protectedPath ? children : null;
}
