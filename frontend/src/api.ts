export type JobState = "queued" | "running" | "succeeded" | "failed";

// Mirrors backend/src/jobs/apiMapper.ts's ApiJob shape. Small enough to
// duplicate for this scope; with more time this would live in a shared
// package so the two can't drift apart silently.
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

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error ?? `Request failed with status ${res.status}`);
  }
  return body as T;
}

export async function fetchJobs(): Promise<ApiJob[]> {
  const res = await fetch("/jobs");
  return parseJsonOrThrow<ApiJob[]>(res);
}

export async function submitJob(file: File): Promise<ApiJob> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch("/jobs", { method: "POST", body: formData });
  return parseJsonOrThrow<ApiJob>(res);
}

export async function retryJob(id: string): Promise<ApiJob> {
  const res = await fetch(`/jobs/${id}/retry`, { method: "POST" });
  return parseJsonOrThrow<ApiJob>(res);
}

// One-way live feed of job state changes (see backend's api/sse/hub.ts).
// Returns an unsubscribe function.
export function subscribeToJobUpdates(onUpdate: (job: ApiJob) => void): () => void {
  const source = new EventSource("/jobs/stream");
  source.addEventListener("job-update", (event) => {
    const job = JSON.parse((event as MessageEvent<string>).data) as ApiJob;
    onUpdate(job);
  });
  return () => source.close();
}
