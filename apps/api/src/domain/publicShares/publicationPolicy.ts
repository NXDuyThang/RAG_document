import crypto from "node:crypto";
import type { DocumentRecord } from "../documents/types";
import type { PublicDocumentShareRecord } from "./types";

export function publicationFingerprint(document: DocumentRecord): string {
  return crypto.createHash("sha256").update(JSON.stringify([
    document.id, document.access_level, document.department_id,
    [...document.allowed_user_ids].sort(), [...document.allowed_department_ids].sort(),
    document.file_revision ?? 0, document.content_revision ?? 0, document.checksum_sha256,
    document.updated_at.toISOString(), document.title,
  ])).digest("hex");
}
export function publicationGrantKey(share: PublicDocumentShareRecord): string {
  return JSON.stringify([share.id, share.active, share.revoked_at, share.expires_at,
    share.allow_download, share.allow_audio ?? false, share.allow_audio_download ?? false,
    share.publication?.policy_version, share.publication?.approved_by,
    share.publication?.approved_at, share.publication?.approver_token_version,
    share.publication?.document_fingerprint]);
}
