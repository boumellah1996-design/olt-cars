// Shared key/value store on Upstash Redis (REST API). Same pattern as lib/fleet-remote.ts.

function upstashConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export function hasRemoteStore() {
  return upstashConfigured();
}

type CommandResult = { result?: string | number | null; error?: string };

function cleanEnv(value: string | undefined) {
  const raw = (value || "").trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

async function upstashCommand(command: Array<string | number>): Promise<CommandResult | null> {
  const base = cleanEnv(process.env.UPSTASH_REDIS_REST_URL).replace(/\/$/, "");
  let token = cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN);
  // Avoid "Bearer Bearer …" when the Vercel env value already includes the prefix.
  if (/^bearer\s+/i.test(token)) token = token.replace(/^bearer\s+/i, "").trim();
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
    });
    if (!response.ok) {
      return { result: null, error: `http_${response.status}` };
    }
    return (await response.json()) as CommandResult;
  } catch (error) {
    return { result: null, error: error instanceof Error ? error.message : "fetch_failed" };
  }
}

export type RemoteRead<T> =
  | { status: "ok"; value: T }
  | { status: "missing" }
  | { status: "error"; detail?: string };

/** Distinguishes a missing Redis key from a failed Upstash request. */
export async function readRemoteEntry<T>(key: string): Promise<RemoteRead<T>> {
  if (!upstashConfigured()) return { status: "missing" };
  try {
    const data = await upstashCommand(["GET", key]);
    if (!data) return { status: "error", detail: "no_response" };
    if (data.error) return { status: "error", detail: data.error };
    if (data.result == null) return { status: "missing" };
    if (typeof data.result !== "string") return { status: "error", detail: "bad_result" };
    return { status: "ok", value: JSON.parse(data.result) as T };
  } catch (error) {
    return { status: "error", detail: error instanceof Error ? error.message : "parse_failed" };
  }
}

export async function readRemoteValue<T>(key: string): Promise<T | null> {
  const entry = await readRemoteEntry<T>(key);
  return entry.status === "ok" ? entry.value : null;
}

export async function writeRemoteValue(key: string, value: unknown): Promise<boolean> {
  const result = await writeRemoteValueDetailed(key, value);
  return result.ok;
}

export async function writeRemoteValueDetailed(
  key: string,
  value: unknown,
): Promise<{ ok: boolean; detail?: string }> {
  if (!upstashConfigured()) return { ok: false, detail: "not_configured" };
  const payload = JSON.stringify(value);
  let lastDetail = "unknown";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const data = await upstashCommand(["SET", key, payload]);
    // Same success rule as fleet-remote: a JSON body without transport failure.
    if (data && !data.error) return { ok: true };
    lastDetail = data?.error || "no_response";
    await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
  }
  return { ok: false, detail: lastDetail };
}
