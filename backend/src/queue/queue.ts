import { Queue } from "bullmq";
import { createRedisConnection, QUEUE_NAME } from "./connection.js";

export interface ResizeJobData {
  jobId: string;
}

export const resizeQueue = new Queue<ResizeJobData>(QUEUE_NAME, {
  connection: createRedisConnection(),
});

export async function enqueueResizeJob(jobId: string): Promise<void> {
  await resizeQueue.add(
    "resize",
    { jobId },
    {
      // Use our own Postgres UUID as BullMQ's job id too, so QueueEvents
      // payloads (which only carry BullMQ's id) can be mapped straight back
      // to our job without an extra lookup.
      jobId,
      // Retry policy is owned by our own Postgres attempt_count + the
      // user-facing "Retry" action, not BullMQ's internal retry — a single
      // attempt here avoids the two mechanisms fighting each other.
      attempts: 1,
      // Also required so a later Retry can re-add a job under the same id
      // (BullMQ rejects adding a job whose id still exists in a terminal state).
      removeOnComplete: true,
      removeOnFail: true,
    }
  );
}
