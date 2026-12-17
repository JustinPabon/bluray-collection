import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const DATABASE_URL = process.env.DATABASE_URL ?? "file:data/collection.db";

// Reuse one client across dev-server hot reloads.
const globalForDb = globalThis as unknown as { libsqlClient?: Client };

function makeClient() {
  const client = createClient({ url: DATABASE_URL });
  // SQLite enforces foreign keys only when asked, per connection.
  void client.execute("PRAGMA foreign_keys = ON");
  return client;
}

const client = globalForDb.libsqlClient ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForDb.libsqlClient = client;

export const db = drizzle(client, { schema });
export type Db = typeof db;
