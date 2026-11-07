import { redis } from '../config/redis';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Atomic "increment only if under the limit". Runs inside Redis so it is safe
 * across any number of workers / instances. A denied attempt does not consume budget.
 */
const CONSUME_LUA = `
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2])) end
if c > tonumber(ARGV[1]) then
  redis.call('DECR', KEYS[1])
  return 0
end
return 1
`;

export interface RateLimitResult {
  allowed: boolean;
  windowStart: number;
  /** Epoch ms when the next hour window begins. */
  resetAt: number;
}

export async function consumeHourlySlot(senderId: number, limit: number): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart = Math.floor(now / HOUR_MS) * HOUR_MS;
  const key = `rl:sender:${senderId}:${windowStart}`;
  const ok = (await redis.eval(CONSUME_LUA, 1, key, limit, 2 * 3600)) as number;
  return { allowed: ok === 1, windowStart, resetAt: windowStart + HOUR_MS };
}

export async function releaseHourlySlot(senderId: number, windowStart: number): Promise<void> {
  await redis.decr(`rl:sender:${senderId}:${windowStart}`);
}
