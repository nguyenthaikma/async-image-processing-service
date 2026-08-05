import { QueueEvents } from "bullmq";
import { toApiJob } from "../../jobs/apiMapper.js";
import * as jobsRepo from "../../jobs/repository.js";
import { createRedisConnection, QUEUE_NAME } from "../../queue/connection.js";
import { broadcastJobUpdate } from "../sse/hub.js";

/**
 * Bridges BullMQ's own lifecycle events to our SSE clients. Since
 * enqueueResizeJob() uses our Postgres job id as BullMQ's jobId too, the
 * event payload's jobId *is* our job id — no need to look up the (possibly
 * already-removed, since removeOnComplete/removeOnFail are set) BullMQ job
 * to find it.
 */
export function startQueueEventListener(): QueueEvents {
  const queueEvents = new QueueEvents(QUEUE_NAME, { connection: createRedisConnection() });

  const forwardUpdate = async (jobId: string) => {
    const job = await jobsRepo.getJobById(jobId);
    if (job) broadcastJobUpdate(toApiJob(job));
  };

  queueEvents.on("active", ({ jobId }) => void forwardUpdate(jobId));
  queueEvents.on("completed", ({ jobId }) => void forwardUpdate(jobId));
  queueEvents.on("failed", ({ jobId }) => void forwardUpdate(jobId));

  return queueEvents;
}
