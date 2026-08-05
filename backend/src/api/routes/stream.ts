import { Router } from "express";
import { addClient, removeClient } from "../sse/hub.js";

export const streamRouter = Router();

// One-way server -> client feed of job state changes, so the FE job list
// updates live without polling. Clients only ever read from this; nothing
// flows the other way, which is why SSE was chosen over a WebSocket.
streamRouter.get("/jobs/stream", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write("retry: 2000\n\n");

  addClient(res);

  const heartbeat = setInterval(() => {
    res.write(": heartbeat\n\n");
  }, 15000);

  req.on("close", () => {
    clearInterval(heartbeat);
    removeClient(res);
  });
});
