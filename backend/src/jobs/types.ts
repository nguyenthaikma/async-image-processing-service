export type JobState = "queued" | "running" | "succeeded" | "failed";

export interface Job {
  id: string;
  state: JobState;
  originalFilename: string;
  inputPath: string;
  outputPath: string | null;
  errorReason: string | null;
  attemptCount: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
}
