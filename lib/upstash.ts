// Shared key/value store on Upstash Redis (REST API). Same env vars the car list already uses.

export function hasRemoteStore() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function command(args: Array<string | number>) {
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
  return (await response.json()) as { result?: string | null };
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
