// Shared key/value store on Upstash Redis (REST API). Same env vars the car list already uses.

export function hasRemoteStore() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

type CommandResult = { result?: string | number | null };

async function command(args: Array<string | number>): Promise<CommandResult | null> {
  const base = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!base || !token) return null;
  const response = await fetch(base, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!response.ok) return null;
  return (await response.json()) as CommandResult;
}

export async function readRemoteValue<T>(key: string): Promise<T | null> {
  if (!hasRemoteStore()) return null;
  try {
    const data = await command(["GET", key]);
    if (!data?.result || typeof data.result !== "string") return null;
    return JSON.parse(data.result) as T;
  } catch {
    return null;
  }
}

export async function writeRemoteValue(key: string, value: unknown): Promise<boolean> {
  if (!hasRemoteStore()) return false;
  try {
    const data = await command(["SET", key, JSON.stringify(value)]);
    return data != null;
  } catch {
    return false;
  }
}

/** Short Redis lock so concurrent booking writes cannot overwrite each other. */
export async function withRemoteLock<T>(lockKey: string, fn: () => Promise<T>, tries = 10): Promise<T> {
  if (!hasRemoteStore()) return fn();

  for (let attempt = 0; attempt < tries; attempt += 1) {
    const locked = await command(["SET", lockKey, String(Date.now()), "NX", "EX", 6]);
    if (locked?.result === "OK") {
      try {
        return await fn();
      } finally {
        await command(["DEL", lockKey]).catch(() => null);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 70 + attempt * 50));
  }
  throw new Error("LOCK_TIMEOUT");
}
