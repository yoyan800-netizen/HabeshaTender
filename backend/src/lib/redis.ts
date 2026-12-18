import Redis from "ioredis";

let redis: Redis | null = null;
let useMemory = false;

const memoryStore = new Map<string, string>();
const memoryLists = new Map<string, string[]>();

try {
  if (process.env.REDIS_URL) {
    redis = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });
    redis.on("error", (err) => {
      console.error("[Redis] Error:", err.message);
    });
    redis.connect().catch(() => {
      console.warn("[Redis] Connection failed → using in-memory fallback");
      useMemory = true;
      redis = null;
    });
  } else {
    console.warn("[Redis] No REDIS_URL → using in-memory fallback");
    useMemory = true;
  }
} catch {
  useMemory = true;
}

export async function redisGet(key: string): Promise<string | null> {
  if (useMemory || !redis) return memoryStore.get(key) || null;
  return redis.get(key);
}

export async function redisSet(key: string, value: string, ttlSeconds?: number) {
  if (useMemory || !redis) {
    memoryStore.set(key, value);
    return;
  }
  if (ttlSeconds) {
    await redis.set(key, value, "EX", ttlSeconds);
  } else {
    await redis.set(key, value);
  }
}

export async function redisDel(key: string) {
  if (useMemory || !redis) {
    memoryStore.delete(key);
    memoryLists.delete(key);
    return;
  }
  await redis.del(key);
}

export async function redisLPush(key: string, value: string) {
  if (useMemory || !redis) {
    const list = memoryLists.get(key) || [];
    list.unshift(value);
    memoryLists.set(key, list);
    return;
  }
  await redis.lpush(key, value);
}

export async function redisRPop(key: string): Promise<string | null> {
  if (useMemory || !redis) {
    const list = memoryLists.get(key) || [];
    const val = list.pop() || null;
    memoryLists.set(key, list);
    return val;
  }
  return redis.rpop(key);
}

export async function redisLRange(key: string, start = 0, end = -1): Promise<string[]> {
  if (useMemory || !redis) {
    return memoryLists.get(key) || [];
  }
  return redis.lrange(key, start, end);
}

export async function redisLRem(key: string, count: number, value: string) {
  if (useMemory || !redis) {
    const list = memoryLists.get(key) || [];
    const filtered = list.filter((v) => v !== value);
    memoryLists.set(key, filtered);
    return;
  }
  await redis.lrem(key, count, value);
}

export default redis;
