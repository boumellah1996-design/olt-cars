// Shared key/value store on Upstash Redis (REST API). Same env vars the car list already uses.

function upstashConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export function hasRemoteStore() {
  return upstashConfigured();
}

type CommandResult = { result?: string | number | null; error?: string };

async function upstashCommand(command: Array<string | number>): Promise<CommandResult | null> {
  const base = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!base || !token) return null;
  try {
    const response = await fetch(base, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return (await response.json()) as CommandResult;
  } catch {
    return null;
  }
}

export type RemoteRead<T> =
  | { status: "ok"; value: T }
  | { status: "missing" }
  | { status: "error" };

/** Distinguishes a missing Redis key from a failed Upstash request. */
export async function readRemoteEntry<T>(key: string): Promise<RemoteRead<T>> {
  if (!upstashConfigured()) return { status: "missing" };
  try {
    const data = await upstashCommand(["GET", key]);
    if (!data) return { status: "error" };
    if (data.error) return { status: "error" };
    if (data.result == null) return { status: "missing" };
    if (typeof data.result !== "string") return { status: "error" };
    return { status: "ok", value: JSON.parse(data.result) as T };
  } catch {
    return { status: "error" };
  }
}

export async function readRemoteValue<T>(key: string): Promise<T | null> {
  const entry = await readRemoteEntry<T>(key);
  return entry.status === "ok" ? entry.value : null;
}

export async function writeRemoteValue(key: string, value: unknown): Promise<boolean> {
  if (!upstashConfigured()) return false;
  try {
    // Same success check the working fleet sync uses.
    const data = await upstashCommand(["SET", key, JSON.stringify(value)]);
    return data != null;
  } catch {
    return false;
  }
}
