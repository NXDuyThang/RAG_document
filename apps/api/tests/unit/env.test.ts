import { parseElevenLabsVoices, parseNksAdminIdentifiers, parsePiperVoices, validateEnv } from "../../src/config/env";

test("document question cache and concurrency limits are bounded with backwards-compatible defaults",()=>{
  const env=validateEnv(validEnvironment());expect(env.DOCUMENT_QUESTIONS_CACHE_TTL_MS).toBe(3600000);expect(env.DOCUMENT_QUESTIONS_CACHE_MAX_ENTRIES).toBe(100);expect(env.DOCUMENT_QUESTIONS_MAX_CONCURRENT).toBe(1);
  for(const [name,value] of [["DOCUMENT_QUESTIONS_CACHE_TTL_MS","86400001"],["DOCUMENT_QUESTIONS_CACHE_MAX_ENTRIES","1001"],["DOCUMENT_QUESTIONS_MAX_CONCURRENT","9"],["DOCUMENT_QUESTIONS_MAX_CONCURRENT","0"]])expect(()=>validateEnv({...validEnvironment(),[name!]:value})).toThrow();
});

test("submission rate limits have a backward-compatible default and reject invalid values", () => {
  expect(validateEnv(validEnvironment()).SUBMISSION_RATE_LIMIT_PER_15_MINUTES).toBe(10);
  expect(validateEnv({ ...validEnvironment(), SUBMISSION_RATE_LIMIT_PER_15_MINUTES: "20" }).SUBMISSION_RATE_LIMIT_PER_15_MINUTES).toBe(20);
  for (const value of ["0", "-1", "1.5", "Infinity"]) expect(() => validateEnv({ ...validEnvironment(), SUBMISSION_RATE_LIMIT_PER_15_MINUTES: value })).toThrow();
});

test.each(["RAG_LLM_PROVIDER", "AI_SUMMARY_PROVIDER"])("validates OpenAI generation configuration for %s", (provider) => {
  const source = { ...validEnvironment(), [provider]: "openai" };
  expect(() => validateEnv(source)).toThrow("OPENAI_API_KEY");
  expect(() => validateEnv({ ...source, OPENAI_API_KEY: "test" })).toThrow("OPENAI_CHAT_MODEL");
  expect(validateEnv({ ...source, OPENAI_API_KEY: "test", OPENAI_CHAT_MODEL: "configured" }).OPENAI_CHAT_MAX_OUTPUT_TOKENS).toBe(2048);
  expect(() => validateEnv({ ...source, OPENAI_API_KEY: "test", OPENAI_CHAT_MODEL: "configured", OPENAI_CHAT_MAX_OUTPUT_TOKENS: "0" })).toThrow();
});

test("remote planner requires a private key and configured model only when selected", () => {
  const base = validEnvironment();
  expect(validateEnv({ ...base, RAG_PLANNER_PROVIDER: "auto" }).RAG_PLANNER_PROVIDER).toBe("auto");
  expect(() => validateEnv({ ...base, RAG_PLANNER_PROVIDER: "openai" })).toThrow("OPENAI_API_KEY");
  expect(() => validateEnv({ ...base, RAG_PLANNER_PROVIDER: "auto", OPENAI_API_KEY: "test-key" })).toThrow("OPENAI_PLANNER_MODEL");
  expect(() => validateEnv({ ...base, RAG_PLANNER_PROVIDER: "openai", OPENAI_API_KEY: "bad\nkey", OPENAI_PLANNER_MODEL: "model" })).toThrow("OPENAI_API_KEY");
  expect(validateEnv({ ...base, RAG_PLANNER_PROVIDER: "openai", OPENAI_API_KEY: "test-key", OPENAI_PLANNER_MODEL: "model" }).OPENAI_PLANNER_TIMEOUT_MS).toBe(10000);
});

test.each(["RAG_MAX_OUTPUT_TOKENS", "RAG_PLANNER_MAX_OUTPUT_TOKENS"])("validates positive integer budget %s", (key) => {
  expect(validateEnv({ ...validEnvironment(), [key]: "512" })[key as "RAG_MAX_OUTPUT_TOKENS"]).toBe(512);
  for (const value of ["0", "-1", "1.5", "Infinity"]) expect(() => validateEnv({ ...validEnvironment(), [key]: value })).toThrow();
});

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
    AI_SUMMARY_PROVIDER: "ollama",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    OLLAMA_CHAT_MODEL: "test-chat",
    OLLAMA_EMBEDDING_MODEL: "test-embed",
    OLLAMA_OCR_MODEL: "test-vision",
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
    RAG_LLM_PROVIDER: "ollama",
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

test.each(["-2", "1.5", "NaN", "9007199254740992"])("rejects unsafe chat GPU layer value %s", (value) => {
  expect(() => validateEnv({ ...validEnvironment(), OLLAMA_CHAT_GPU_LAYERS: value })).toThrow("OLLAMA_CHAT_GPU_LAYERS");
});

test.each(["-1", "0", "16"])("accepts chat GPU offload %s and CPU thread settings", (value) => {
  expect(validateEnv({ ...validEnvironment(), OLLAMA_CHAT_GPU_LAYERS: value, OLLAMA_CHAT_NUM_THREADS: "6", OLLAMA_CHAT_KEEP_ALIVE_SECONDS: "900" })).toMatchObject({ OLLAMA_CHAT_GPU_LAYERS: value, OLLAMA_CHAT_NUM_THREADS: 6, OLLAMA_CHAT_KEEP_ALIVE_SECONDS: 900 });
});

test.each([{ OLLAMA_CHAT_NUM_THREADS: "-1" }, { OLLAMA_CHAT_NUM_THREADS: "1.5" }, { OLLAMA_CHAT_KEEP_ALIVE_SECONDS: "0" }])("rejects invalid chat runtime settings %j", (settings) => {
  expect(() => validateEnv({ ...validEnvironment(), ...settings })).toThrow();
});

test.each(["PROCESSING_CONCURRENCY", "PROCESSING_EMBEDDING_BATCH_SIZE", "PROCESSING_SWEEP_INTERVAL_MS", "PDF_TABLE_EXTRACTION_TIMEOUT_MS"])("rejects nonpositive worker setting %s", (key) => {
  expect(() => validateEnv({ ...validEnvironment(), [key]: "0" })).toThrow();
});

test("accepts bounded-recovery settings independently from JWT duration", () => {
  const config = validateEnv({ ...validEnvironment(), PROCESSING_CONCURRENCY: "2", PROCESSING_EMBEDDING_BATCH_SIZE: "16", PROCESSING_MAX_RECOVERIES: "0", PROCESSING_SWEEP_INTERVAL_MS: "10000", JWT_ACCESS_TTL: "1m" });
  expect(config.PROCESSING_MAX_RECOVERIES).toBe(0);
  expect(config.PROCESSING_CONCURRENCY).toBe(2);
  expect(config.PROCESSING_EMBEDDING_BATCH_SIZE).toBe(16);
});

test.each([
  { OCR_PREFETCH_PAGES: "0" }, { OCR_PREFETCH_PAGES: "9" },
  { OCR_MAX_CONCURRENT_REQUESTS: "0" }, { OCR_MAX_CONCURRENT_REQUESTS: "5" },
  { OCR_CONTEXT_LENGTH: "100" }, { OCR_NUM_THREADS: "-1" },
  { OCR_GPU_LAYERS: "-2" }, { OCR_GPU_LAYERS: "1.5" }, { OCR_KEEP_ALIVE_SECONDS: "0" },
])("rejects invalid OCR pipeline/runtime setting %j", (settings) => {
  expect(() => validateEnv({ ...validEnvironment(), ...settings })).toThrow();
});

test("supports automatic CPU/GPU offload or explicit CPU mode without changing the RAG context", () => {
  const auto = validateEnv({ ...validEnvironment(), OCR_CONTEXT_LENGTH: "4096", OCR_GPU_LAYERS: "-1", OCR_NUM_THREADS: "6" });
  expect(auto.OCR_CONTEXT_LENGTH).toBe(4096);
  expect(auto.OCR_NUM_THREADS).toBe(6);
  const cpu = validateEnv({ ...validEnvironment(), OCR_GPU_LAYERS: "0", OCR_CONTEXT_LENGTH: "0" });
  expect(cpu.OCR_GPU_LAYERS).toBe("0");
  expect(cpu.OCR_CONTEXT_LENGTH).toBe(0);
});

describe("environment configuration", () => {
  it("enables the read-only Agent by default and supports an explicit fixed-RAG fallback", () => {
    expect(validateEnv(validEnvironment()).RAG_AGENT_ENABLED).toBe(true);
    expect(validateEnv({ ...validEnvironment(), RAG_AGENT_ENABLED: "false" }).RAG_AGENT_ENABLED).toBe(false);
  });
  it.each([
    { RAG_AGENT_MAX_STEPS: "0" }, { RAG_AGENT_MAX_STEPS: "21" }, { RAG_AGENT_MAX_TOOL_CALLS: "51" },
    { RAG_AGENT_MAX_EVIDENCE: "101" }, { RAG_AGENT_TIMEOUT_MS: "900001" },
    { RAG_AGENT_MAX_TOOL_RESULT_CHARS: "511" }, { RAG_AGENT_MAX_TOOL_RESULT_CHARS: "999999" },
  ])("rejects unbounded or unusable Agent settings %j", (settings) => {
    expect(() => validateEnv({ ...validEnvironment(), RAG_AGENT_ENABLED: "true", ...settings })).toThrow("RAG_AGENT");
  });
  const vieneu = { VIENEU_TTS_ENABLED: "true", VIENEU_PYTHON: "/runtime/python", VIENEU_SCRIPT: "/runtime/runner.py", VIENEU_MODEL_DIR: "/models/nano", VIENEU_MODEL_ID: "nano-v1", VIENEU_VOICE_ID: "vi-nano", VIENEU_VOICE_NAME: "VieNeu", VIENEU_PRESET: "Minh Quân" };
  it("enables VieNeu independently and leaves it disabled by default", () => {
    expect(validateEnv(validEnvironment()).VIENEU_TTS_ENABLED).toBe(false);
    expect(validateEnv({ ...validEnvironment(), ...vieneu }).VIENEU_TTS_ENABLED).toBe(true);
  });
  it("supports longer playlists with bounded local attempts/queue and shorter individual text", () => {
    expect(validateEnv({ ...validEnvironment(), ...vieneu })).toMatchObject({ DOCUMENT_AUDIO_MAX_INPUT_CHARS: 900, DOCUMENT_AUDIO_MAX_SECTIONS: 1000, DOCUMENT_AUDIO_MAX_BYTES: 536870912, VIENEU_TIMEOUT_MS: 300000, VIENEU_SEED: 42, VIENEU_MAX_ATTEMPTS: 2, VIENEU_MAX_QUEUE: 4, VIENEU_MAX_OUTPUT_BYTES: 16777216 });
  });
  it("enables bounded warm reuse and permits explicit one-shot mode", () => {
    expect(validateEnv({ ...validEnvironment(), ...vieneu }).VIENEU_KEEP_ALIVE_MS).toBe(30000);
    expect(validateEnv({ ...validEnvironment(), ...vieneu, VIENEU_KEEP_ALIVE_MS: "0" }).VIENEU_KEEP_ALIVE_MS).toBe(0);
    for (const value of ["-1", "300001"]) expect(() => validateEnv({ ...validEnvironment(), ...vieneu, VIENEU_KEEP_ALIVE_MS: value })).toThrow("VIENEU_KEEP_ALIVE_MS");
  });
  it.each([{ VIENEU_SEED: "-1" }, { VIENEU_SEED: "2147483648" }, { VIENEU_MAX_ATTEMPTS: "4" }, { VIENEU_MAX_ATTEMPTS: "0" }, { VIENEU_MAX_QUEUE: "17" }, { VIENEU_QUEUE_TIMEOUT_MS: "0" }, { VIENEU_MAX_OUTPUT_BYTES: "0" }])("rejects invalid long audio runtime limits %j", settings => {
    expect(() => validateEnv({ ...validEnvironment(), ...vieneu, ...settings })).toThrow("Invalid environment variables");
  });
  it.each([{ VIENEU_PYTHON: "" }, { VIENEU_MODEL_ID: "" }, { VIENEU_PRESET: "" }, { VIENEU_VOICE_ID: "bad voice" }, { VIENEU_THREADS: "13" }, { VIENEU_STEPS: "33" }, { VIENEU_THREADS: "0" }, { DOCUMENT_AUDIO_LEASE_MS: "120000" }])("rejects invalid VieNeu settings %j", (settings) => {
    expect(() => validateEnv({ ...validEnvironment(), ...vieneu, ...settings })).toThrow("Invalid environment variables");
  });
  it("requires all three runtime settings to expose CUDA", () => {
    const cpu = { ...validEnvironment(), ...vieneu };
    const paths = { VIENEU_GPU_PYTHON: "/opt/cuda/python", VIENEU_GPU_MODEL_DIR: "/opt/turbo" };
    expect(validateEnv(cpu).VIENEU_GPU_PYTHON).toBe("");
    expect(() => validateEnv({ ...cpu, ...paths })).toThrow("VIENEU_GPU_MODEL_ID");
    expect(validateEnv({ ...cpu, ...paths, VIENEU_GPU_MODEL_ID: "turbo-revision" })).toMatchObject(paths);
  });
  it.each([
    { ELEVENLABS_TTS_ENABLED: "true", ELEVENLABS_API_KEY: "", ELEVENLABS_API_BASE_URL: "invalid" },
    { TTS_ENABLED: "true", PIPER_EXECUTABLE: "", PIPER_TIMEOUT_MS: "invalid" },
    { ELEVENLABS_TTS_ENABLED: "true", ELEVENLABS_PRONUNCIATION_DICTIONARY_ID: "retired" },
  ])("ignores retired speech provider settings %j", settings => {
    const validated = validateEnv({ ...validEnvironment(), ...settings });
    expect(validated.VIENEU_TTS_ENABLED).toBe(false);
    expect(Object.keys(validated)).not.toContain("ELEVENLABS_TTS_ENABLED");
    expect(Object.keys(validated)).not.toContain("TTS_ENABLED");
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
    expect(validateEnv(source).AI_SUMMARY_PROVIDER).toBe("ollama");
  });

  it("requires VieNeu paths only when VieNeu generation is enabled", () => {
    expect(validateEnv(validEnvironment()).VIENEU_TTS_ENABLED).toBe(false);
    expect(() => validateEnv({ ...validEnvironment(), VIENEU_TTS_ENABLED: "true" })).toThrow("VIENEU configuration");
    expect(validateEnv({ ...validEnvironment(), ...vieneu }).VIENEU_TTS_ENABLED).toBe(true);
  });
  it("checks the VieNeu generation lease against its own timeout", () => {
    expect(() => validateEnv({ ...validEnvironment(), ...vieneu, DOCUMENT_AUDIO_LEASE_MS: "1000", VIENEU_TIMEOUT_MS: "2000" })).toThrow("DOCUMENT_AUDIO_LEASE_MS must exceed VIENEU_TIMEOUT_MS");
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

  it("rejects Gemini for Summary and RAG", () => {
    const source = validEnvironment();
    source.RAG_LLM_PROVIDER = "gemini";
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: RAG_LLM_PROVIDER");
    source.RAG_LLM_PROVIDER = "ollama";
    source.AI_SUMMARY_PROVIDER = "gemini";
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: AI_SUMMARY_PROVIDER");
  });

  it.each(["OLLAMA_CHAT_MODEL", "OLLAMA_EMBEDDING_MODEL", "OLLAMA_OCR_MODEL"])("rejects an empty required model %s", (name) => {
    expect(() => validateEnv({ ...validEnvironment(), [name]: "  " })).toThrow(name);
  });

  it.each([{ OLLAMA_BASE_URL: "invalid" }, { OLLAMA_TIMEOUT_MS: "0" }, { OLLAMA_CONTEXT_LENGTH: "0" }])("rejects invalid Ollama settings %j", (settings) => {
    expect(() => validateEnv({ ...validEnvironment(), ...settings })).toThrow("Invalid environment variables");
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
    source.OLLAMA_OCR_MODEL = "";
    expect(() => validateEnv(source)).toThrow("Invalid environment variables: OLLAMA_OCR_MODEL");
  });

  it("accepts Gemini for OCR without an Ollama vision model", () => {
    const validated = validateEnv({ ...validEnvironment(), OCR_PROVIDER: "gemini", OLLAMA_OCR_MODEL: "", GEMINI_API_KEY: "test-key" });
    expect(validated.OCR_PROVIDER).toBe("gemini");
    expect(validated.GEMINI_OCR_MODEL).toBe("gemini-3.5-flash-lite");
    expect(validated.RAG_LLM_PROVIDER).toBe("ollama");
  });

  it("accepts local Tesseract without cloud credentials or a vision model", () => {
    const validated = validateEnv({ ...validEnvironment(), OCR_PROVIDER: "tesseract", OLLAMA_OCR_MODEL: "", GEMINI_API_KEY: "" });
    expect(validated.TESSERACT_LANGUAGES).toBe("vie+eng");
    expect(validated.TESSERACT_THREADS).toBe(2);
  });

  it.each([
    [{ TESSERACT_EXECUTABLE: " " }, "TESSERACT_EXECUTABLE"],
    [{ TESSERACT_LANGUAGES: "vie;malicious" }, "TESSERACT_LANGUAGES"],
    [{ TESSERACT_THREADS: "9" }, "TESSERACT_THREADS"],
    [{ TESSERACT_THREADS: "0" }, "TESSERACT_THREADS"],
    [{ TESSERACT_PSM: "0" }, "TESSERACT_PSM"],
    [{ TESSERACT_MAX_OUTPUT_BYTES: "0" }, "TESSERACT_MAX_OUTPUT_BYTES"],
  ])("rejects invalid Tesseract configuration %j", (settings, field) => {
    expect(() => validateEnv({ ...validEnvironment(), OCR_PROVIDER: "tesseract", ...settings })).toThrow(field);
  });

  it.each([
    [{ OCR_PROVIDER: "unknown" }, "OCR_PROVIDER"],
    [{ GEMINI_API_KEY: " " }, "GEMINI_API_KEY"],
    [{ GEMINI_OCR_MODEL: " " }, "GEMINI_OCR_MODEL"],
    [{ GEMINI_API_BASE_URL: "http://example.test/v1beta/" }, "GEMINI_API_BASE_URL"],
  ])("rejects invalid enabled Gemini OCR configuration %j", (settings, field) => {
    expect(() => validateEnv({ ...validEnvironment(), OCR_PROVIDER: "gemini", GEMINI_API_KEY: "test-key", ...settings })).toThrow(field);
  });

  it("allows a disabled Gemini OCR configuration without a key", () => {
    expect(validateEnv({ ...validEnvironment(), OCR_ENABLED: "false", OCR_PROVIDER: "gemini", GEMINI_API_KEY: "" }).OCR_ENABLED).toBe(false);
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


test('recent answer context defaults on with a five-turn window and supports explicit opt-out',()=>{
 const current=validateEnv(validEnvironment());expect(current.RAG_HISTORY_MAX_TURNS).toBe(5);expect(current.RAG_PLANNER_INCLUDE_HISTORY_ANSWERS).toBe(true);
 expect(validateEnv({...validEnvironment(),RAG_PLANNER_INCLUDE_HISTORY_ANSWERS:'false'}).RAG_PLANNER_INCLUDE_HISTORY_ANSWERS).toBe(false);
 expect(()=>validateEnv({...validEnvironment(),RAG_PLANNER_INCLUDE_HISTORY_ANSWERS:'invalid'})).toThrow();
});

test("sets separate, validated history limits for document chat", () => {
  const source = validEnvironment();
  expect(validateEnv(source)).toMatchObject({ RAG_DOCUMENT_HISTORY_MAX_TURNS: 10, RAG_DOCUMENT_HISTORY_MAX_CHARS: 12000 });
  expect(validateEnv({ ...source, RAG_DOCUMENT_HISTORY_MAX_TURNS: "12" }).RAG_DOCUMENT_HISTORY_MAX_TURNS).toBe(12);
  expect(() => validateEnv({ ...source, RAG_DOCUMENT_HISTORY_MAX_CHARS: "0" })).toThrow("Invalid environment variables: RAG_DOCUMENT_HISTORY_MAX_CHARS");
});
