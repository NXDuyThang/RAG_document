"use client";
import { useEffect, useState } from "react";

export default function UploadFileField({required, disabled}: {required: boolean; disabled?: boolean}) {
  const [limit, setLimit] = useState<number>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
    void fetch(api + "/upload-limits", { signal: controller.signal, headers: {
      authorization: "Bearer " + sessionStorage.getItem("access_token")
    }}).then(async response => {
      if (response.ok) setLimit((await response.json()).data.max_bytes);
    }).catch(() => { /* Server enforces the limit even if the hint is unavailable. */ });
    return () => controller.abort();
  }, []);
  return <>
    <span className="file-choice">Chọn tệp
      <input name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.md" required={required} disabled={disabled}
        onChange={event => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          const issue = !file ? "" : !file.size ? "Tệp trống." : !/\.(pdf|docx?|xlsx?|txt|md)$/iu.test(file.name)
            ? "Định dạng không được hỗ trợ." : limit && file.size > limit ? "Tệp vượt quá dung lượng cho phép." : "";
          input.setCustomValidity(issue);
          setName(file?.name ?? "");
          setError(issue);
        }} />
    </span>
    <span>{name || "Chưa chọn tệp"}</span>
    <small>PDF, Word, Excel, TXT hoặc MD (UTF-8){limit ? " · Tối đa " + (limit / 1048576).toLocaleString("vi-VN") + " MB" : ""}</small>
    {error && <span role="alert">{error}</span>}
  </>;
}
