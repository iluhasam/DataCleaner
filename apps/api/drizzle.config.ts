import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Only used by `drizzle-kit push/studio`; `generate` needs no DB connection.
    url: process.env.DATABASE_URL ?? "postgres://adc:adc_dev_password@localhost:5432/adc",
  },
});
