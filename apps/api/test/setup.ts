// Provide a valid environment so `env.ts` parses during tests without live services.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL ??= "postgres://adc:adc@localhost:5432/adc";
process.env.REDIS_HOST ??= "localhost";
process.env.LOG_LEVEL ??= "error";
process.env.MINIO_ROOT_USER ??= "adc";
process.env.MINIO_ROOT_PASSWORD ??= "adc";
process.env.MINIO_BUCKET ??= "adc-files";
