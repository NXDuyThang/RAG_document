import { MasterDataService } from "../../src/domain/masterData/MasterDataService";
import type { UserRecord } from "../../src/domain/auth/types";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const now = new Date();
const admin: UserRecord = { id: "64a000000000000000000001", username: "admin", password_hash: "unused", display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
const departmentA = "64b000000000000000000001";
const departmentB = "64b000000000000000000002";

describe("MasterDataService", () => {
  it("rejects missing parents, self-parenting and hierarchy cycles", async () => {
    const repository = new InMemoryMasterData([
      { id: departmentA, name: "A", code: "AA", status: "ACTIVE", created_at: now, updated_at: now },
      { id: departmentB, name: "B", code: "BB", parent_id: departmentA, status: "ACTIVE", created_at: now, updated_at: now },
    ]);
    const service = new MasterDataService(repository);
    await expect(service.createDepartment({ name: "C", code: "CC", parent_id: "64b000000000000000000099" }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.updateDepartment(departmentA, { parent_id: departmentA }, admin)).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.updateDepartment(departmentA, { parent_id: departmentB }, admin)).rejects.toMatchObject({ statusCode: 400 });
  });

  it("blocks deactivation while active users or documents still reference a department", async () => {
    const repository = new InMemoryMasterData([{ id: departmentA, name: "A", code: "AA", status: "ACTIVE", created_at: now, updated_at: now }], [], new Map([[departmentA, { users: true }]]));
    await expect(new MasterDataService(repository).updateDepartment(departmentA, { status: "INACTIVE" }, admin)).rejects.toMatchObject({ statusCode: 409 });
  });
});
