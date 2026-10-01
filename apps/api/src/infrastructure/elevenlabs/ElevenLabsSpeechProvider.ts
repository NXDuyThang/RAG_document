import { DependencyUnavailableError } from "../../common/errors/httpErrors";
import type { SpeechAlignment, SpeechProvider, SpeechResult, SpeechVoiceOption } from "./SpeechProvider";

interface Options {
  apiBaseUrl: string;
  apiKey: string;
  voiceId: string;
  voices: SpeechVoiceOption[];
  model: string;
  outputFormat: string;
  timeoutMs: number;
  pronunciationDictionaryId?: string;
  pronunciationDictionaryVersionId?: string;
}

function validAlignment(value: unknown): value is SpeechAlignment {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SpeechAlignment>;
  return Array.isArray(candidate.characters)
    && candidate.characters.every((item) => typeof item === "string")
    && Array.isArray(candidate.character_start_times_seconds)
    && candidate.character_start_times_seconds.every((item) => typeof item === "number" && Number.isFinite(item))
    && Array.isArray(candidate.character_end_times_seconds)
    && candidate.character_end_times_seconds.every((item) => typeof item === "number" && Number.isFinite(item))
    && candidate.characters.length === candidate.character_start_times_seconds.length
    && candidate.characters.length === candidate.character_end_times_seconds.length;
}

export class ElevenLabsSpeechProvider implements SpeechProvider {
  readonly model: string;
  readonly voiceId: string;
  readonly voices: SpeechVoiceOption[];
  constructor(private readonly options: Options, private readonly request: typeof fetch = fetch) {
    this.model = options.model;
    this.voiceId = options.voiceId;
    this.voices = options.voices;
  }

  async synthesize(text: string, voiceId = this.voiceId): Promise<SpeechResult> {
    const dictionary = this.options.pronunciationDictionaryId && this.options.pronunciationDictionaryVersionId
      ? [{ pronunciation_dictionary_id: this.options.pronunciationDictionaryId, version_id: this.options.pronunciationDictionaryVersionId }]
      : undefined;
    let response: Response;
    try {
      const endpoint = new URL(`v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`, this.options.apiBaseUrl);
      endpoint.searchParams.set("output_format", this.options.outputFormat);
      response = await this.request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "xi-api-key": this.options.apiKey },
        body: JSON.stringify({ text, model_id: this.options.model, language_code: "vi", apply_text_normalization: "on", ...(dictionary ? { pronunciation_dictionary_locators: dictionary } : {}) }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch {
      throw new DependencyUnavailableError("Dịch vụ đọc tài liệu tạm thời không khả dụng");
    }
    if (!response.ok) throw new DependencyUnavailableError("Dịch vụ đọc tài liệu tạm thời không khả dụng");
    const payload = await response.json().catch(() => null) as { audio_base64?: unknown; alignment?: unknown; normalized_alignment?: unknown } | null;
    const alignment = payload?.alignment ?? payload?.normalized_alignment;
    if (!payload || typeof payload.audio_base64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/u.test(payload.audio_base64) || !validAlignment(alignment)) {
      throw new DependencyUnavailableError("Dịch vụ đọc tài liệu trả dữ liệu không hợp lệ");
    }
    return { audioBase64: payload.audio_base64, alignment, contentType: this.options.outputFormat.startsWith("mp3_") ? "audio/mpeg" : "audio/wav" };
  }
}
