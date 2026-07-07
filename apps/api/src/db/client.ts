import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

/**
 * Single shared postgres.js connection pool for the API process.
 * `max: 10` is fine for the thin REST layer; heavy work lives in the worker.
 */
export const sql = postgres(env.DATABASE_URL, { max: 10 });

export const db = drizzle(sql, { schema });

export type Db = typeof db;
