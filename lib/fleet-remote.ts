import type { FleetFile } from "./fleet-server";

const REDIS_KEY = "olt:fleet:v1";

function upstashConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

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

async function upstashCommand(command: Array<string | number>) {
  const base = cleanEnv(process.env.UPSTASH_REDIS_REST_URL).replace(/\/$/, "");
  let token = cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN);
  if (/^bearer\s+/i.test(token)) token = token.replace(/^bearer\s+/i, "").trim();
  if (!base || !token) return null;
  const response = await fetch(base, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!response.ok) return null;
  return (await response.json()) as { result?: string | null };
}

export async function readRemoteFleet(): Promise<FleetFile | null> {
  if (!upstashConfigured()) return null;
  try {
    const data = await upstashCommand(["GET", REDIS_KEY]);
    if (!data?.result || typeof data.result !== "string") return null;
    return JSON.parse(data.result) as FleetFile;
  } catch {
    return null;
  }
}

export async function writeRemoteFleet(fleet: FleetFile): Promise<boolean> {
  if (!upstashConfigured()) return false;
  try {
    const data = await upstashCommand(["SET", REDIS_KEY, JSON.stringify(fleet)]);
    return data != null;
  } catch {
    return false;
  }
}

export function hasRemoteFleetStore() {
  return upstashConfigured();
}
