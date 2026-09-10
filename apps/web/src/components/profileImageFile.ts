export const PROFILE_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function profileImageFileError(file: Pick<File, "size" | "type">, maxBytes: number): string | null {
  if (!PROFILE_IMAGE_MIME_TYPES.has(file.type)) return "Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.";
  if (file.size > maxBytes) return `Ảnh vượt quá giới hạn ${formatBytes(maxBytes)}. Vui lòng chọn ảnh nhỏ hơn.`;
  return null;
}

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${Math.round(bytes / (1024 * 1024) * 10) / 10} MB` : `${Math.round(bytes / 1024)} KB`;
}
