"use client";

import { useEffect, useState } from "react";

export default function DocumentFileMetadata({ apiBase, id, token }: { apiBase: string; id: string; token: string }) {
  const [metadata, setMetadata] = useState<{ author: string | null; uploader: string | null }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(apiBase + "/documents/" + id + "/file-metadata", { cache: "no-store", signal: controller.signal, headers: { authorization: "Bearer " + token } })
      .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(body => { if (!controller.signal.aborted) setMetadata(body.data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [apiBase, id, token]);
  const unavailable = failed ? "Không tải được" : metadata ? "Chưa xác định" : "Đang đọc…";
  return <>
    <div><dt>Tác giả trong tệp</dt><dd>{metadata?.author ?? unavailable}</dd></div>
    <div><dt>Người tải phiên bản này</dt><dd>{metadata?.uploader ?? unavailable}</dd></div>
  </>;
}
