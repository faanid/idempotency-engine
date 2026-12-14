import "dotenv/config";
import { app } from "./app.js";
import { closeDatabase } from "./infrastructure/database/pool.js";

const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => {
  console.log(\`HTTP server listening on port \${port}\`);
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  console.log(\`\${signal} received. Shutting down.\`);

  server.close(async (error) => {
    try {
      await closeDatabase();
      if (error) {
        console.error("HTTP server shutdown failed:", error);
        process.exitCode = 1;
      }
    } catch (databaseError) {
      console.error("Database shutdown failed:", databaseError);
      process.exitCode = 1;
    }
  });
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
