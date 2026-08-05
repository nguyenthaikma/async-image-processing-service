const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = {
  port: num(process.env.PORT, 3000),
  databaseUrl: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/imageproc",
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",

  uploadDir: process.env.UPLOAD_DIR ?? "/data/uploads",
  outputDir: process.env.OUTPUT_DIR ?? "/data/outputs",

  maxFileSizeBytes: num(process.env.MAX_FILE_SIZE_BYTES, 20 * 1024 * 1024),
  thumbnailMaxDimension: num(process.env.THUMBNAIL_MAX_DIMENSION, 512),

  // artificial delay to make async processing observable (see brief's "Note")
  processingDelayMs: num(process.env.PROCESSING_DELAY_MS, 5000),

  maxAttempts: num(process.env.MAX_ATTEMPTS, 3),
  workerConcurrency: num(process.env.WORKER_CONCURRENCY, 2),

  // filenames containing this substring deliberately fail during processing,
  // so failure + retry can be demoed on demand (see README)
  failTriggerKeyword: process.env.FAIL_TRIGGER_KEYWORD ?? "fail",
};
