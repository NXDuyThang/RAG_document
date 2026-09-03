import type { StorageProvider, StoredFileInput } from "./StorageProvider";

/** Application-facing storage boundary used by document lifecycle and processing. */
export interface StorageService {
  save(file: StoredFileInput): Promise<string>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
}

export class DefaultStorageService implements StorageService {
  constructor(private readonly provider: StorageProvider) {}

  save(file: StoredFileInput): Promise<string> {
    return this.provider.save(file);
  }

  read(storageKey: string): Promise<Buffer> {
    return this.provider.read(storageKey);
  }

  delete(storageKey: string): Promise<void> {
    return this.provider.delete(storageKey);
  }
}
