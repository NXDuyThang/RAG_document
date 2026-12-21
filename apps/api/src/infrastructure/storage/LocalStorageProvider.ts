import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import type { StorageProvider, StoredFileInput } from "./StorageProvider";
export class LocalStorageProvider implements StorageProvider {
  constructor(private readonly root: string) {}
  async save(file: StoredFileInput) { await fs.mkdir(this.root, { recursive: true }); if (!file.content && !file.temporaryPath) throw new Error("Stored file content is required"); const key = crypto.randomUUID(); const destination = path.join(this.root, key); if (file.temporaryPath) await fs.copyFile(file.temporaryPath, destination, fs.constants.COPYFILE_EXCL); else await fs.writeFile(destination, file.content!, { flag: "wx" }); return key; }
  private async withFile<T>(key: string, run: (file: string) => Promise<T>) {
    const api = path.resolve(__dirname, "../../..");
    const repo = path.resolve(api, "../..");
    const base = path.resolve(this.root);
    const standard = "var/private-files";
    // Support the two launch directories only for the default relative store.
    const alternate = path.isAbsolute(this.root) ? undefined
      : base === path.resolve(repo, standard) ? path.resolve(api, standard)
      : base === path.resolve(api, standard) ? path.resolve(repo, standard) : undefined;
    try { return await run(path.join(base, key)); }
    catch (err) {
      if (!alternate || (err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      return run(path.join(alternate, key));
    }
  }
  async read(key: string) {
    if (!/^[a-f0-9-]+$/i.test(key)) throw new Error("Invalid storage key");
    return this.withFile(key, file => fs.readFile(file));
  }
  async delete(key: string) {
    if (!/^[a-f0-9-]+$/i.test(key)) return;
    try { await this.withFile(key, file => fs.unlink(file)); }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err; }
  }
}
