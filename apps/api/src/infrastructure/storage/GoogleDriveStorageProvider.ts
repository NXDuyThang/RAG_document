import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { google } from "googleapis";
import type { StorageProvider, StoredFileInput } from "./StorageProvider";

export interface GoogleDriveStorageConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  folderId: string;
}

interface DriveFilesClient {
  create(parameters: unknown): Promise<{ data: { id?: string | null } }>;
  get(parameters: unknown, options: unknown): Promise<{ data: unknown }>;
  delete(parameters: unknown): Promise<unknown>;
}

interface DriveClient {
  files: DriveFilesClient;
}

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export class GoogleDriveStorageProvider implements StorageProvider {
  private readonly drive: DriveClient;

  constructor(
    private readonly config: GoogleDriveStorageConfig,
    driveClient?: DriveClient,
  ) {
    if (driveClient) {
      this.drive = driveClient;
      return;
    }

    const auth = new google.auth.OAuth2(config.clientId, config.clientSecret);
    auth.setCredentials({ refresh_token: config.refreshToken });
    this.drive = google.drive({ version: "v3", auth }) as unknown as DriveClient;
  }

  async save(file: StoredFileInput): Promise<string> {
    if (!file.content && !file.temporaryPath) throw new Error("Stored file content is required");
    const body = file.temporaryPath ? fs.createReadStream(file.temporaryPath) : Readable.from(file.content!);
    const response = await this.drive.files.create({
      requestBody: {
        name: `${crypto.randomUUID()}${this.safeExtension(file.originalName)}`,
        parents: [this.config.folderId],
      },
      media: { mimeType: file.mimeType, body },
      fields: "id",
      supportsAllDrives: true,
    });
    const fileId = response.data.id;
    if (!fileId || !DRIVE_ID_PATTERN.test(fileId)) throw new Error("Google Drive did not return a valid file ID");
    return fileId;
  }

  async read(fileId: string): Promise<Buffer> {
    this.assertFileId(fileId);
    const response = await this.drive.files.get(
      { fileId, alt: "media", supportsAllDrives: true },
      { responseType: "arraybuffer" },
    );
    return Buffer.from(response.data as ArrayBuffer);
  }

  async delete(fileId: string): Promise<void> {
    this.assertFileId(fileId);
    try {
      await this.drive.files.delete({ fileId, supportsAllDrives: true });
    } catch (error) {
      if (this.statusCode(error) !== 404) throw error;
    }
  }

  private assertFileId(fileId: string): void {
    if (!DRIVE_ID_PATTERN.test(fileId)) throw new Error("Invalid Google Drive file ID");
  }

  private safeExtension(originalName: string): string {
    const extension = path.extname(originalName).toLowerCase();
    return /^\.[a-z0-9]{1,10}$/.test(extension) ? extension : "";
  }

  private statusCode(error: unknown): number | undefined {
    if (!error || typeof error !== "object") return undefined;
    const candidate = error as { code?: number; response?: { status?: number } };
    return candidate.response?.status ?? candidate.code;
  }
}
