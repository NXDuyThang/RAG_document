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

const failureMessages = {
  quota_exceeded: "Hạn mức khả dụng của ElevenLabs không đủ cho yêu cầu này. Hãy kiểm tra credit của đúng tài khoản/workspace và giới hạn API key, rồi thử lại.",
  invalid_api_key: "API key ElevenLabs không hợp lệ. Hãy kiểm tra cấu hình API key trên máy chủ.",
  missing_permissions: "API key ElevenLabs chưa có quyền tạo âm thanh. Hãy kiểm tra quyền Text to Speech của key.",
  voice_not_found: "Giọng đọc ElevenLabs không tồn tại hoặc tài khoản chưa được phép sử dụng. Hãy kiểm tra cấu hình giọng đọc.",
  model_not_found: "Model ElevenLabs chưa khả dụng cho tài khoản. Hãy kiểm tra cấu hình model trên máy chủ.",
  subscription_required: "ElevenLabs yêu cầu gói tài khoản phù hợp để tạo âm thanh với cấu hình này.",
  too_many_concurrent_requests: "ElevenLabs đang có quá nhiều yêu cầu tạo âm thanh đồng thời. Hãy thử lại sau.",
  system_busy: "ElevenLabs đang bận. Hãy thử tạo âm thanh sau.",
  unavailable: "Dịch vụ tạo âm thanh ElevenLabs tạm thời không khả dụng. Hãy thử lại sau.",
  invalid_data: "ElevenLabs trả dữ liệu âm thanh không hợp lệ. Hãy thử lại hoặc kiểm tra cấu hình model.",
} as const;

/** Only predefined messages may cross the provider boundary into saved job errors. */
export class ElevenLabsSpeechError extends DependencyUnavailableError {
  constructor(reason: keyof typeof failureMessages, quota?: { remaining: number; required: number }) {
    const validQuota = reason === "quota_exceeded" && quota && [quota.remaining, quota.required].every((value) => Number.isSafeInteger(value) && value >= 0);
    super(validQuota ? `Hạn mức khả dụng của ElevenLabs không đủ: còn ${quota.remaining} credit, yêu cầu cần ${quota.required} credit. Hãy kiểm tra đúng tài khoản/workspace và giới hạn API key.` : failureMessages[reason]);
  }
}

/** Extract only bounded numeric quota facts; upstream messages never enter saved errors. */
function quotaFacts(payload: unknown): { remaining: number; required: number } | undefined {
  const detail = payload && typeof payload === "object" ? (payload as { detail?: unknown }).detail : null;
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return undefined;
  const value = detail as { status?: unknown; message?: unknown };
  if (value.status !== "quota_exceeded" || typeof value.message !== "string") return undefined;
  const remaining = /(?:have|only)\s+([\d,]{1,21})\s+credits?\s+(?:left|remaining)/iu.exec(value.message);
  const required = /([\d,]{1,21})\s+credits?\s+(?:are|is)\s+(?:required|needed)/iu.exec(value.message);
  if (!remaining || !required) return undefined;
  const result = { remaining: Number(remaining[1]!.replaceAll(",", "")), required: Number(required[1]!.replaceAll(",", "")) };
  return [result.remaining, result.required].every((count) => Number.isSafeInteger(count) && count >= 0) ? result : undefined;
}

function failureReason(status: number, payload: unknown): keyof typeof failureMessages {
  const detail = payload && typeof payload === "object" ? (payload as { detail?: unknown }).detail : null;
  const reason = detail && typeof detail === "object" && !Array.isArray(detail) ? (detail as { status?: unknown }).status : null;
  if (typeof reason === "string" && Object.hasOwn(failureMessages, reason)) return reason as keyof typeof failureMessages;
  if (reason === "invalid_model_id") return "model_not_found";
  if (reason === "invalid_voice_id") return "voice_not_found";
  if (reason === "paid_plan_required") return "subscription_required";
  if (status === 401) return "invalid_api_key";
  if (status === 403) return "missing_permissions";
  if (status === 429) return "too_many_concurrent_requests";
  return "unavailable";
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
      throw new ElevenLabsSpeechError("unavailable");
    }
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null);
      throw new ElevenLabsSpeechError(failureReason(response.status, payload), quotaFacts(payload));
    }
    const payload = await response.json().catch(() => null) as { audio_base64?: unknown; alignment?: unknown; normalized_alignment?: unknown } | null;
    const alignment = payload?.alignment ?? payload?.normalized_alignment;
    if (!payload || typeof payload.audio_base64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/u.test(payload.audio_base64) || !validAlignment(alignment)) {
      throw new ElevenLabsSpeechError("invalid_data");
    }
    return { audioBase64: payload.audio_base64, alignment, contentType: this.options.outputFormat.startsWith("mp3_") ? "audio/mpeg" : "audio/wav" };
  }
}
