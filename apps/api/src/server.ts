import { runMigrations } from "@adc/db";
import { ensureBucket } from "@adc/storage";
import { buildApp } from "./app";
import { env } from "./env";
import { storage } from "./clients";

async function main(): Promise<void> {
  // Apply migrations and ensure the bucket exists before accepting traffic.
  await runMigrations(env.DATABASE_URL);
  await ensureBucket(storage);

  const app = await buildApp();
  await app.listen({ host: "0.0.0.0", port: env.API_PORT });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "shutting down");
    await app.close();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("fatal: failed to start api", err);
  process.exit(1);
});
