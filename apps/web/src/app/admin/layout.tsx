"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function AdminGuard({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [allowed, setAllowed] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const token = sessionStorage.getItem("access_token");
    setFailed(false);
    setAllowed(undefined);
    if (!token) {
      router.replace("/login");
      return;
    }
    async function verify() {
      try {
        const response = await fetch(api + "/auth/me", {
          headers: { authorization: "Bearer " + token },
          cache: "no-store", signal: controller.signal,
        });
        const role = response.ok ? (await response.json()).data?.role : undefined;
        if (controller.signal.aborted) return;
        if (sessionStorage.getItem("access_token") !== token || response.status === 401) router.replace("/login");
        else if (role === "ADMIN") setAllowed(path);
        else if (role === "USER" || response.status === 403) router.replace("/documents");
        else setFailed(true);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    void verify();
    return () => {
      controller.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, [path, router]);

  if (failed) return <main role="alert">Không thể xác minh quyền quản trị. <button onClick={() => window.location.reload()}>Thử lại</button></main>;
  return allowed === path ? children : <main role="status">Đang xác minh quyền truy cập…</main>;
}
