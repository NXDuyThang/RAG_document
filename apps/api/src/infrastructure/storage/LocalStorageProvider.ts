import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import type { StorageProvider, StoredFileInput } from "./StorageProvider";
export class LocalStorageProvider implements StorageProvider {
  constructor(private readonly root: string) {}
  async save(file: StoredFileInput) { await fs.mkdir(this.root, { recursive: true }); if (!file.content && !file.temporaryPath) throw new Error("Stored file content is required"); const key = crypto.randomUUID(); const destination = path.join(this.root, key); if (file.temporaryPath) await fs.copyFile(file.temporaryPath, destination, fs.constants.COPYFILE_EXCL); else await fs.writeFile(destination, file.content!, { flag: "wx" }); return key; }
  async read(key: string) { if (!/^[a-f0-9-]+$/i.test(key)) throw new Error("Invalid storage key"); return fs.readFile(path.join(this.root, key)); }
  async delete(key: string) { if (!/^[a-f0-9-]+$/i.test(key)) return; await fs.rm(path.join(this.root, key), { force: true }); }
}
