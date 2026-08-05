import path from "node:path";
import sharp from "sharp";
import { config } from "../config.js";
import type { Job } from "../jobs/types.js";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class DeliberateFailureError extends Error {}

export async function processResizeJob(job: Job): Promise<{ outputPath: string }> {
  // Artificial delay so queueing/state-transition/live-update behaviour is
  // actually observable, per the brief's note (real thumbnailing is fast).
  await sleep(config.processingDelayMs);

  if (job.originalFilename.toLowerCase().includes(config.failTriggerKeyword)) {
    throw new DeliberateFailureError(
      `Deliberate failure: filename contains "${config.failTriggerKeyword}"`
    );
  }

  const ext = path.extname(job.originalFilename) || ".jpg";
  const outputPath = path.join(config.outputDir, `${job.id}${ext}`);

  await sharp(job.inputPath)
    .resize({
      width: config.thumbnailMaxDimension,
      height: config.thumbnailMaxDimension,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toFile(outputPath);

  return { outputPath };
}
