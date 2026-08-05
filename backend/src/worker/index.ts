import { Worker } from "bullmq";
import { config } from "../config.js";
import { runMigrations } from "../db/index.js";
import * as jobsRepo from "../jobs/repository.js";
import { createRedisConnection, QUEUE_NAME } from "../queue/connection.js";
import type { ResizeJobData } from "../queue/queue.js";
import { processResizeJob } from "./processor.js";

async function main() {
  await runMigrations();

  const worker = new Worker<ResizeJobData>(
    QUEUE_NAME,
    async (bullJob) => {
      const { jobId } = bullJob.data;
      const job = await jobsRepo.getJobById(jobId);
      if (!job) {
        // Job record vanished (shouldn't happen outside manual DB edits) —
        // nothing sensible to update, so just drop it.
        console.error(`No job record found for id=${jobId}, skipping`);
        return;
      }

      await jobsRepo.markRunning(jobId);

      try {
        const { outputPath } = await processResizeJob(job);
        await jobsRepo.markSucceeded(jobId, outputPath);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await jobsRepo.markFailed(jobId, message);
      }
    },
    {
      connection: createRedisConnection(),
      concurrency: config.workerConcurrency,
    }
  );

  worker.on("error", (err) => {
    console.error("Worker error:", err);
  });

  console.log(
    `Worker started (concurrency=${config.workerConcurrency}, delay=${config.processingDelayMs}ms)`
  );
}

main().catch((err) => {
  console.error("Worker failed to start:", err);
  process.exit(1);
});
