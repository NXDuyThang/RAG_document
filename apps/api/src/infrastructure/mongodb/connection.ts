import { setServers } from "dns";
import { Db, MongoClient } from "mongodb";
import { env } from "../../config/env";

let client: MongoClient | undefined;
let database: Db | undefined;

const configuredDnsServers = env.MONGODB_DNS_SERVERS.split(",")
  .map((server) => server.trim())
  .filter(Boolean);

if (configuredDnsServers.length > 0) {
  setServers(configuredDnsServers);
}

export function getDatabase(): Db {
  if (database !== undefined) return database;
  client = new MongoClient(env.MONGODB_URI);
  database = client.db(env.MONGODB_DATABASE);
  return database;
}

export async function connectDatabase(): Promise<Db> {
  const db = getDatabase();
  await client?.connect();
  return db;
}

export async function closeDatabase(): Promise<void> {
  await client?.close();
  client = undefined;
  database = undefined;
}
