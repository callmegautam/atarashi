import { Redis } from 'ioredis';

import { env } from '../config/env.js';

export const redis = new Redis(env.REDIS_URL, { lazyConnect: true });

/** Fails fast at boot rather than on the first command. */
export async function connectRedis() {
  await redis.ping();
}

/** Returns the cached value, or loads it and keeps it for `ttlSeconds`. */
export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = await redis.get(key);
  if (hit !== null) return JSON.parse(hit) as T;

  const value = await load();
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  return value;
}
