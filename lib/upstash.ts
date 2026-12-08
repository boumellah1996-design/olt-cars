// Shared key/value store on Upstash Redis (REST API). Same env vars the car list already uses.

function env(name: string) {
  const raw = process.env[name]?.trim() || "";
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1);
  }
  return raw;
}

export function hasRemoteStore() {
  return Boolean(env("UPSTASH_REDIS_REST_URL") && env("UPSTASH_REDIS_REST_TOKEN"));
}

type CommandResult = { result?: string | number | null; error?: string };

async function command(args: Array<string | number>): Promise<CommandResult | null> {
  const base = env("UPSTASH_REDIS_REST_URL");
  const token = env("UPSTASH_REDIS_REST_TOKEN");
  if (!base || !token) return null;
  try {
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
  } catch {
    return null;
  }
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
  const payload = JSON.stringify(value);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const data = await command(["SET", key, payload]);
    // Successful Redis SET replies with "OK".
    if (data && !data.error && data.result === "OK") return true;
    await new Promise((resolve) => setTimeout(resolve, 120 * (attempt + 1)));
  }
  return false;
}
