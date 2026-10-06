import { parseElevenLabsVoices, parseNksAdminIdentifiers, parsePiperVoices, validateEnv } from "../../src/config/env";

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
    CHUNK_SIZE_WORDS: "700",
    CHUNK_OVERLAP_WORDS: "100",
    PROCESSING_STALE_MINUTES: "30",
    EMBEDDING_DIMENSIONS: "768",
    AI_SUMMARY_ENABLED: "true",
    AI_SUMMARY_PROVIDER: "gemini",
    AI_SUMMARY_TIMEOUT_MS: "60000",
    AI_SUMMARY_MAX_INPUT_CHARS: "24000",
    AI_SUMMARY_MAX_OUTPUT_CHARS: "2000",
    GEMINI_API_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/",
    GEMINI_API_KEY: "test-key",
    GEMINI_SUMMARY_MODEL: "gemini-2.5-flash",
    OCR_ENABLED: "true",
    OCR_MAX_PAGES: "20",
    OCR_MIN_TEXT_CHARACTERS: "40",
    OCR_TIMEOUT_MS: "120000",
    OCR_MAX_IMAGE_BYTES: "5242880",
    SEARCH_KEYWORD_CANDIDATES: "30",
    SEARCH_VECTOR_CANDIDATES: "30",
    SEARCH_RRF_K: "60",
    RAG_TOP_K: "6",
    RAG_MAX_CONTEXT_TOKENS: "6000",
    RAG_MIN_VECTOR_SCORE: "0.55",
    RAG_LLM_PROVIDER: "gemini",
    RAG_LLM_TIMEOUT_MS: "60000",
    RAG_MAX_CONCURRENT_REQUESTS: "4",
    RAG_MAX_ANSWER_CHARS: "4000",
    RAG_CIRCUIT_FAILURE_THRESHOLD: "3",
    RAG_CIRCUIT_OPEN_MS: "30000",
    GEMINI_RAG_MODEL: "gemini-2.5-flash",
    CHAT_RETENTION_DAYS: "90",
    LOG_LEVEL: "info",
    LOGIN_RATE_LIMIT_PER_15_MINUTES: "10",
    SEARCH_RATE_LIMIT_PER_MINUTE: "60",
    RAG_RATE_LIMIT_PER_MINUTE: "20",
  };
}

describe("environment configuration", () => {
  it("enables ElevenLabs independently from Piper", () => {
    expect(validateEnv({ ...validEnvironment(), ELEVENLABS_TTS_ENABLED: "true", ELEVENLABS_API_KEY: "test-key", ELEVENLABS_VOICE_ID: "test-voice" }).ELEVENLABS_TTS_ENABLED).toBe(true);
  });
  it.each([
    { ELEVENLABS_API_KEY: "", ELEVENLABS_VOICE_ID: "voice" },
    { ELEVENLABS_API_KEY: "key", ELEVENLABS_VOICE_ID: "" },
    { ELEVENLABS_API_KEY: "key", ELEVENLABS_VOICE_ID: "voice", DOCUMENT_AUDIO_LEASE_MS: "60000" },
  ])("rejects incomplete or unsafe ElevenLabs configuration %j", (settings) => {
    expect(() => validateEnv({ ...validEnvironment(), ELEVENLABS_TTS_ENABLED: "true", ...settings })).toThrow("Invalid environment variables");
  });
  it("accepts a complete valid configuration", () => {
    const validated = validateEnv(validEnvironment());

    expect(validated.API_PORT).toBe(4000);
    expect(validated.RAG_MIN_VECTOR_SCORE).toBe(0.55);
    expect(validated.STORAGE_DRIVER).toBe("local");
    expect(validated.OCR_ENABLED).toBe(true);
    expect(validated.ADMIN_AUTH_DRIVER).toBe("local");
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

  it("rejects a non-positive chat retention period", () => {
    const source = validEnvironment();
    source.CHAT_RETENTION_DAYS = "0";

    expect(() => validateEnv(source)).toThrow(
      "Invalid environment variables: CHAT_RETENTION_DAYS",
    );
  });

  it.each([
    "AI_SUMMARY_TIMEOUT_MS",
    "AI_SUMMARY_MAX_INPUT_CHARS",
    "AI_SUMMARY_MAX_OUTPUT_CHARS",
  ])("rejects an invalid AI Summary limit in %s", (variable) => {
    const source = validEnvironment();
    source[variable] = "0";

    expect(() => validateEnv(source)).toThrow(
      `Invalid environment variables: ${variable}`,
    );
  });

  it("keeps authentication available when the Gemini key is not yet configured", () => {
    const source = validEnvironment();
    source.GEMINI_API_KEY = "";
    expect(validateEnv(source).GEMINI_API_KEY).toBe("");
    expect(validateEnv(source).AI_SUMMARY_PROVIDER).toBe("gemini");
  });

  it("requires a configured local engine when Audio Version generation is enabled, without ElevenLabs keys", () => {
    const disabled = validEnvironment();
    expect(validateEnv(disabled).TTS_ENABLED).toBe(false);
    const enabled = validEnvironment();
    enabled.TTS_ENABLED = "true";
    expect(() => validateEnv(enabled)).toThrow("PIPER_EXECUTABLE");
    Object.assign(enabled, { PIPER_EXECUTABLE: "piper", PIPER_MODEL_PATH: "/models/voice.onnx", PIPER_VOICE_ID: "vi", PIPER_VOICE_NAME: "Tiếng Việt" });
    expect(validateEnv(enabled).TTS_ENABLED).toBe(true);
    enabled.ELEVENLABS_API_KEY = "server-secret";
    enabled.ELEVENLABS_VOICE_ID = "voice-fixed";
    expect(validateEnv(enabled).TTS_ENABLED).toBe(true);
  });

  it("requires the audio lease to exceed the local synthesis timeout", () => {
    const enabled = { ...validEnvironment(), TTS_ENABLED: "true", PIPER_EXECUTABLE: "piper", PIPER_MODEL_PATH: "/models/voice.onnx", PIPER_VOICE_ID: "vi", PIPER_VOICE_NAME: "Tiếng Việt", DOCUMENT_AUDIO_LEASE_MS: "1000", PIPER_TIMEOUT_MS: "2000" };
    expect(() => validateEnv(enabled)).toThrow("DOCUMENT_AUDIO_LEASE_MS must exceed PIPER_TIMEOUT_MS");
  });

  it("parses named ElevenLabs voices, keeps the default first and rejects malformed IDs", () => {
    expect(parseElevenLabsVoices("voice-default", "Giọng nữ|voice-female,Giọng nam|voice-male")).toEqual([
      { id: "voice-default", name: "Giọng mặc định" }, { id: "voice-female", name: "Giọng nữ" }, { id: "voice-male", name: "Giọng nam" },
    ]);
    expect(() => parseElevenLabsVoices("voice-default", "Giọng lỗi|bad id")).toThrow("ELEVENLABS_VOICES");
  });

  it("parses additional local voices and multi-speaker selections without changing the default", () => {
    expect(parsePiperVoices("vi-default", "Mặc định", "/models/default.onnx", JSON.stringify([{ id: "vi-2", name: "Giọng khác", modelPath: "/models/multi.onnx", speakerId: 2 }]))).toEqual([{ id: "vi-default", name: "Mặc định", modelPath: "/models/default.onnx" }, { id: "vi-2", name: "Giọng khác", modelPath: "/models/multi.onnx", speakerId: 2 }]);
    expect(parsePiperVoices("vi-default", "Mặc định", "/models/default.onnx", "")).toHaveLength(1);
  });
  it.each(["not-json", "{}", '[{"id":"vi-default","name":"duplicate","modelPath":"/models/a.onnx"}]', '[{"id":"bad id","name":"voice","modelPath":"/models/a.onnx"}]', '[{"id":"vi-2","name":"voice","modelPath":"https://example.com/a.onnx"}]', '[{"id":"vi-2","name":"voice","modelPath":"/models/a.onnx","speakerId":-1}]', '[{"id":"vi-2","name":"voice","modelPath":"/models/a.onnx","speakerId":1.5}]', '[{"id":"vi-2","name":"voice","modelPath":"/models/a.onnx","unexpected":"value"}]'])("rejects invalid local voice configuration %s", (configured) => {
    expect(() => parsePiperVoices("vi-default", "Mặc định", "/models/default.onnx", configured)).toThrow("PIPER_VOICES");
  });

  it("rejects Ollama as the active AI provider", () => {
    const source = validEnvironment();
    source.RAG_LLM_PROVIDER = "ollama";
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: RAG_LLM_PROVIDER");
    source.RAG_LLM_PROVIDER = "gemini";
    source.AI_SUMMARY_PROVIDER = "ollama";
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: AI_SUMMARY_PROVIDER");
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
    source.CHUNK_OVERLAP_WORDS = source.CHUNK_SIZE_WORDS;

    expect(() => validateEnv(source)).toThrow(
      "Invalid environment variables: CHUNK_OVERLAP_WORDS",
    );
  });

  it("requires an OCR model when OCR is enabled", () => {
    const source = validEnvironment();
    source.GEMINI_OCR_MODEL = "";
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: GEMINI_OCR_MODEL");
  });

  it("accepts PDF rendition configuration", () => {
    const source = validEnvironment();
    Object.assign(source, {
      LIBREOFFICE_EXECUTABLE: "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
      PREVIEW_CONVERSION_TIMEOUT_MS: "60000",
      MAX_PREVIEW_BYTES: "52428800",
    });
    const validated = validateEnv(source);
    expect(validated.LIBREOFFICE_EXECUTABLE).toContain("soffice.exe");
    expect(validated.PREVIEW_CONVERSION_TIMEOUT_MS).toBe(60000);
  });

  it("rejects an empty LibreOffice executable or invalid preview limits", () => {
    const emptyExecutable = validEnvironment();
    emptyExecutable.LIBREOFFICE_EXECUTABLE = " ";
    expect(() => validateEnv(emptyExecutable)).toThrow("Invalid environment variables: LIBREOFFICE_EXECUTABLE");

    const invalidLimit = validEnvironment();
    invalidLimit.MAX_PREVIEW_BYTES = "0";
    expect(() => validateEnv(invalidLimit)).toThrow("Invalid environment variables: MAX_PREVIEW_BYTES");
  });

  it("keeps local storage backward compatible without Google Drive credentials", () => {
    const source = validEnvironment();
    expect(validateEnv(source).STORAGE_DRIVER).toBe("local");
  });

  it("requires every OAuth credential for Google Drive storage", () => {
    const source = validEnvironment();
    source.STORAGE_DRIVER = "google_drive";
    expect(() => validateEnv(source)).toThrow(
      "Invalid environment variables: GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN, GOOGLE_DRIVE_FOLDER_ID",
    );
  });

  it("accepts Google Drive storage with a complete OAuth configuration", () => {
    const source = validEnvironment();
    Object.assign(source, {
      STORAGE_DRIVER: "google_drive",
      GOOGLE_DRIVE_CLIENT_ID: "client-id",
      GOOGLE_DRIVE_CLIENT_SECRET: "client-secret",
      GOOGLE_DRIVE_REFRESH_TOKEN: "refresh-token",
      GOOGLE_DRIVE_FOLDER_ID: "folder-id",
    });
    expect(validateEnv(source).STORAGE_DRIVER).toBe("google_drive");
  });

  it("rejects a Google Drive folder URL instead of an opaque folder ID", () => {
    const source = validEnvironment();
    Object.assign(source, {
      STORAGE_DRIVER: "google_drive",
      GOOGLE_DRIVE_CLIENT_ID: "client-id",
      GOOGLE_DRIVE_CLIENT_SECRET: "client-secret",
      GOOGLE_DRIVE_REFRESH_TOKEN: "refresh-token",
      GOOGLE_DRIVE_FOLDER_ID: "https://drive.google.com/drive/folders/folder-id",
    });
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: GOOGLE_DRIVE_FOLDER_ID");
  });

  it("accepts the NKS admin authentication driver and its endpoint configuration", () => {
    const source = validEnvironment();
    Object.assign(source, {
      ADMIN_AUTH_DRIVER: "nks",
      NKS_ACCOUNT_LOGIN_URL: "https://account.nks.vn/api/nks/user/login",
      NKS_ACCOUNT_MEDIA_BASE_URL: "https://data.nks.vn/storage/",
      NKS_ACCOUNT_API_TIMEOUT_MS: "10000",
      NKS_ACCOUNT_UPLOAD_TIMEOUT_MS: "60000",
      NKS_ADMIN_IDENTIFIER: "admin@example.com",
      NKS_ADMIN_IDENTIFIERS: " second@example.com, ADMIN@example.com ",
      NKS_LOCAL_ADMIN_USERNAME: "admin",
      NKS_DEFAULT_USER_DEPARTMENT_NAME: "Tài chính",
    });
    const validated = validateEnv(source);
    expect(validated.ADMIN_AUTH_DRIVER).toBe("nks");
    expect(validated.NKS_ACCOUNT_API_TIMEOUT_MS).toBe(10000);
    expect(validated.NKS_ACCOUNT_UPLOAD_TIMEOUT_MS).toBe(60000);
    expect(validated.NKS_ACCOUNT_MEDIA_BASE_URL).toBe("https://data.nks.vn/storage/");
    expect(validated.NKS_DEFAULT_USER_DEPARTMENT_NAME).toBe("Tài chính");
    expect(parseNksAdminIdentifiers(validated.NKS_ADMIN_IDENTIFIER, validated.NKS_ADMIN_IDENTIFIERS)).toEqual(["admin@example.com", "second@example.com"]);
  });

  it("allows the NKS API to start without a default department for existing accounts", () => {
    const source = validEnvironment();
    Object.assign(source, {
      ADMIN_AUTH_DRIVER: "nks",
      NKS_ADMIN_IDENTIFIER: "admin@example.com",
      NKS_LOCAL_ADMIN_USERNAME: "admin",
      NKS_DEFAULT_USER_DEPARTMENT_NAME: "",
    });
    expect(validateEnv(source).NKS_DEFAULT_USER_DEPARTMENT_NAME).toBe("");
  });

  it("rejects malformed additional NKS Admin identifiers", () => {
    const source = validEnvironment();
    Object.assign(source, { ADMIN_AUTH_DRIVER: "nks", NKS_ADMIN_IDENTIFIER: "admin@example.com", NKS_ADMIN_IDENTIFIERS: "invalid identifier", NKS_LOCAL_ADMIN_USERNAME: "admin", NKS_DEFAULT_USER_DEPARTMENT_NAME: "Tài chính" });
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: NKS_ADMIN_IDENTIFIERS");
  });

  it("requires an allowed NKS Admin identity when the NKS driver is enabled", () => {
    const source = validEnvironment();
    source.ADMIN_AUTH_DRIVER = "nks";
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: NKS_ADMIN_IDENTIFIER");
  });
});
