import type { NextFunction, Request, Response } from "express";
import express from "express";
import cors from "cors";
import multer from "multer";
import { UnsupportedFileTypeError } from "../jobs/validation.js";
import { filesRouter } from "./routes/files.js";
import { jobsRouter } from "./routes/jobs.js";
import { streamRouter } from "./routes/stream.js";

export function createApp() {
  const app = express();
  app.use(cors());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // streamRouter must be mounted before jobsRouter: GET /jobs/:id would
  // otherwise swallow GET /jobs/stream (matching "stream" as an :id) since
  // Express matches routes across routers in mount order.
  app.use(streamRouter);
  app.use(jobsRouter);
  app.use(filesRouter);

  // Catches multer errors (oversized/wrong-type upload) and anything
  // forwarded via asyncHandler's `.catch(next)`.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError || err instanceof UnsupportedFileTypeError) {
      res.status(400).json({ error: err.message });
      return;
    }
    console.error("Unhandled API error:", err);
    res.status(500).json({ error: "internal server error" });
  });

  return app;
}
