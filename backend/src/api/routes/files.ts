import { Router } from "express";
import * as jobsRepo from "../../jobs/repository.js";
import { asyncHandler } from "../asyncHandler.js";

export const filesRouter = Router();

filesRouter.get(
  "/files/:id",
  asyncHandler(async (req, res) => {
    const job = await jobsRepo.getJobById(req.params.id);
    if (!job || job.state !== "succeeded" || !job.outputPath) {
      res.status(404).json({ error: "output not available for this job" });
      return;
    }
    res.sendFile(job.outputPath);
  })
);
