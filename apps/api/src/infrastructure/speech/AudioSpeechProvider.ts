import { createHash } from "crypto";
import { DependencyUnavailableError } from "../../common/errors/httpErrors";
import type { SpeechProvider, SpeechVoiceOption } from "../elevenlabs/SpeechProvider";

/** Routes an explicitly selected voice; failures never switch to another service. */
export class AudioSpeechProvider implements SpeechProvider {
  readonly model: string;
  readonly voiceId: string;
  readonly voices: SpeechVoiceOption[] = [];
  private readonly routes = new Map<string, { provider: SpeechProvider; id: string }>();

  constructor(providers: Array<{ id: string; name: string; provider: SpeechProvider }>) {
    for (const entry of providers) {
      for (const voice of entry.provider.voices) {
        const id = `${entry.id}__${voice.id}`;
        if (!/^[A-Za-z0-9_-]{1,128}$/u.test(id) || this.routes.has(id)) throw new Error("Invalid audio voice catalogue");
        this.routes.set(id, { provider: entry.provider, id: voice.id });
        this.voices.push({ id, name: `${entry.name} · ${voice.name}` });
      }
    }
    const defaultVoice = this.voices[0];
    if (!defaultVoice) throw new Error("Audio voice catalogue is empty");
    this.voiceId = defaultVoice.id;
    this.model = `audio-${createHash("sha256").update(JSON.stringify(providers.map(({ id, provider }) => ({ id, model: provider.model, voices: provider.voices })))).digest("hex")}`;
  }

  synthesize(text: string, voiceId = this.voiceId, signal?: AbortSignal) {
    const route = this.routes.get(voiceId);
    if (!route) throw new DependencyUnavailableError("Giọng đọc chưa được cấu hình");
    return route.provider.synthesize(text, route.id, signal);
  }
  async close() { await Promise.all([...new Set([...this.routes.values()].map(route => route.provider))].map(provider => provider.close?.())); }
}
