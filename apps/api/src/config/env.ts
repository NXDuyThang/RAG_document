import dotenv from "dotenv";
import { cleanEnv, EnvError, makeValidator, port, str, url } from "envalid";
import { isIP } from "net";
import path from "path";
import { DEFAULT_NKS_PROFILE_IMAGE_MAX_BYTES } from "@document-rag/contracts";

if (process.env.NODE_ENV !== "production") {
  dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });
}

const positiveInteger = makeValidator<number>((input) => {
  const value = Number(input);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new EnvError("Expected a positive integer");
  }
  return value;
});

const nonNegativeInteger = makeValidator<number>((input) => {
  const value = Number(input);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EnvError("Expected a non-negative integer");
  }
  return value;
});

const score = makeValidator<number>((input) => {
  const value = Number(input);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new EnvError("Expected a number between 0 and 1");
  }
  return value;
});

const booleanFlag = makeValidator<boolean>((input) => {
  if (input === "true" || input === "1") return true;
  if (input === "false" || input === "0") return false;
  throw new EnvError("Expected true or false");
});

const jwtSecret = makeValidator<string>((input) => {
  if (input.length < 32) throw new EnvError("Expected at least 32 characters");
  return input;
});

export function parseDurationSeconds(input: string): number {
  const match = /^(\d+)(s|m|h|d)$/.exec(input);
  if (!match) throw new Error("Invalid environment variables: JWT_ACCESS_TTL");
  const value = Number(match[1]);
  const unit = match[2];
  const multiplier = unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86400;
  if (!Number.isSafeInteger(value) || value < 1) throw new Error("Invalid environment variables: JWT_ACCESS_TTL");
  return value * multiplier;
}

const environmentSchema = {
  NODE_ENV: str({
    choices: ["development", "test", "production"],
    default: "development",
  }),
  WEB_PORT: port(),
  API_PORT: port(),
  API_BASE_URL: url(),
  WEB_ORIGIN: url(),

  MONGODB_URI: str(),
  MONGODB_DATABASE: str(),
  MONGODB_VECTOR_INDEX: str(),
  MONGODB_DNS_SERVERS: str({ default: "" }),

  JWT_ACCESS_SECRET: jwtSecret(),
  JWT_ACCESS_TTL: str(),
  BCRYPT_ROUNDS: positiveInteger(),
  ADMIN_AUTH_DRIVER: str({ choices: ["local", "nks"], default: "local" }),
  NKS_ACCOUNT_LOGIN_URL: url({ default: "https://account.nks.vn/api/nks/user/login" }),
  NKS_ACCOUNT_PROFILE_URL: url({ default: "https://account.nks.vn/api/nks/user" }),
  NKS_ACCOUNT_UPDATE_PROFILE_URL: url({ default: "https://account.nks.vn/api/nks/user/updateInfo" }),
  NKS_ACCOUNT_UPDATE_PASSWORD_URL: url({ default: "https://account.nks.vn/api/nks/user/updatePass" }),
  NKS_ACCOUNT_UPDATE_AVATAR_URL: url({ default: "https://account.nks.vn/api/nks/user/updateAvatar" }),
  NKS_ACCOUNT_UPDATE_CCCD_URL: url({ default: "https://account.nks.vn/api/nks/user/updateCccd" }),
  NKS_ACCOUNT_MEDIA_BASE_URL: url({ default: "https://data.nks.vn/storage/" }),
  NKS_PROFILE_IMAGE_MAX_BYTES: positiveInteger({ default: DEFAULT_NKS_PROFILE_IMAGE_MAX_BYTES }),
  NKS_ACCOUNT_API_TIMEOUT_MS: positiveInteger({ default: 10000 }),
  NKS_ACCOUNT_UPLOAD_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  NKS_ADMIN_IDENTIFIER: str({ default: "" }),
  NKS_ADMIN_IDENTIFIERS: str({ default: "" }),
  NKS_LOCAL_ADMIN_USERNAME: str({ default: "admin" }),
  NKS_DEFAULT_USER_DEPARTMENT_NAME: str({ default: "" }),

  STORAGE_DRIVER: str({ choices: ["local", "google_drive"] }),
  STORAGE_LOCAL_ROOT: str({ default: "./var/private-files" }),
  GOOGLE_DRIVE_CLIENT_ID: str({ default: "" }),
  GOOGLE_DRIVE_CLIENT_SECRET: str({ default: "" }),
  GOOGLE_DRIVE_REFRESH_TOKEN: str({ default: "" }),
  GOOGLE_DRIVE_FOLDER_ID: str({ default: "" }),
  MAX_UPLOAD_BYTES: positiveInteger(),
  ALLOWED_MIME_TYPES: str(),

  LIBREOFFICE_EXECUTABLE: str({ default: "soffice" }),
  PREVIEW_CONVERSION_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  MAX_PREVIEW_BYTES: positiveInteger({ default: 52428800 }),

  CHUNK_SIZE_WORDS: positiveInteger(),
  CHUNK_OVERLAP_WORDS: nonNegativeInteger(),
  PROCESSING_STALE_MINUTES: positiveInteger(),

  EMBEDDING_DIMENSIONS: positiveInteger(),
  AI_SUMMARY_ENABLED: booleanFlag({ default: true }),
  AI_SUMMARY_PROVIDER: str({ choices: ["gemini"], default: "gemini" }),
  AI_SUMMARY_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  AI_SUMMARY_MAX_INPUT_CHARS: positiveInteger({ default: 24000 }),
  AI_SUMMARY_MAX_OUTPUT_CHARS: positiveInteger({ default: 2000 }),
  GEMINI_API_BASE_URL: url({ default: "https://generativelanguage.googleapis.com/v1beta/" }),
  GEMINI_API_KEY: str({ default: "" }),
  GEMINI_SUMMARY_MODEL: str({ default: "gemini-2.5-flash" }),
  GEMINI_EMBEDDING_MODEL: str({ default: "gemini-embedding-001" }),
  GEMINI_EMBEDDING_TIMEOUT_MS: positiveInteger({ default: 30000 }),
  GEMINI_OCR_MODEL: str({ default: "gemini-2.5-flash" }),
  EMBEDDING_ENABLED: booleanFlag({ default: true }),
  OCR_ENABLED: booleanFlag({ default: false }),
  OCR_MAX_PAGES: positiveInteger({ default: 20 }),
  OCR_MIN_TEXT_CHARACTERS: nonNegativeInteger({ default: 40 }),
  OCR_TIMEOUT_MS: positiveInteger({ default: 120000 }),
  OCR_MAX_IMAGE_BYTES: positiveInteger({ default: 5242880 }),

  SEARCH_KEYWORD_CANDIDATES: positiveInteger(),
  SEARCH_VECTOR_CANDIDATES: positiveInteger(),
  SEARCH_RRF_K: positiveInteger(),
  RAG_TOP_K: positiveInteger(),
  RAG_MAX_CONTEXT_TOKENS: positiveInteger(),
  RAG_MIN_VECTOR_SCORE: score(),
  RAG_LLM_PROVIDER: str({ choices: ["gemini"], default: "gemini" }),
  RAG_LLM_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  RAG_MAX_CONCURRENT_REQUESTS: positiveInteger({ default: 4 }),
  RAG_MAX_ANSWER_CHARS: positiveInteger({ default: 4000 }),
  RAG_CIRCUIT_FAILURE_THRESHOLD: positiveInteger({ default: 3 }),
  RAG_CIRCUIT_OPEN_MS: positiveInteger({ default: 30000 }),
  GEMINI_RAG_MODEL: str({ default: "gemini-2.5-flash" }),
  CHAT_RETENTION_DAYS: positiveInteger({ default: 90 }),

  TTS_ENABLED: booleanFlag({ default: false }),
  PIPER_EXECUTABLE: str({ default: "" }),
  PIPER_MODEL_PATH: str({ default: "" }),
  PIPER_VOICE_ID: str({ default: "" }),
  PIPER_VOICE_NAME: str({ default: "" }),
  PIPER_VOICES: str({ default: "" }),
  PIPER_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  DOCUMENT_AUDIO_MAX_INPUT_CHARS: positiveInteger({ default: 1800 }),
  ELEVENLABS_API_BASE_URL: url({ default: "https://api.elevenlabs.io/" }),
  ELEVENLABS_TTS_ENABLED: booleanFlag({ default: false }),
  ELEVENLABS_API_KEY: str({ default: "" }),
  ELEVENLABS_VOICE_ID: str({ default: "" }),
  ELEVENLABS_VOICES: str({ default: "" }),
  ELEVENLABS_MODEL: str({ default: "eleven_v4" }),
  ELEVENLABS_OUTPUT_FORMAT: str({ default: "mp3_44100_128" }),
  ELEVENLABS_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  ELEVENLABS_MAX_INPUT_CHARS: positiveInteger({ default: 5000 }),
  ELEVENLABS_PRONUNCIATION_DICTIONARY_ID: str({ default: "" }),
  ELEVENLABS_PRONUNCIATION_DICTIONARY_VERSION_ID: str({ default: "" }),
  TTS_CACHE_MAX_ENTRIES: positiveInteger({ default: 100 }),
  DOCUMENT_AUDIO_MAX_SECTIONS: positiveInteger({ default: 500 }),
  DOCUMENT_AUDIO_MAX_VERSIONS: positiveInteger({ default: 10 }),
  DOCUMENT_AUDIO_MAX_BYTES: positiveInteger({ default: 104857600 }),
  DOCUMENT_AUDIO_LEASE_MS: positiveInteger({ default: 600000 }),
  TTS_RATE_LIMIT_PER_MINUTE: positiveInteger({ default: 10 }),

  LOG_LEVEL: str({ choices: ["debug", "info", "warn", "error"] }),
  LOGIN_RATE_LIMIT_PER_15_MINUTES: positiveInteger(),
  SEARCH_RATE_LIMIT_PER_MINUTE: positiveInteger(),
  RAG_RATE_LIMIT_PER_MINUTE: positiveInteger(),
};

export function validateEnv(source: NodeJS.ProcessEnv) {
  const normalizedSource = { ...source, CHUNK_SIZE_WORDS: source.CHUNK_SIZE_WORDS ?? source.CHUNK_SIZE_TOKENS, CHUNK_OVERLAP_WORDS: source.CHUNK_OVERLAP_WORDS ?? source.CHUNK_OVERLAP_TOKENS };
  const validated = cleanEnv(normalizedSource, environmentSchema, {
    reporter: ({ errors }) => {
      const invalidNames = Object.entries(errors)
        .filter(([, error]) => error !== undefined)
        .map(([name]) => name);

      if (invalidNames.length > 0) {
        throw new Error(
          `Invalid environment variables: ${invalidNames.join(", ")}`,
        );
      }
    },
  });

  if (validated.BCRYPT_ROUNDS < 4 || validated.BCRYPT_ROUNDS > 31) {
    throw new Error("Invalid environment variables: BCRYPT_ROUNDS");
  }

  if (validated.CHUNK_OVERLAP_WORDS >= validated.CHUNK_SIZE_WORDS) {
    throw new Error("Invalid environment variables: CHUNK_OVERLAP_WORDS");
  }

  if (validated.STORAGE_DRIVER === "google_drive") {
    const googleDriveVariables = {
      GOOGLE_DRIVE_CLIENT_ID: validated.GOOGLE_DRIVE_CLIENT_ID,
      GOOGLE_DRIVE_CLIENT_SECRET: validated.GOOGLE_DRIVE_CLIENT_SECRET,
      GOOGLE_DRIVE_REFRESH_TOKEN: validated.GOOGLE_DRIVE_REFRESH_TOKEN,
      GOOGLE_DRIVE_FOLDER_ID: validated.GOOGLE_DRIVE_FOLDER_ID,
    };
    const missing = Object.entries(googleDriveVariables)
      .filter(([, value]) => !value.trim())
      .map(([name]) => name);
    if (missing.length > 0) throw new Error(`Invalid environment variables: ${missing.join(", ")}`);
    if (!/^[A-Za-z0-9_-]+$/.test(validated.GOOGLE_DRIVE_FOLDER_ID)) {
      throw new Error("Invalid environment variables: GOOGLE_DRIVE_FOLDER_ID");
    }
  }

  if (validated.ADMIN_AUTH_DRIVER === "nks") {
    if (!validated.NKS_ADMIN_IDENTIFIER.trim()) throw new Error("Invalid environment variables: NKS_ADMIN_IDENTIFIER");
    const identifiers = parseNksAdminIdentifiers(validated.NKS_ADMIN_IDENTIFIER, validated.NKS_ADMIN_IDENTIFIERS);
    if (identifiers.some((identifier) => !/^[^\s,]{3,254}$/.test(identifier))) throw new Error("Invalid environment variables: NKS_ADMIN_IDENTIFIERS");
    if (!/^[a-z0-9._-]{3,64}$/i.test(validated.NKS_LOCAL_ADMIN_USERNAME)) throw new Error("Invalid environment variables: NKS_LOCAL_ADMIN_USERNAME");
  }

  if (!validated.LIBREOFFICE_EXECUTABLE.trim()) throw new Error("Invalid environment variables: LIBREOFFICE_EXECUTABLE");

  const mongoDbDnsServers = validated.MONGODB_DNS_SERVERS.split(",")
    .map((server) => server.trim())
    .filter(Boolean);
  if (mongoDbDnsServers.some((server) => isIP(server) === 0)) {
    throw new Error("Invalid environment variables: MONGODB_DNS_SERVERS");
  }

  parseDurationSeconds(validated.JWT_ACCESS_TTL);
  if (validated.OCR_ENABLED && !validated.GEMINI_OCR_MODEL.trim()) {
    throw new Error("Invalid environment variables: GEMINI_OCR_MODEL");
  }
  if (validated.TTS_ENABLED && (!validated.PIPER_EXECUTABLE.trim() || !validated.PIPER_MODEL_PATH.trim() || !validated.PIPER_VOICE_ID.trim() || !validated.PIPER_VOICE_NAME.trim())) throw new Error("Invalid environment variables: PIPER_EXECUTABLE, PIPER_MODEL_PATH, PIPER_VOICE_ID, PIPER_VOICE_NAME");
  if (validated.TTS_ENABLED && validated.DOCUMENT_AUDIO_LEASE_MS <= validated.PIPER_TIMEOUT_MS) throw new Error("Invalid environment variables: DOCUMENT_AUDIO_LEASE_MS must exceed PIPER_TIMEOUT_MS");
  if (validated.TTS_ENABLED) parsePiperVoices(validated.PIPER_VOICE_ID, validated.PIPER_VOICE_NAME, validated.PIPER_MODEL_PATH, validated.PIPER_VOICES);
  if (validated.ELEVENLABS_TTS_ENABLED && (!validated.ELEVENLABS_API_KEY.trim() || !/^[A-Za-z0-9_-]{1,116}$/u.test(validated.ELEVENLABS_VOICE_ID.trim()))) throw new Error("Invalid environment variables: ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID");
  if (validated.ELEVENLABS_TTS_ENABLED && validated.DOCUMENT_AUDIO_LEASE_MS <= validated.ELEVENLABS_TIMEOUT_MS) throw new Error("Invalid environment variables: DOCUMENT_AUDIO_LEASE_MS must exceed ELEVENLABS_TIMEOUT_MS");
  const elevenVoices = parseElevenLabsVoices(validated.ELEVENLABS_VOICE_ID, validated.ELEVENLABS_VOICES);
  if (validated.ELEVENLABS_TTS_ENABLED && elevenVoices.some((voice) => voice.id.length > 116)) throw new Error("Invalid environment variables: ELEVENLABS_VOICES");
  if (validated.TTS_ENABLED && parsePiperVoices(validated.PIPER_VOICE_ID, validated.PIPER_VOICE_NAME, validated.PIPER_MODEL_PATH, validated.PIPER_VOICES).some((voice) => voice.id.length > 121)) throw new Error("Invalid environment variables: PIPER_VOICES");
  if (Boolean(validated.ELEVENLABS_PRONUNCIATION_DICTIONARY_ID.trim()) !== Boolean(validated.ELEVENLABS_PRONUNCIATION_DICTIONARY_VERSION_ID.trim())) {
    throw new Error("Invalid environment variables: ELEVENLABS_PRONUNCIATION_DICTIONARY_ID, ELEVENLABS_PRONUNCIATION_DICTIONARY_VERSION_ID");
  }

  return validated;
}

export function parseNksAdminIdentifiers(primary: string, additional: string): string[] {
  return [...new Set([primary, ...additional.split(",")].map((value) => value.trim().toLowerCase()).filter(Boolean))];
}

export function parsePiperVoices(defaultVoiceId: string, defaultName: string, defaultModelPath: string, configured: string): Array<{ id: string; name: string; modelPath: string; speakerId?: number }> {
  const invalid = () => new Error("Invalid environment variables: PIPER_VOICES");
  let entries: unknown = [];
  if (configured.trim()) { try { entries = JSON.parse(configured); } catch { throw invalid(); } }
  if (!Array.isArray(entries)) throw invalid();
  const result = [{ id: defaultVoiceId, name: defaultName, modelPath: defaultModelPath }, ...entries].map((entry: unknown) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw invalid();
    const value = entry as Record<string, unknown>;
    if (Object.keys(value).some((key) => !["id", "name", "modelPath", "speakerId"].includes(key))) throw invalid();
    if (typeof value.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(value.id) || typeof value.name !== "string" || !value.name.trim() || value.name.trim().length > 80 || typeof value.modelPath !== "string" || !value.modelPath.trim().endsWith(".onnx") || value.modelPath.includes("\0") || /^https?:/iu.test(value.modelPath.trim())) throw invalid();
    if (value.speakerId !== undefined && (typeof value.speakerId !== "number" || !Number.isSafeInteger(value.speakerId) || value.speakerId < 0)) throw invalid();
    return { id: value.id, name: value.name.trim(), modelPath: value.modelPath.trim(), ...(typeof value.speakerId === "number" ? { speakerId: value.speakerId } : {}) };
  });
  if (new Set(result.map((voice) => voice.id)).size !== result.length) throw invalid();
  return result;
}

export function parseElevenLabsVoices(defaultVoiceId: string, configured: string): Array<{ id: string; name: string }> {
  const entries = configured.split(",").map((entry) => entry.trim()).filter(Boolean).map((entry, index) => {
    const separator = entry.indexOf("|");
    const name = separator >= 0 ? entry.slice(0, separator).trim() : `Giọng ${index + 2}`;
    const id = separator >= 0 ? entry.slice(separator + 1).trim() : entry;
    if (!name || name.length > 80 || !/^[A-Za-z0-9_-]{1,128}$/u.test(id)) throw new Error("Invalid environment variables: ELEVENLABS_VOICES");
    return { id, name };
  });
  const voices = defaultVoiceId.trim() ? [{ id: defaultVoiceId.trim(), name: "Giọng mặc định" }, ...entries] : entries;
  return voices.filter((voice, index) => voices.findIndex((candidate) => candidate.id === voice.id) === index);
}

export const env = validateEnv(process.env);
export type Environment = ReturnType<typeof validateEnv>;
