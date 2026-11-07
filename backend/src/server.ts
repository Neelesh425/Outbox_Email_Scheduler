import { env } from './config/env';
import { createApp } from './app';
import { bootstrap } from './bootstrap';
import { startWorker } from './queue/worker';
import { reconcileOnBoot } from './services/emailService';
import { emailQueue } from './queue/emailQueue';
import { pool } from './db/pool';

async function main() {
  await bootstrap();
  const healed = await reconcileOnBoot();
  console.log(`[boot] reconciled ${healed} unsent emails with the queue (existing jobs untouched)`);

  const worker = env.runWorker ? startWorker() : null;
  const server = createApp().listen(env.port, () => {
    console.log(`API on ${env.backendUrl}  |  Bull Board: ${env.backendUrl}/admin/queues`);
  });

  const shutdown = async () => {
    console.log('Shutting down...');
    server.close();
    await worker?.close(); // waits for in-flight jobs; unfinished ones are retried safely
    await emailQueue.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
