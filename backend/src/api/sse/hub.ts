import type { Response } from "express";
import type { ApiJob } from "../../jobs/apiMapper.js";

const clients = new Set<Response>();

export function addClient(res: Response): void {
  clients.add(res);
}

export function removeClient(res: Response): void {
  clients.delete(res);
}

export function broadcastJobUpdate(job: ApiJob): void {
  const payload = `event: job-update\ndata: ${JSON.stringify(job)}\n\n`;
  for (const res of clients) {
    res.write(payload);
  }
}
