import { Readable } from "stream";
import { GoogleDriveStorageProvider } from "../../src/infrastructure/storage/GoogleDriveStorageProvider";
import { DefaultStorageService } from "../../src/infrastructure/storage/StorageService";

async function readStream(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

describe("GoogleDriveStorageProvider contract", () => {
  const config = {
    clientId: "client-id",
    clientSecret: "client-secret",
    refreshToken: "refresh-token",
    folderId: "folder_123",
  };

  it("uploads private content and returns only the Google Drive file ID", async () => {
    const create = jest.fn(async (_input: unknown) => ({ data: { id: "drive_file-123" } }));
    const provider = new GoogleDriveStorageProvider(config, {
      files: { create, get: jest.fn(), delete: jest.fn() },
    } as never);

    await expect(provider.save({
      content: Buffer.from("private file"),
      mimeType: "application/pdf",
      originalName: "../../unsafe.PDF",
    })).resolves.toBe("drive_file-123");

    const request = create.mock.calls[0]![0] as {
      requestBody: { name: string; parents: string[] };
      media: { mimeType: string; body: Readable };
      fields: string;
      supportsAllDrives: boolean;
    };
    expect(request.requestBody.parents).toEqual([config.folderId]);
    expect(request.requestBody.name).toMatch(/^[a-f0-9-]+\.pdf$/);
    expect(request.requestBody.name).not.toContain("unsafe");
    expect(request.fields).toBe("id");
    expect(request.supportsAllDrives).toBe(true);
    await expect(readStream(request.media.body)).resolves.toEqual(Buffer.from("private file"));
  });

  it("downloads blob data by file ID and treats an already missing delete as idempotent", async () => {
    const get = jest.fn(async () => ({ data: Uint8Array.from(Buffer.from("stored")) }));
    const remove = jest.fn(async () => { throw { response: { status: 404 } }; });
    const provider = new GoogleDriveStorageProvider(config, {
      files: { create: jest.fn(), get, delete: remove },
    } as never);

    await expect(provider.read("drive_file-123")).resolves.toEqual(Buffer.from("stored"));
    await expect(provider.delete("drive_file-123")).resolves.toBeUndefined();
    expect(get).toHaveBeenCalledWith(
      { fileId: "drive_file-123", alt: "media", supportsAllDrives: true },
      { responseType: "arraybuffer" },
    );
  });

  it("rejects malformed file IDs before calling Google Drive", async () => {
    const get = jest.fn();
    const provider = new GoogleDriveStorageProvider(config, {
      files: { create: jest.fn(), get, delete: jest.fn() },
    } as never);
    await expect(provider.read("../private-file")).rejects.toThrow("Invalid Google Drive file ID");
    expect(get).not.toHaveBeenCalled();
  });

  it("keeps application callers behind StorageService", async () => {
    const provider = {
      save: jest.fn(async () => "opaque-key"),
      read: jest.fn(async () => Buffer.from("content")),
      delete: jest.fn(async () => undefined),
    };
    const service = new DefaultStorageService(provider);
    await expect(service.save({ content: Buffer.from("content"), mimeType: "application/pdf", originalName: "a.pdf" })).resolves.toBe("opaque-key");
    await expect(service.read("opaque-key")).resolves.toEqual(Buffer.from("content"));
    await expect(service.delete("opaque-key")).resolves.toBeUndefined();
  });
});
