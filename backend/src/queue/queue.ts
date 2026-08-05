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
      // Retry policy is owned by our own Postgres attempt_count + the
      // user-facing "Retry" action, not BullMQ's internal retry — a single
      // attempt here avoids the two mechanisms fighting each other.
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: true,
    }
  );
}
