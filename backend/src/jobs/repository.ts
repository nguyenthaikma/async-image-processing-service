import { pool } from "../db/index.js";
import type { Job, JobState } from "./types.js";

interface JobRow {
  id: string;
  state: JobState;
  original_filename: string;
  input_path: string;
  output_path: string | null;
  error_reason: string | null;
  attempt_count: number;
  max_attempts: number;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: JobRow): Job {
  return {
    id: row.id,
    state: row.state,
    originalFilename: row.original_filename,
    inputPath: row.input_path,
    outputPath: row.output_path,
    errorReason: row.error_reason,
    attemptCount: row.attempt_count,
    maxAttempts: row.max_attempts,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function createJob(params: {
  originalFilename: string;
  inputPath: string;
  maxAttempts: number;
}): Promise<Job> {
  const result = await pool.query<JobRow>(
    `INSERT INTO jobs (original_filename, input_path, max_attempts)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [params.originalFilename, params.inputPath, params.maxAttempts]
  );
  return mapRow(result.rows[0]);
}

export async function getJobById(id: string): Promise<Job | null> {
  const result = await pool.query<JobRow>(`SELECT * FROM jobs WHERE id = $1`, [id]);
  return result.rows[0] ? mapRow(result.rows[0]) : null;
}

export async function listJobs(state?: JobState): Promise<Job[]> {
  const result = state
    ? await pool.query<JobRow>(
        `SELECT * FROM jobs WHERE state = $1 ORDER BY created_at DESC`,
        [state]
      )
    : await pool.query<JobRow>(`SELECT * FROM jobs ORDER BY created_at DESC`);
  return result.rows.map(mapRow);
}

export async function markRunning(id: string): Promise<Job> {
  const result = await pool.query<JobRow>(
    `UPDATE jobs
     SET state = 'running', attempt_count = attempt_count + 1, updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [id]
  );
  return mapRow(result.rows[0]);
}

export async function markSucceeded(id: string, outputPath: string): Promise<Job> {
  const result = await pool.query<JobRow>(
    `UPDATE jobs
     SET state = 'succeeded', output_path = $2, error_reason = NULL, updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [id, outputPath]
  );
  return mapRow(result.rows[0]);
}

export async function markFailed(id: string, errorReason: string): Promise<Job> {
  const result = await pool.query<JobRow>(
    `UPDATE jobs
     SET state = 'failed', error_reason = $2, updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [id, errorReason]
  );
  return mapRow(result.rows[0]);
}

/**
 * Returns null when the job isn't retryable (not failed, or attempts exhausted)
 * so the route can respond with 409 instead of a false "success".
 */
export async function retryJob(id: string): Promise<Job | null> {
  const result = await pool.query<JobRow>(
    `UPDATE jobs
     SET state = 'queued', error_reason = NULL, updated_at = now()
     WHERE id = $1 AND state = 'failed' AND attempt_count < max_attempts
     RETURNING *`,
    [id]
  );
  return result.rows[0] ? mapRow(result.rows[0]) : null;
}
