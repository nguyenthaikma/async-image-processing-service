import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiJob, JobState } from "./api.js";
import { fetchJobs, retryJob, subscribeToJobUpdates, submitJob } from "./api.js";
import { JobList } from "./components/JobList.js";
import { UploadForm } from "./components/UploadForm.js";

type FilterValue = JobState | "all";
const FILTERS: FilterValue[] = ["all", "queued", "running", "succeeded", "failed"];

export default function App() {
  const [jobs, setJobs] = useState<Record<string, ApiJob>>({});
  const [filter, setFilter] = useState<FilterValue>("all");
  const [loadError, setLoadError] = useState<string | null>(null);

  const upsertJob = useCallback((job: ApiJob) => {
    setJobs((prev) => ({ ...prev, [job.id]: job }));
  }, []);

  // Load the full job set once; SSE keeps it fresh from then on. State
  // filtering is applied client-side against this in-memory set rather than
  // re-querying GET /jobs?state=... per click — simpler and always in sync
  // with the live feed. With a job list too large to hold client-side, this
  // would instead re-fetch per filter change using the API's ?state= param.
  useEffect(() => {
    fetchJobs()
      .then((list) => setJobs(Object.fromEntries(list.map((job) => [job.id, job]))))
      .catch((err) => setLoadError((err as Error).message));
  }, []);

  useEffect(() => subscribeToJobUpdates(upsertJob), [upsertJob]);

  const handleUpload = async (file: File) => {
    const job = await submitJob(file);
    upsertJob(job);
  };

  const handleRetry = async (id: string) => {
    try {
      const job = await retryJob(id);
      upsertJob(job);
    } catch (err) {
      setLoadError((err as Error).message);
    }
  };

  const visibleJobs = useMemo(() => {
    const list = Object.values(jobs).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return filter === "all" ? list : list.filter((job) => job.state === filter);
  }, [jobs, filter]);

  const counts = useMemo(() => {
    const list = Object.values(jobs);
    return {
      all: list.length,
      queued: list.filter((j) => j.state === "queued").length,
      running: list.filter((j) => j.state === "running").length,
      succeeded: list.filter((j) => j.state === "succeeded").length,
      failed: list.filter((j) => j.state === "failed").length,
    };
  }, [jobs]);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <main className="mx-auto max-w-3xl px-6 py-10">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Async Image Processing</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Upload a JPEG/PNG (max 20MB) to generate a 512px thumbnail. Jobs update live below.
          </p>
        </header>

        <UploadForm onUpload={handleUpload} />

        {loadError && (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">
            {loadError}
          </p>
        )}

        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter jobs by state">
          {FILTERS.map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={`rounded-full border px-3 py-1 text-sm capitalize transition-colors ${
                filter === value
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              {value}
              <span className="ml-1.5 opacity-60">{counts[value]}</span>
            </button>
          ))}
        </div>

        <JobList jobs={visibleJobs} onRetry={handleRetry} />
      </main>
    </div>
  );
}
