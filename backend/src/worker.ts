/** Stand-alone worker process: `npm run worker` (scale horizontally by running more of these). */
import { bootstrap } from './bootstrap';
import { startWorker } from './queue/worker';

bootstrap()
  .then(() => {
    const worker = startWorker();
    const stop = async () => {
      await worker.close();
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
