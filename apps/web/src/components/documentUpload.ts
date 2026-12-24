export function financeUploadDepartmentId(departments: readonly { id: string; name: string }[]): string {
  return departments.find(department => (
    department.name.trim().normalize("NFC").toLocaleLowerCase("vi").replace(/^phòng\s+/u, "") === "tài chính"
  ))?.id ?? "";
}

/** Upload bytes once; a failed response must leave the form available for correction. */
export function requestDocumentUpload(
  url: string, token: string, form: FormData, progress: (percent: number) => void,
  createRequest = () => new XMLHttpRequest(),
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = createRequest();
    xhr.open("POST", url);
    xhr.timeout = 180_000;
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    // Let the browser supply the multipart boundary.
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) progress(Math.round(event.loaded / event.total * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { resolve(); return; }
      let message: string | undefined;
      try {
        const body = JSON.parse(xhr.responseText) as { error?: { message?: unknown } };
        if (typeof body.error?.message === "string") message = body.error.message;
      } catch { /* Proxies may return HTML; never render the raw body. */ }
      if (xhr.status === 401) message = "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi tải tệp lên.";
      else if (xhr.status === 403) message = "Tài khoản không có quyền tải tài liệu lên.";
      else if (!message && xhr.status === 413) message = "Tệp vượt quá giới hạn dung lượng của máy chủ.";
      else if (!message && xhr.status === 504) message = "Máy chủ phản hồi quá lâu. Kiểm tra kho tài liệu trước khi tải lại để tránh gửi trùng.";
      reject(new Error(message || `Tải lên thất bại (HTTP ${xhr.status}). Hãy thử lại.`));
    };
    xhr.onerror = () => reject(new Error("Không thể kết nối tới máy chủ để tải tệp lên. Hãy kiểm tra kết nối và thử lại."));
    xhr.onabort = () => reject(new Error("Tải tệp đã bị hủy. Hãy thử lại."));
    xhr.ontimeout = () => reject(new Error("Tải tệp quá thời gian chờ. Kiểm tra kho tài liệu trước khi tải lại."));
    xhr.send(form);
  });
}
