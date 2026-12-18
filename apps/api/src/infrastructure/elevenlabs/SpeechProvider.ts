export interface SpeechAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

export interface SpeechResult {
  /** Exact container duration when the local engine does not supply word alignment. */
  durationSeconds?: number;
  audioBase64: string;
  alignment: SpeechAlignment;
  contentType: string;
}

export interface SpeechVoiceOption { id: string; name: string }

export interface SpeechProvider {
  readonly model: string;
  readonly voiceId: string;
  readonly voices: SpeechVoiceOption[];
  synthesize(text: string, voiceId?: string, signal?: AbortSignal): Promise<SpeechResult>;
  close?(): Promise<void>;
}
