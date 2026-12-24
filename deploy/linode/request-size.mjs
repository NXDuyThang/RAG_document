import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const envPath = process.argv[2];
if (!envPath) throw new Error("Usage: node deploy/linode/request-size.mjs <api.env>");
const config = parseEnv(readFileSync(envPath, "utf8"));

function setting(name, fallback) {
  const value = Number(config[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error("Invalid " + name);
  return value;
}

// REQUEST_SIZE covers the whole body. Express still enforces each file cap.
const documentBytes = setting("MAX_UPLOAD_BYTES");
const attachmentBytes = setting("RAG_ATTACHMENT_MAX_FILES", 3) * setting("RAG_ATTACHMENT_MAX_BYTES", 5 * 1024 * 1024);
const profileBytes = Math.ceil(setting("NKS_PROFILE_IMAGE_MAX_BYTES", 2 * 1024 * 1024) * 4 / 3);
console.log(Math.max(documentBytes, attachmentBytes, profileBytes) + 1024 * 1024);
