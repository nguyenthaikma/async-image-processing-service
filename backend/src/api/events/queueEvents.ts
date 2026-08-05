import { QueueEvents } from "bullmq";
import { toApiJob } from "../../jobs/apiMapper.js";
import * as jobsRepo from "../../jobs/repository.js";
import { createRedisConnection, QUEUE_NAME } from "../../queue/connection.js";
import { resizeQueue } from "../../queue/queue.js";
import { broadcastJobUpdate } from "../sse/hub.js";

/**
 * Bridges BullMQ's own lifecycle events (which only carry BullMQ's internal
 * job id) to our SSE clients: look up our Postgres job id from the BullMQ
 * job's data, re-read the row (the worker already updated it), and push it.
 */
export function startQueueEventListener(): QueueEvents {
  const queueEvents = new QueueEvents(QUEUE_NAME, { connection: createRedisConnection() });

  const forwardUpdate = async (bullJobId: string) => {
    const bullJob = await resizeQueue.getJob(bullJobId);
    if (!bullJob) return;

    const job = await jobsRepo.getJobById(bullJob.data.jobId);
    if (job) broadcastJobUpdate(toApiJob(job));
  };

  queueEvents.on("active", ({ jobId }) => void forwardUpdate(jobId));
  queueEvents.on("completed", ({ jobId }) => void forwardUpdate(jobId));
  queueEvents.on("failed", ({ jobId }) => void forwardUpdate(jobId));

  return queueEvents;
}
