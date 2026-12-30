import { Queue } from 'bullmq';

import { connection } from './connection.js';

export const EMAIL_QUEUE = 'email';

export interface EmailJob {
  to: string;
  subject: string;
}

export const emailQueue = new Queue<EmailJob>(EMAIL_QUEUE, {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: 100,
    removeOnFail: 500,
  },
});
