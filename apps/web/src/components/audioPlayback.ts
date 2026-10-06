import type { DocumentAudioDto } from "@document-rag/contracts";

export function audioSectionAt(audio: DocumentAudioDto, seconds: number) {
  const clamped = Math.max(0, Math.min(Number.isFinite(seconds) ? seconds : 0, audio.duration_seconds));
  const section = audio.sections.find((item) => clamped < item.start_seconds + item.duration_seconds) ?? audio.sections.at(-1);
  return section ? { section, offset: Math.max(0, clamped - section.start_seconds) } : null;
}
