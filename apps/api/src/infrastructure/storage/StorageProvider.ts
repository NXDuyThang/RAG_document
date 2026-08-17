export interface StoredFileInput {
  content: Buffer;
  mimeType: string;
  originalName: string;
}

export interface StorageProvider {
  save(file: StoredFileInput): Promise<string>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
}
