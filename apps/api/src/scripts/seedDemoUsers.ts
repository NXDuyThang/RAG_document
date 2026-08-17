import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import type { Collection, Db, ObjectId } from "mongodb";
import { env, parseDurationSeconds } from "../config/env";
import { closeDatabase, connectDatabase } from "../infrastructure/mongodb/connection";
import { MongoAuditRepository, MongoDepartmentRepository, MongoUserRepository } from "../infrastructure/mongodb/authRepositories";
import { AuthService } from "../domain/auth/AuthService";
import type { UserRecord } from "../domain/auth/types";
import { readDemoUserPasswords } from "./demoUsersConfig";

const ADMIN_USERNAME = "admin";
const EMPLOYEE_USERNAME = "user_tchc";

interface DepartmentDocument {
  _id: ObjectId;
  code: string;
  name: string;
  status: "ACTIVE" | "INACTIVE";
  created_at: Date;
  updated_at: Date;
}

async function ensureDepartment(db: Db): Promise<string> {
  const departments = db.collection<DepartmentDocument>("departments");
  await departments.createIndex({ code: 1 }, { unique: true, name: "departments_code_unique" });
  const now = new Date();
  const department = await departments.findOneAndUpdate(
    { code: "TCHC" },
    {
      $set: { name: "Phòng Tổ chức - Hành chính", status: "ACTIVE", updated_at: now },
      $setOnInsert: { created_at: now },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (department === null) throw new Error("Could not create the TCHC department");
  return department._id.toHexString();
}

async function ensureBootstrapAdmin(db: Db, password: string): Promise<UserRecord> {
  const users = new MongoUserRepository(db);
  const existing = await users.findByUsername(ADMIN_USERNAME);
  if (existing !== null) {
    if (existing.role !== "ADMIN") throw new Error("Existing demo username 'admin' is not an ADMIN");
    const passwordMatches = await bcrypt.compare(password, existing.password_hash);
    const values: Partial<UserRecord> = {};
    if (existing.status !== "ACTIVE") values.status = "ACTIVE";
    if (!passwordMatches || existing.status !== "ACTIVE") values.token_version = existing.token_version + 1;
    if (!passwordMatches) values.password_hash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    if (Object.keys(values).length === 0) return existing;
    values.updated_at = new Date();
    const updated = await users.update(existing.id, values);
    if (updated === null) throw new Error("Could not update demo Admin");
    return updated;
  }

  const now = new Date();
  return users.create({
    username: ADMIN_USERNAME,
    password_hash: await bcrypt.hash(password, env.BCRYPT_ROUNDS),
    display_name: "Quản trị viên Demo",
    role: "ADMIN",
    status: "ACTIVE",
    token_version: 0,
    created_at: now,
    updated_at: now,
  });
}

async function ensureEmployee(db: Db, admin: UserRecord, departmentId: string, password: string): Promise<void> {
  const users = new MongoUserRepository(db);
  const service = new AuthService(
    users,
    new MongoDepartmentRepository(db.collection("departments")),
    new MongoAuditRepository(db.collection("audit_logs") as Collection),
    {
      jwtSecret: env.JWT_ACCESS_SECRET,
      jwtTtl: env.JWT_ACCESS_TTL,
      jwtTtlSeconds: parseDurationSeconds(env.JWT_ACCESS_TTL),
      bcryptRounds: env.BCRYPT_ROUNDS,
    },
  );
  const existing = await users.findByUsername(EMPLOYEE_USERNAME);
  if (existing === null) {
    await service.createUser({
      username: EMPLOYEE_USERNAME,
      password,
      display_name: "Nhân viên TCHC Demo",
      role: "USER",
      department_id: departmentId,
    }, admin, randomUUID());
    return;
  }
  if (existing.role !== "USER") throw new Error("Existing demo username 'user_tchc' is not a USER");
  const passwordMatches = await bcrypt.compare(password, existing.password_hash);
  const profileChanged = existing.department_id !== departmentId || existing.status !== "ACTIVE";
  if (!passwordMatches || profileChanged) {
    await service.updateUser(existing.id, {
      ...(!passwordMatches ? { password } : {}),
      ...(existing.department_id !== departmentId ? { department_id: departmentId } : {}),
    }, admin, randomUUID());
    if (existing.status !== "ACTIVE") await service.changeStatus(existing.id, "ACTIVE", admin, randomUUID());
  }
}

async function seed(): Promise<void> {
  const passwords = readDemoUserPasswords(process.env);
  const db = await connectDatabase();
  const users = new MongoUserRepository(db);
  await users.ensureIndexes();
  const departmentId = await ensureDepartment(db);
  const admin = await ensureBootstrapAdmin(db, passwords.admin);
  await ensureEmployee(db, admin, departmentId, passwords.employee);
  await db.collection("audit_logs").insertOne({
    actor_user_id: undefined,
    action: "DEMO_USERS_SEEDED",
    resource_type: "users",
    request_id: randomUUID(),
    outcome: "SUCCESS",
    metadata: { usernames: `${ADMIN_USERNAME},${EMPLOYEE_USERNAME}` },
    created_at: new Date(),
  });
  console.log(JSON.stringify({ event: "demo_users_seeded", usernames: [ADMIN_USERNAME, EMPLOYEE_USERNAME] }));
}

void seed()
  .catch((error: unknown) => {
    console.error(JSON.stringify({ event: "demo_users_seed_failed", message: error instanceof Error ? error.message : "Unknown error" }));
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
