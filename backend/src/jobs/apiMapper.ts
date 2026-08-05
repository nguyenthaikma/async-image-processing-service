import type { Job, JobState } from "./types.js";

export interface ApiJob {
  id: string;
  state: JobState;
  originalFilename: string;
  outputUrl: string | null;
  errorReason: string | null;
  attemptCount: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
}

// Shared shape for both the REST responses and the SSE push payloads, so the
// FE consumes one job representation regardless of transport. Deliberately
// omits inputPath/outputPath (server-local filesystem details).
export function toApiJob(job: Job): ApiJob {
  return {
    id: job.id,
    state: job.state,
    originalFilename: job.originalFilename,
    outputUrl: job.state === "succeeded" ? `/files/${job.id}` : null,
    errorReason: job.errorReason,
    attemptCount: job.attemptCount,
    maxAttempts: job.maxAttempts,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}
