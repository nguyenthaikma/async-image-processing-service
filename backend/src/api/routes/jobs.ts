import { promises as fs } from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import { config } from "../../config.js";
import { toApiJob } from "../../jobs/apiMapper.js";
import * as jobsRepo from "../../jobs/repository.js";
import type { JobState } from "../../jobs/types.js";
import {
  ALLOWED_MIME_TYPES,
  assertImageIsReadable,
  UnsupportedFileTypeError,
} from "../../jobs/validation.js";
import { enqueueResizeJob } from "../../queue/queue.js";
import { asyncHandler } from "../asyncHandler.js";
import { broadcastJobUpdate } from "../sse/hub.js";

export const jobsRouter = Router();

const VALID_STATES: JobState[] = ["queued", "running", "succeeded", "failed"];

const storage = multer.diskStorage({
  destination: config.uploadDir,
  filename: (_req, file, cb) => {
    cb(null, `${uuidv4()}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxFileSizeBytes },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new UnsupportedFileTypeError(`Unsupported file type: ${file.mimetype}. Only JPEG/PNG are accepted.`));
      return;
    }
    cb(null, true);
  },
});

jobsRouter.post(
  "/jobs",
  upload.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: "Missing file (multipart field name: 'file')" });
      return;
    }

    try {
      await assertImageIsReadable(req.file.path);
    } catch (err) {
      await fs.unlink(req.file.path).catch(() => {});
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    const job = await jobsRepo.createJob({
      originalFilename: req.file.originalname,
      inputPath: req.file.path,
      maxAttempts: config.maxAttempts,
    });

    await enqueueResizeJob(job.id);

    res.status(202).json(toApiJob(job));
  })
);

jobsRouter.get(
  "/jobs",
  asyncHandler(async (req, res) => {
    const stateParam = req.query.state;
    if (stateParam !== undefined) {
      if (typeof stateParam !== "string" || !VALID_STATES.includes(stateParam as JobState)) {
        res.status(400).json({ error: `state must be one of: ${VALID_STATES.join(", ")}` });
        return;
      }
    }

    const jobs = await jobsRepo.listJobs(stateParam as JobState | undefined);
    res.json(jobs.map(toApiJob));
  })
);

jobsRouter.get(
  "/jobs/:id",
  asyncHandler(async (req, res) => {
    const job = await jobsRepo.getJobById(req.params.id);
    if (!job) {
      res.status(404).json({ error: "job not found" });
      return;
    }
    res.json(toApiJob(job));
  })
);

jobsRouter.post(
  "/jobs/:id/retry",
  asyncHandler(async (req, res) => {
    const existing = await jobsRepo.getJobById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: "job not found" });
      return;
    }
    if (existing.state !== "failed") {
      res.status(409).json({ error: `job is '${existing.state}'; only 'failed' jobs can be retried` });
      return;
    }
    if (existing.attemptCount >= existing.maxAttempts) {
      res.status(409).json({ error: "max retry attempts exhausted" });
      return;
    }

    const retried = await jobsRepo.retryJob(req.params.id);
    if (!retried) {
      res.status(409).json({ error: "job could not be retried (state changed concurrently)" });
      return;
    }

    await enqueueResizeJob(retried.id);
    broadcastJobUpdate(toApiJob(retried));
    res.json(toApiJob(retried));
  })
);
