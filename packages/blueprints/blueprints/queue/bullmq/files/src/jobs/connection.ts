import { env } from '../config/env.js';

export const connection = { url: env.REDIS_URL };
