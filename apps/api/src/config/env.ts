import dotenv from "dotenv";
import { cleanEnv, EnvError, makeValidator, port, str, url } from "envalid";
import { isIP } from "net";
import path from "path";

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

  STORAGE_DRIVER: str({ choices: ["local"] }),
  STORAGE_LOCAL_ROOT: str(),
  MAX_UPLOAD_BYTES: positiveInteger(),
  ALLOWED_MIME_TYPES: str(),

  CHUNK_SIZE_WORDS: positiveInteger(),
  CHUNK_OVERLAP_WORDS: nonNegativeInteger(),
  PROCESSING_STALE_MINUTES: positiveInteger(),

  OLLAMA_BASE_URL: url(),
  OLLAMA_CHAT_MODEL: str(),
  OLLAMA_EMBEDDING_MODEL: str(),
  EMBEDDING_DIMENSIONS: positiveInteger(),
  OLLAMA_TIMEOUT_MS: positiveInteger(),

  SEARCH_KEYWORD_CANDIDATES: positiveInteger(),
  SEARCH_VECTOR_CANDIDATES: positiveInteger(),
  SEARCH_RRF_K: positiveInteger(),
  RAG_TOP_K: positiveInteger(),
  RAG_MAX_CONTEXT_TOKENS: positiveInteger(),
  RAG_MIN_VECTOR_SCORE: score(),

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

  const mongoDbDnsServers = validated.MONGODB_DNS_SERVERS.split(",")
    .map((server) => server.trim())
    .filter(Boolean);
  if (mongoDbDnsServers.some((server) => isIP(server) === 0)) {
    throw new Error("Invalid environment variables: MONGODB_DNS_SERVERS");
  }

  parseDurationSeconds(validated.JWT_ACCESS_TTL);

  return validated;
}

export const env = validateEnv(process.env);
export type Environment = ReturnType<typeof validateEnv>;
