import { financeUploadDepartmentId, requestDocumentUpload } from "../../../web/src/components/documentUpload";

test("selects Finance for Admin without falling back to a different department", () => {
  const other = { id: "other", name: "Nhân sự" };
  expect(financeUploadDepartmentId([other, { id: "finance", name: " Tài chính " }])).toBe("finance");
  expect(financeUploadDepartmentId([{ id: "finance", name: "Phòng TÀI CHÍNH" }])).toBe("finance");
  expect(financeUploadDepartmentId([other])).toBe("");
});

function fixture(status = 201, responseText = "") {
  const xhr = { status, responseText, upload: { onprogress: undefined as unknown }, open: jest.fn(), setRequestHeader: jest.fn(), send: jest.fn(), onload: undefined as unknown, onerror: undefined as unknown, onabort: undefined as unknown, ontimeout: undefined as unknown };
  const form = new FormData(); form.set("title", "PDF thử");
  const progress = jest.fn();
  const pending = requestDocumentUpload("/api/v1/documents", "test-token", form, progress, () => xhr as unknown as XMLHttpRequest);
  return { xhr, form, progress, pending, load: () => (xhr.onload as () => void)() };
}

test("sends multipart once with authorization, reports bytes and accepts success without parsing JSON", async () => {
  const f = fixture();
  expect(f.xhr.open).toHaveBeenCalledWith("POST", "/api/v1/documents");
  expect(f.xhr.setRequestHeader).toHaveBeenCalledTimes(1);
  expect(f.xhr.setRequestHeader).toHaveBeenCalledWith("authorization", "Bearer test-token");
  expect(f.xhr.send).toHaveBeenCalledWith(f.form);
  (f.xhr.upload.onprogress as (event: unknown) => void)({ lengthComputable: true, loaded: 194, total: 388 });
  expect(f.progress).toHaveBeenCalledWith(50);
  f.load(); await expect(f.pending).resolves.toBeUndefined();
});

test.each([
  [400, '{"error":{"message":"Request validation failed"}}', "Request validation failed"],
  [401, '{}', "đăng nhập"],
  [403, '{}', "không có quyền"],
  [404, '{}', "HTTP 404"],
  [409, '{"error":{"message":"Mã tài liệu hoặc mã băm đã tồn tại"}}', "đã tồn tại"],
  [413, '<html>upstream</html>', "dung lượng"],
  [504, '<html>upstream</html>', "tránh gửi trùng"],
])("surfaces HTTP %s errors and never retries the upload", async (status, body, expected) => {
  const f = fixture(status, body); const assertion = expect(f.pending).rejects.toThrow(expected);
  f.load(); await assertion; expect(f.xhr.send).toHaveBeenCalledTimes(1);
});

test.each(["onerror", "onabort", "ontimeout"] as const)("settles %s so the form can leave the busy state", async (event) => {
  const f = fixture(); const assertion = expect(f.pending).rejects.toThrow();
  (f.xhr[event] as () => void)(); await assertion;
});
