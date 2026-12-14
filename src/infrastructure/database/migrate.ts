import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";

const database = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000
});

async function migrate(): Promise<void> {
  const client = await database.connect();

  try {
    await client.query("BEGIN");
    await client.query(\`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    \`);

    const migrationName = "001_initial_schema";
    const existing = await client.query(
      "SELECT name FROM schema_migrations WHERE name = $1",
      [migrationName]
    );

    if (existing.rowCount === 0) {
      const schema = await readFile(resolve(process.cwd(), "database/schema.sql"), "utf8");
      await client.query(schema);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [migrationName]);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

migrate()
  .catch((error: unknown) => {
    console.error("Database migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await database.end();
  });
