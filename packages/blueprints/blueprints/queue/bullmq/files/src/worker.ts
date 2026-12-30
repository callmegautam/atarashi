import { Worker } from 'bullmq';

import { connection } from './jobs/connection.js';
import { EMAIL_QUEUE, type EmailJob } from './jobs/email.queue.js';

const worker = new Worker<EmailJob>(
  EMAIL_QUEUE,
  async (job) => {
    // Replace with your mail provider. The address stays out of the logs.
    console.log(`sending "${job.data.subject}" (job ${job.id})`);
  },
  { connection },
);

worker.on('failed', (job, error) => {
  console.error(`job ${job?.id} failed: ${error.message}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void worker.close().then(() => process.exit(0));
  });
}
