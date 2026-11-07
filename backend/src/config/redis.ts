import IORedis from 'ioredis';
import { env } from './env';

/** BullMQ requires maxRetriesPerRequest = null for blocking connections. */
export const createRedis = () => new IORedis(env.redisUrl, { maxRetriesPerRequest: null });

/** Shared connection for counters / locks / dedupe keys. */
export const redis = createRedis();
