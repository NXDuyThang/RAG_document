"use client";

import type { PublicDocumentResponse } from "@document-rag/contracts";
import StoredDocumentAudioPlayer from "./StoredDocumentAudioPlayer";

export default function PublicDocumentAudioPlayer({ document, sectionBase }: { document: PublicDocumentResponse["data"]; sectionBase: string }) {
  if (!document.allow_audio || document.audio?.status !== "READY") return null;
  return <StoredDocumentAudioPlayer audio={document.audio} title={document.title} sectionBase={sectionBase} allowDownload={document.allow_audio_download} />;
}
