import fs from "fs/promises";
import os from "os";
import path from "path";
import { LocalStorageProvider } from "../../src/infrastructure/storage/LocalStorageProvider";

describe("LocalStorageProvider contract", () => {
  let root: string;
  beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), "document-rag-storage-")); });
  afterEach(async () => { await fs.rm(root, { recursive: true, force: true }); });
  it("saves, reads and deletes by a server-generated opaque key", async () => { const storage = new LocalStorageProvider(root); const content = Buffer.from("private file"); const key = await storage.save({ content, mimeType: "application/pdf", originalName: "../../unsafe.pdf" }); expect(key).not.toContain("unsafe.pdf"); await expect(storage.read(key)).resolves.toEqual(content); await storage.delete(key); await expect(storage.read(key)).rejects.toThrow(); });
  it("rejects traversal keys", async () => { const storage = new LocalStorageProvider(root); await expect(storage.read("../outside")).rejects.toThrow("Invalid storage key"); });
});
