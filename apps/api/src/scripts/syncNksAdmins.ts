import bcrypt from "bcrypt";
import { createHash, randomUUID } from "crypto";
import type { Collection } from "mongodb";
import { env, parseNksAdminIdentifiers } from "../config/env";
import { closeDatabase, connectDatabase } from "../infrastructure/mongodb/connection";
import { MongoAuditRepository, MongoUserRepository } from "../infrastructure/mongodb/authRepositories";
import { MongoMasterDataRepository } from "../infrastructure/mongodb/masterDataRepository";
import type { UserRecord } from "../domain/auth/types";

function localUsername(identifier: string): string {
  if (/^[a-z0-9._-]{3,64}$/i.test(identifier)) return identifier;
  return `nks_${createHash("sha256").update(identifier).digest("hex").slice(0, 20)}`;
}

async function sync(): Promise<void> {
  if (env.ADMIN_AUTH_DRIVER !== "nks") throw new Error("ADMIN_AUTH_DRIVER must be nks");
  const configuredDepartmentName = env.NKS_DEFAULT_USER_DEPARTMENT_NAME.trim();
  if (!configuredDepartmentName) throw new Error("NKS_DEFAULT_USER_DEPARTMENT_NAME is required to sync NKS Admins");
  const identifiers = parseNksAdminIdentifiers(env.NKS_ADMIN_IDENTIFIER, env.NKS_ADMIN_IDENTIFIERS);
  const additionalIdentifiers = identifiers
    .filter((identifier) => identifier !== env.NKS_ADMIN_IDENTIFIER.trim().toLowerCase());

  const db = await connectDatabase();
  const users = new MongoUserRepository(db);
  const masterData = new MongoMasterDataRepository(db);
  const audits = new MongoAuditRepository(db.collection("audit_logs") as Collection);
  await users.ensureIndexes();
  const primaryAdmin = await users.findByUsername(env.NKS_LOCAL_ADMIN_USERNAME.trim().toLowerCase());
  if (!primaryAdmin || primaryAdmin.role !== "ADMIN" || primaryAdmin.status !== "ACTIVE") {
    throw new Error("The mapped primary local Admin must exist and be ACTIVE");
  }
  const departmentName = configuredDepartmentName.toLocaleLowerCase("vi");
  const financeDepartment = (await masterData.listDepartments("ACTIVE")).find((department) => department.name.trim().toLocaleLowerCase("vi") === departmentName);
  if (!financeDepartment) throw new Error(`Active department not found: ${env.NKS_DEFAULT_USER_DEPARTMENT_NAME}`);

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let demoted = 0;
  const configuredAdminIds = new Set([primaryAdmin.id]);
  for (const identifier of additionalIdentifiers) {
    const existing = await users.findByLogin(identifier);
    if (existing) {
      configuredAdminIds.add(existing.id);
      const needsUpdate = existing.role !== "ADMIN" || existing.status !== "ACTIVE" || existing.department_id !== undefined || existing.auth_source !== "NKS";
      if (!needsUpdate) { unchanged += 1; continue; }
      const values: Partial<UserRecord> = { role: "ADMIN", status: "ACTIVE", auth_source: "NKS", department_id: undefined, token_version: existing.token_version + 1, updated_at: new Date() };
      await users.update(existing.id, values);
      updated += 1;
      continue;
    }

    const now = new Date();
    const createdAdmin = await users.create({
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
    configuredAdminIds.add(createdAdmin.id);
    created += 1;
  }

  const currentAdmins: UserRecord[] = [];
  for (let page = 1; ; page += 1) {
    const result = await users.list({ page, limit: 100, role: "ADMIN", sort_by: "display_name", sort_order: "asc" });
    currentAdmins.push(...result.users);
    if (page * 100 >= result.total) break;
  }
  for (const account of currentAdmins) {
    if (configuredAdminIds.has(account.id)) continue;
    await users.update(account.id, { role: "USER", department_id: financeDepartment.id, token_version: account.token_version + 1, updated_at: new Date() });
    await audits.write({ actor_user_id: primaryAdmin.id, action: "USER_ROLE_CHANGED", resource_type: "USER", resource_id: account.id, request_id: randomUUID(), outcome: "SUCCESS", metadata: { from_role: "ADMIN", to_role: "USER", department_id: financeDepartment.id }, created_at: new Date() });
    demoted += 1;
  }

  await audits.write({ actor_user_id: primaryAdmin.id, action: "NKS_ADMINS_SYNCED", resource_type: "USER", request_id: randomUUID(), outcome: "SUCCESS", metadata: { configured: identifiers.length, created, updated, unchanged, demoted, default_user_department_id: financeDepartment.id }, created_at: new Date() });
  console.log(JSON.stringify({ event: "nks_admins_synced", configured: identifiers.length, created, updated, unchanged, demoted }));
}

void sync()
  .catch((error: unknown) => {
    console.error(JSON.stringify({ event: "nks_admins_sync_failed", message: error instanceof Error ? error.message : "Unknown error" }));
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
