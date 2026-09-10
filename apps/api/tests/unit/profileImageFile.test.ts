import { profileImageFileError } from "../../../web/src/components/profileImageFile";

describe("profile image file validation", () => {
  it("accepts a supported image within the configured limit", () => {
    expect(profileImageFileError({ type: "image/jpeg", size: 512_000 }, 2_097_152)).toBeNull();
  });

  it("rejects unsupported content types before reading the file", () => {
    expect(profileImageFileError({ type: "image/svg+xml", size: 1_000 }, 2_097_152)).toBe("Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.");
  });

  it("rejects oversized images before decoding or storing them in state", () => {
    expect(profileImageFileError({ type: "image/png", size: 2_097_153 }, 2_097_152)).toContain("2 MB");
  });
});
