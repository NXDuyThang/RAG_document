import bcrypt from "bcrypt";
import { createHash, randomUUID } from "crypto";
import type { Collection } from "mongodb";
import { env, parseNksAdminIdentifiers } from "../config/env";
import { closeDatabase, connectDatabase } from "../infrastructure/mongodb/connection";
import { MongoAuditRepository, MongoUserRepository } from "../infrastructure/mongodb/authRepositories";
import type { UserRecord } from "../domain/auth/types";

function localUsername(identifier: string): string {
  if (/^[a-z0-9._-]{3,64}$/i.test(identifier)) return identifier;
  return `nks_${createHash("sha256").update(identifier).digest("hex").slice(0, 20)}`;
}

async function sync(): Promise<void> {
  if (env.ADMIN_AUTH_DRIVER !== "nks") throw new Error("ADMIN_AUTH_DRIVER must be nks");
  const identifiers = parseNksAdminIdentifiers(env.NKS_ADMIN_IDENTIFIER, env.NKS_ADMIN_IDENTIFIERS)
    .filter((identifier) => identifier !== env.NKS_ADMIN_IDENTIFIER.trim().toLowerCase());
  if (identifiers.length === 0) throw new Error("NKS_ADMIN_IDENTIFIERS must contain at least one additional identifier");

  const db = await connectDatabase();
  const users = new MongoUserRepository(db);
  const audits = new MongoAuditRepository(db.collection("audit_logs") as Collection);
  await users.ensureIndexes();
  const primaryAdmin = await users.findByUsername(env.NKS_LOCAL_ADMIN_USERNAME.trim().toLowerCase());
  if (!primaryAdmin || primaryAdmin.role !== "ADMIN" || primaryAdmin.status !== "ACTIVE") {
    throw new Error("The mapped primary local Admin must exist and be ACTIVE");
  }

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  for (const identifier of identifiers) {
    const existing = await users.findByLogin(identifier);
    if (existing) {
      const needsUpdate = existing.role !== "ADMIN" || existing.status !== "ACTIVE" || existing.department_id !== undefined || existing.auth_source !== "NKS";
      if (!needsUpdate) { unchanged += 1; continue; }
      const values: Partial<UserRecord> = { role: "ADMIN", status: "ACTIVE", auth_source: "NKS", department_id: undefined, token_version: existing.token_version + 1, updated_at: new Date() };
      await users.update(existing.id, values);
      updated += 1;
      continue;
    }

    const now = new Date();
    await users.create({
      username: localUsername(identifier),
      ...(identifier.includes("@") ? { email: identifier } : {}),
      password_hash: await bcrypt.hash(randomUUID(), env.BCRYPT_ROUNDS),
      display_name: identifier,
      role: "ADMIN",
      status: "ACTIVE",
      auth_source: "NKS",
      token_version: 0,
      created_by: primaryAdmin.id,
      created_at: now,
      updated_at: now,
    });
    created += 1;
  }

  await audits.write({ actor_user_id: primaryAdmin.id, action: "NKS_ADMINS_SYNCED", resource_type: "USER", request_id: randomUUID(), outcome: "SUCCESS", metadata: { configured: identifiers.length, created, updated, unchanged }, created_at: new Date() });
  console.log(JSON.stringify({ event: "nks_admins_synced", configured: identifiers.length, created, updated, unchanged }));
}

void sync()
  .catch((error: unknown) => {
    console.error(JSON.stringify({ event: "nks_admins_sync_failed", message: error instanceof Error ? error.message : "Unknown error" }));
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
