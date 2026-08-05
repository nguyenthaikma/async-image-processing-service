import type { ApiJob } from "../api.js";

interface Props {
  jobs: ApiJob[];
  onRetry: (id: string) => void;
}

const STATE_LABELS: Record<ApiJob["state"], string> = {
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
};

const BADGE_CLASSES: Record<ApiJob["state"], string> = {
  queued: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
  running: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  succeeded: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  failed: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
};

const DOT_CLASSES: Record<ApiJob["state"], string> = {
  queued: "bg-indigo-500",
  running: "bg-amber-500 animate-pulse",
  succeeded: "bg-green-500",
  failed: "bg-red-500",
};

function StateBadge({ state }: { state: ApiJob["state"] }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE_CLASSES[state]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[state]}`} />
      {STATE_LABELS[state]}
    </span>
  );
}

export function JobList({ jobs, onRetry }: Props) {
  if (jobs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 py-14 text-center dark:border-zinc-700">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No jobs yet — submit an image above.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400">
            <th className="px-5 py-3 font-medium">File</th>
            <th className="px-5 py-3 font-medium">State</th>
            <th className="px-5 py-3 font-medium">Attempts</th>
            <th className="px-5 py-3 font-medium">Result</th>
            <th className="px-5 py-3 font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr
              key={job.id}
              className="border-b border-zinc-100 transition-colors last:border-0 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/40"
            >
              <td className="max-w-[180px] truncate px-5 py-3 font-medium text-zinc-800 dark:text-zinc-200">
                {job.originalFilename}
              </td>
              <td className="px-5 py-3">
                <StateBadge state={job.state} />
              </td>
              <td className="px-5 py-3 text-zinc-500 dark:text-zinc-400">
                {job.attemptCount}/{job.maxAttempts}
              </td>
              <td className="px-5 py-3">
                {job.state === "succeeded" && job.outputUrl && (
                  <a
                    href={job.outputUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block overflow-hidden rounded-md ring-1 ring-zinc-200 transition-transform hover:scale-105 dark:ring-zinc-700"
                  >
                    <img src={job.outputUrl} alt={job.originalFilename} className="block h-12 w-12 object-cover" />
                  </a>
                )}
                {job.state === "failed" && (
                  <div className="flex flex-col items-start gap-1.5">
                    <span className="text-xs text-red-600 dark:text-red-400">{job.errorReason}</span>
                    {job.attemptCount < job.maxAttempts ? (
                      <button
                        onClick={() => onRetry(job.id)}
                        className="rounded-md border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/50"
                      >
                        Retry
                      </button>
                    ) : (
                      <span className="text-xs italic text-zinc-400">Retries exhausted</span>
                    )}
                  </div>
                )}
                {(job.state === "queued" || job.state === "running") && (
                  <span className="text-xs text-zinc-400">—</span>
                )}
              </td>
              <td className="whitespace-nowrap px-5 py-3 text-xs text-zinc-400">
                {new Date(job.updatedAt).toLocaleTimeString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
