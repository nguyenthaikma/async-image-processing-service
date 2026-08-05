import sharp from "sharp";

export const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

export class UnsupportedFileTypeError extends Error {}

export class UnreadableImageError extends Error {
  constructor(cause: unknown) {
    super("File could not be read as a valid JPEG/PNG image (corrupt or truncated)");
    this.cause = cause;
  }
}

/**
 * Actually decodes the image header via sharp rather than trusting the
 * client-supplied MIME type/extension, so a renamed .txt or a truncated
 * upload is caught here instead of surfacing mid-processing in the worker.
 */
export async function assertImageIsReadable(filePath: string): Promise<void> {
  try {
    await sharp(filePath).metadata();
  } catch (err) {
    throw new UnreadableImageError(err);
  }
}
