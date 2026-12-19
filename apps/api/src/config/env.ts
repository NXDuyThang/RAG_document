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
  API_RATE_LIMIT_PER_MINUTE: positiveInteger({ default: 600 }),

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
  SUBMISSION_RATE_LIMIT_PER_15_MINUTES: positiveInteger({ default: 10 }),
  ALLOWED_MIME_TYPES: str(),

  LIBREOFFICE_EXECUTABLE: str({ default: "soffice" }),
  PREVIEW_CONVERSION_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  MAX_PREVIEW_BYTES: positiveInteger({ default: 52428800 }),

  CHUNK_SIZE_WORDS: positiveInteger(),
  CHUNK_OVERLAP_WORDS: nonNegativeInteger(),
  PROCESSING_STALE_MINUTES: positiveInteger(),
  PROCESSING_CONCURRENCY: positiveInteger({ default: 1 }),
  PROCESSING_EMBEDDING_BATCH_SIZE: positiveInteger({ default: 32 }),
  PROCESSING_SWEEP_INTERVAL_MS: positiveInteger({ default: 15000 }),
  PROCESSING_MAX_RECOVERIES: nonNegativeInteger({ default: 3 }),
  PDF_TABLE_EXTRACTION_TIMEOUT_MS: positiveInteger({ default: 60000 }),

  EMBEDDING_DIMENSIONS: positiveInteger(),
  AI_SUMMARY_ENABLED: booleanFlag({ default: true }),
  AI_SUMMARY_PROVIDER: str({ choices: ["ollama", "openai"], default: "ollama" }),
  AI_SUMMARY_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  AI_SUMMARY_MAX_INPUT_CHARS: positiveInteger({ default: 24000 }),
  AI_SUMMARY_MAX_OUTPUT_CHARS: positiveInteger({ default: 2000 }),
  GEMINI_API_BASE_URL: url({ default: "https://generativelanguage.googleapis.com/v1beta/" }),
  GEMINI_API_KEY: str({ default: "" }),
  GEMINI_SUMMARY_MODEL: str({ default: "gemini-2.5-flash" }),
  GEMINI_EMBEDDING_MODEL: str({ default: "gemini-embedding-001" }),
  GEMINI_EMBEDDING_TIMEOUT_MS: positiveInteger({ default: 30000 }),
  GEMINI_OCR_MODEL: str({ default: "gemini-3.5-flash-lite" }),
  OLLAMA_BASE_URL: url({ default: "http://127.0.0.1:11434" }),
  OLLAMA_CHAT_MODEL: str({ default: "" }),
  OLLAMA_EMBEDDING_MODEL: str({ default: "" }),
  OLLAMA_QUERY_PREFIX: str({ default: "" }),
  OLLAMA_DOCUMENT_PREFIX: str({ default: "" }),
  OLLAMA_OCR_MODEL: str({ default: "" }),
  OLLAMA_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  OLLAMA_CONTEXT_LENGTH: positiveInteger({ default: 8192 }),
  OLLAMA_CHAT_NUM_THREADS: nonNegativeInteger({ default: 0 }),
  OLLAMA_CHAT_GPU_LAYERS: str({ default: "-1" }),
  OLLAMA_CHAT_KEEP_ALIVE_SECONDS: positiveInteger({ default: 900 }),
  EMBEDDING_ENABLED: booleanFlag({ default: true }),
  OCR_ENABLED: booleanFlag({ default: false }),
  OCR_PROVIDER: str({ choices: ["ollama", "gemini", "tesseract"], default: "ollama" }),
  TESSERACT_EXECUTABLE: str({ default: "tesseract" }),
  TESSERACT_LANGUAGES: str({ default: "vie+eng" }),
  TESSERACT_DATA_PATH: str({ default: "" }),
  TESSERACT_PSM: str({ choices: ["3", "4", "6", "11", "12", "13"], default: "3" }),
  TESSERACT_THREADS: positiveInteger({ default: 2 }),
  TESSERACT_MAX_OUTPUT_BYTES: positiveInteger({ default: 1048576 }),
  OCR_MAX_PAGES: positiveInteger({ default: 20 }),
  OCR_MIN_TEXT_CHARACTERS: nonNegativeInteger({ default: 40 }),
  OCR_TIMEOUT_MS: positiveInteger({ default: 120000 }),
  OCR_MAX_IMAGE_BYTES: positiveInteger({ default: 5242880 }),
  OCR_PREFETCH_PAGES: positiveInteger({ default: 2 }),
  OCR_MAX_CONCURRENT_REQUESTS: positiveInteger({ default: 1 }),
  OCR_CONTEXT_LENGTH: nonNegativeInteger({ default: 0 }),
  OCR_NUM_THREADS: nonNegativeInteger({ default: 0 }),
  OCR_GPU_LAYERS: str({ default: "-1" }),
  OCR_KEEP_ALIVE_SECONDS: positiveInteger({ default: 300 }),

  SEARCH_KEYWORD_CANDIDATES: positiveInteger(),
  SEARCH_VECTOR_CANDIDATES: positiveInteger(),
  SEARCH_RRF_K: positiveInteger(),
  RAG_TOP_K: positiveInteger(),
  RAG_MAX_CONTEXT_TOKENS: positiveInteger(),
  RAG_ATTACHMENT_MAX_FILES: positiveInteger({ default: 3 }),
  RAG_ATTACHMENT_MAX_BYTES: positiveInteger({ default: 5242880 }),
  RAG_ATTACHMENT_MAX_PDF_PAGES: positiveInteger({ default: 40 }),
  RAG_MIN_VECTOR_SCORE: score(),
  RAG_LLM_PROVIDER: str({ choices: ["ollama", "openai"], default: "ollama" }),
  RAG_LLM_TIMEOUT_MS: positiveInteger({ default: 60000 }),
  DOCUMENT_QUESTIONS_CACHE_TTL_MS: positiveInteger({ default: 3600000 }),
  DOCUMENT_QUESTIONS_CACHE_MAX_ENTRIES: positiveInteger({ default: 100 }),
  DOCUMENT_QUESTIONS_MAX_CONCURRENT: positiveInteger({ default: 1 }),
  RAG_MAX_OUTPUT_TOKENS: positiveInteger({ default: 768 }),
  RAG_PLANNER_MAX_OUTPUT_TOKENS: positiveInteger({ default: 384 }),
  RAG_MAX_CONCURRENT_REQUESTS: positiveInteger({ default: 4 }),
  RAG_MAX_ANSWER_CHARS: positiveInteger({ default: 4000 }),
  RAG_HISTORY_MAX_TURNS: positiveInteger({ default: 5 }),
  RAG_PLANNER_INCLUDE_HISTORY_ANSWERS: booleanFlag({ default: true }),
  RAG_HISTORY_MAX_CHARS: positiveInteger({ default: 6000 }),
  RAG_DOCUMENT_HISTORY_MAX_TURNS: positiveInteger({ default: 10 }),
  RAG_DOCUMENT_HISTORY_MAX_CHARS: positiveInteger({ default: 12000 }),
  RAG_SEMANTIC_PLANNER_ENABLED: booleanFlag({ default: true }),
  RAG_PLANNER_PROVIDER: str({ choices: ["ollama", "openai", "auto"], default: "ollama" }),
  OPENAI_API_KEY: str({ default: "" }),
  OPENAI_TOOL_REASONING_EFFORT: str({ choices: ["none", "minimal", "low", "medium"], default: "none" }),
  OPENAI_CHAT_MODEL: str({ default: "" }),
  OPENAI_CHAT_TIMEOUT_MS: positiveInteger({ default: 45000 }),
  OPENAI_CHAT_MAX_OUTPUT_TOKENS: positiveInteger({ default: 2048 }),
  OPENAI_PLANNER_MODEL: str({ default: "" }),
  OPENAI_PLANNER_TIMEOUT_MS: positiveInteger({ default: 10000 }),
  OPENAI_PLANNER_MAX_OUTPUT_TOKENS: positiveInteger({ default: 1024 }),
  RAG_PLANNER_TIMEOUT_MS: positiveInteger({ default: 30000 }),
  RAG_CIRCUIT_FAILURE_THRESHOLD: positiveInteger({ default: 3 }),
  RAG_CIRCUIT_OPEN_MS: positiveInteger({ default: 30000 }),
  RAG_AGENT_ENABLED: booleanFlag({ default: true }),
  RAG_AGENT_MAX_STEPS: positiveInteger({ default: 6 }),
  RAG_AGENT_MAX_TOOL_CALLS: positiveInteger({ default: 8 }),
  RAG_AGENT_TIMEOUT_MS: positiveInteger({ default: 300000 }),
  RAG_AGENT_MAX_TOOL_RESULT_CHARS: positiveInteger({ default: 6000 }),
  RAG_AGENT_MAX_EVIDENCE: positiveInteger({ default: 12 }),
  GEMINI_RAG_MODEL: str({ default: "gemini-2.5-flash" }),
  CHAT_RETENTION_DAYS: positiveInteger({ default: 90 }),

  VIENEU_TTS_ENABLED: booleanFlag({ default: false }),
  VIENEU_PYTHON: str({ default: "" }),
  VIENEU_SCRIPT: str({ default: "" }),
  VIENEU_MODEL_DIR: str({ default: "" }),
  VIENEU_MODEL_ID: str({ default: "" }),
  VIENEU_VOICE_ID: str({ default: "" }),
  VIENEU_VOICE_NAME: str({ default: "" }),
  VIENEU_PRESET: str({ default: "" }),
  VIENEU_GPU_PYTHON: str({ default: "" }),
  VIENEU_GPU_MODEL_DIR: str({ default: "" }),
  VIENEU_GPU_MODEL_ID: str({ default: "" }),
  VIENEU_THREADS: positiveInteger({ default: 4 }),
  VIENEU_STEPS: positiveInteger({ default: 8 }),
  VIENEU_TIMEOUT_MS: positiveInteger({ default: 300000 }),
  VIENEU_SEED: nonNegativeInteger({ default: 42 }),
  VIENEU_MAX_ATTEMPTS: positiveInteger({ default: 2 }),
  VIENEU_MAX_QUEUE: positiveInteger({ default: 4 }),
  VIENEU_QUEUE_TIMEOUT_MS: positiveInteger({ default: 900000 }),
  VIENEU_MAX_OUTPUT_BYTES: positiveInteger({ default: 16777216 }),
  VIENEU_KEEP_ALIVE_MS: nonNegativeInteger({ default: 30000 }),
  DOCUMENT_AUDIO_MAX_INPUT_CHARS: positiveInteger({ default: 900 }),
  DOCUMENT_AUDIO_MAX_SECTIONS: positiveInteger({ default: 1000 }),
  DOCUMENT_AUDIO_MAX_VERSIONS: positiveInteger({ default: 10 }),
  DOCUMENT_AUDIO_MAX_BYTES: positiveInteger({ default: 536870912 }),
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

  if (validated.DOCUMENT_QUESTIONS_CACHE_TTL_MS > 86400000 || validated.DOCUMENT_QUESTIONS_CACHE_MAX_ENTRIES > 1000 || validated.DOCUMENT_QUESTIONS_MAX_CONCURRENT > 8) throw new Error("Invalid environment variables: DOCUMENT_QUESTIONS limits");
  if (validated.RAG_ATTACHMENT_MAX_FILES > 5 || validated.RAG_ATTACHMENT_MAX_BYTES > 10485760 || validated.RAG_ATTACHMENT_MAX_PDF_PAGES > 100) {
    throw new Error("Invalid environment variables: RAG_ATTACHMENT limits");
  }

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
  if (validated.OCR_PREFETCH_PAGES > 8 || validated.OCR_MAX_CONCURRENT_REQUESTS > 4 || !/^(?:-1|\d+)$/u.test(validated.OCR_GPU_LAYERS) || !Number.isSafeInteger(Number(validated.OCR_GPU_LAYERS)) || (validated.OCR_CONTEXT_LENGTH > 0 && validated.OCR_CONTEXT_LENGTH < 512)) throw new Error("Invalid environment variables: OCR runtime settings");
  if (!/^(?:-1|\d+)$/u.test(validated.OLLAMA_CHAT_GPU_LAYERS) || !Number.isSafeInteger(Number(validated.OLLAMA_CHAT_GPU_LAYERS))) throw new Error("Invalid environment variables: OLLAMA_CHAT_GPU_LAYERS");

  const mongoDbDnsServers = validated.MONGODB_DNS_SERVERS.split(",")
    .map((server) => server.trim())
    .filter(Boolean);
  if (mongoDbDnsServers.some((server) => isIP(server) === 0)) {
    throw new Error("Invalid environment variables: MONGODB_DNS_SERVERS");
  }

  parseDurationSeconds(validated.JWT_ACCESS_TTL);
  if (validated.RAG_AGENT_ENABLED && (validated.RAG_AGENT_MAX_STEPS > 20 || validated.RAG_AGENT_MAX_TOOL_CALLS > 50 || validated.RAG_AGENT_MAX_EVIDENCE > 100 || validated.RAG_AGENT_TIMEOUT_MS > 900000 || validated.RAG_AGENT_MAX_TOOL_RESULT_CHARS < 512 || validated.RAG_AGENT_MAX_TOOL_RESULT_CHARS > validated.RAG_MAX_CONTEXT_TOKENS * 4)) {
    throw new Error("Invalid environment variables: RAG_AGENT limits");
  }
  const remotePlanner = validated.RAG_PLANNER_PROVIDER === "openai" || (validated.RAG_PLANNER_PROVIDER === "auto" && Boolean(validated.OPENAI_API_KEY.trim()));
  const remoteGeneration = validated.RAG_LLM_PROVIDER === "openai" || (validated.AI_SUMMARY_ENABLED && validated.AI_SUMMARY_PROVIDER === "openai");
  if ((remotePlanner || remoteGeneration) && (!validated.OPENAI_API_KEY.trim() || /\s/u.test(validated.OPENAI_API_KEY.trim()))) throw new Error("Invalid environment variables: OPENAI_API_KEY");
  if (remoteGeneration && !validated.OPENAI_CHAT_MODEL.trim()) throw new Error("Invalid environment variables: OPENAI_CHAT_MODEL");
  if (remotePlanner && !validated.OPENAI_PLANNER_MODEL.trim()) throw new Error("Invalid environment variables: OPENAI_PLANNER_MODEL");
  if (!validated.OLLAMA_CHAT_MODEL.trim()) throw new Error("Invalid environment variables: OLLAMA_CHAT_MODEL");
  if (validated.EMBEDDING_ENABLED && !validated.OLLAMA_EMBEDDING_MODEL.trim()) throw new Error("Invalid environment variables: OLLAMA_EMBEDDING_MODEL");
  if (validated.OCR_ENABLED && validated.OCR_PROVIDER === "ollama" && !validated.OLLAMA_OCR_MODEL.trim()) {
    throw new Error("Invalid environment variables: OLLAMA_OCR_MODEL");
  }
  if (validated.OCR_ENABLED && validated.OCR_PROVIDER === "gemini") {
    if (!validated.GEMINI_API_KEY.trim()) throw new Error("Invalid environment variables: GEMINI_API_KEY");
    if (!validated.GEMINI_OCR_MODEL.trim()) throw new Error("Invalid environment variables: GEMINI_OCR_MODEL");
    if (new URL(validated.GEMINI_API_BASE_URL).protocol !== "https:") throw new Error("Invalid environment variables: GEMINI_API_BASE_URL must use HTTPS for Gemini OCR");
  }
  if (validated.OCR_ENABLED && validated.OCR_PROVIDER === "tesseract") {
    if (!validated.TESSERACT_EXECUTABLE.trim()) throw new Error("Invalid environment variables: TESSERACT_EXECUTABLE");
    if (validated.TESSERACT_LANGUAGES.length > 120 || !/^[a-z]{3}(?:\+[a-z]{3})*$/u.test(validated.TESSERACT_LANGUAGES)) throw new Error("Invalid environment variables: TESSERACT_LANGUAGES");
    if (validated.TESSERACT_THREADS > 8) throw new Error("Invalid environment variables: TESSERACT_THREADS");
  }
  if (validated.VIENEU_TTS_ENABLED) {
    const gpuSettings = [validated.VIENEU_GPU_PYTHON, validated.VIENEU_GPU_MODEL_DIR, validated.VIENEU_GPU_MODEL_ID];
    if (gpuSettings.some(value => value.trim()) && !gpuSettings.every(value => value.trim())) throw new Error("Invalid environment variables: VIENEU_GPU_PYTHON, VIENEU_GPU_MODEL_DIR, VIENEU_GPU_MODEL_ID must be set together");
    if (![validated.VIENEU_PYTHON, validated.VIENEU_SCRIPT, validated.VIENEU_MODEL_DIR, validated.VIENEU_MODEL_ID, validated.VIENEU_VOICE_NAME, validated.VIENEU_PRESET].every((value) => value.trim()) || !/^[A-Za-z0-9_-]{1,120}$/u.test(validated.VIENEU_VOICE_ID)) throw new Error("Invalid environment variables: VIENEU configuration");
    if (validated.VIENEU_THREADS > 12 || validated.VIENEU_STEPS > 32) throw new Error("Invalid environment variables: VIENEU_THREADS, VIENEU_STEPS");
    if (validated.VIENEU_MAX_ATTEMPTS > 3 || validated.VIENEU_MAX_QUEUE > 16 || validated.VIENEU_SEED > 2147483647) throw new Error("Invalid environment variables: VIENEU_MAX_ATTEMPTS, VIENEU_MAX_QUEUE, VIENEU_SEED");
    if (validated.VIENEU_KEEP_ALIVE_MS > 300000) throw new Error("Invalid environment variables: VIENEU_KEEP_ALIVE_MS");
    if (validated.DOCUMENT_AUDIO_LEASE_MS <= validated.VIENEU_TIMEOUT_MS) throw new Error("Invalid environment variables: DOCUMENT_AUDIO_LEASE_MS must exceed VIENEU_TIMEOUT_MS");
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
