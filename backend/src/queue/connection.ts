import { Redis } from "ioredis";
import { config } from "../config.js";

// BullMQ requires this option on connections it manages itself.
export function createRedisConnection(): Redis {
  return new Redis(config.redisUrl, { maxRetriesPerRequest: null });
}

export const QUEUE_NAME = "image-processing";
