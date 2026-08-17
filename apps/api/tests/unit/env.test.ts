import { validateEnv } from "../../src/config/env";

function validEnvironment(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "test",
    WEB_PORT: "3000",
    API_PORT: "4000",
    API_BASE_URL: "http://localhost:4000/api/v1",
    WEB_ORIGIN: "http://localhost:3000",
    MONGODB_URI: "mongodb+srv://username:password@cluster.example.mongodb.net/",
    MONGODB_DATABASE: "document_rag_demo",
    MONGODB_VECTOR_INDEX: "document_chunks_vector_idx",
    MONGODB_DNS_SERVERS: "1.1.1.1,8.8.8.8",
    JWT_ACCESS_SECRET: "replace-with-at-least-32-random-characters",
    JWT_ACCESS_TTL: "15m",
    BCRYPT_ROUNDS: "12",
    STORAGE_DRIVER: "local",
    STORAGE_LOCAL_ROOT: "./var/private-files",
    MAX_UPLOAD_BYTES: "26214400",
    ALLOWED_MIME_TYPES:
      "application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    CHUNK_SIZE_TOKENS: "700",
    CHUNK_OVERLAP_TOKENS: "100",
    PROCESSING_STALE_MINUTES: "30",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    OLLAMA_CHAT_MODEL: "test-chat-model",
    OLLAMA_EMBEDDING_MODEL: "test-embedding-model",
    EMBEDDING_DIMENSIONS: "768",
    OLLAMA_TIMEOUT_MS: "30000",
    SEARCH_KEYWORD_CANDIDATES: "30",
    SEARCH_VECTOR_CANDIDATES: "30",
    SEARCH_RRF_K: "60",
    RAG_TOP_K: "6",
    RAG_MAX_CONTEXT_TOKENS: "6000",
    RAG_MIN_VECTOR_SCORE: "0.55",
    LOG_LEVEL: "info",
    LOGIN_RATE_LIMIT_PER_15_MINUTES: "10",
    SEARCH_RATE_LIMIT_PER_MINUTE: "60",
    RAG_RATE_LIMIT_PER_MINUTE: "20",
  };
}

describe("environment configuration", () => {
  it("accepts a complete valid configuration", () => {
    const validated = validateEnv(validEnvironment());

    expect(validated.API_PORT).toBe(4000);
    expect(validated.RAG_MIN_VECTOR_SCORE).toBe(0.55);
    expect(validated.STORAGE_DRIVER).toBe("local");
  });

  it("rejects a missing required variable without exposing its value", () => {
    const source = validEnvironment();
    delete source.MONGODB_URI;

    expect(() => validateEnv(source)).toThrow(
      "Invalid environment variables: MONGODB_URI",
    );
  });

  it("rejects a numeric value outside its allowed domain", () => {
    const source = validEnvironment();
    source.RAG_TOP_K = "0";

    expect(() => validateEnv(source)).toThrow(
      "Invalid environment variables: RAG_TOP_K",
    );
  });

  it("rejects an invalid MongoDB DNS server", () => {
    const source = validEnvironment();
    source.MONGODB_DNS_SERVERS = "not-an-ip-address";

    expect(() => validateEnv(source)).toThrow(
      "Invalid environment variables: MONGODB_DNS_SERVERS",
    );
  });

  it("rejects overlap that is not smaller than chunk size", () => {
    const source = validEnvironment();
    source.CHUNK_OVERLAP_TOKENS = source.CHUNK_SIZE_TOKENS;

    expect(() => validateEnv(source)).toThrow(
      "Invalid environment variables: CHUNK_OVERLAP_TOKENS",
    );
  });
});
