import { createApp } from "./api/app.js";
import { startQueueEventListener } from "./api/events/queueEvents.js";
import { config } from "./config.js";
import { runMigrations } from "./db/index.js";

async function main() {
  await runMigrations();
  startQueueEventListener();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`API listening on port ${config.port}`);
  });
}

main().catch((err) => {
  console.error("API failed to start:", err);
  process.exit(1);
});
