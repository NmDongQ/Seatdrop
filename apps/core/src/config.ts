export interface AppConfig {
  port: number;
  host: string;
  databaseUrl: string;
  allowSeed: boolean;
  corsOrigins: string[] | true;
  sseKeepAliveMs: number;
  sseHistorySize: number;
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseCorsOrigins(value: string | undefined): string[] | true {
  if (!value || value.trim() === "*") return true;
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const production = env.NODE_ENV === "production";
  return {
    port: parsePositiveInt(env.PORT, 4000),
    host: env.HOST?.trim() || "0.0.0.0",
    databaseUrl: env.DATABASE_URL?.trim() || "sqlite:./data/seatdrop.sqlite",
    allowSeed: parseBoolean(env.ALLOW_SEED, !production),
    corsOrigins: parseCorsOrigins(env.CORS_ORIGINS),
    sseKeepAliveMs: parsePositiveInt(env.SSE_KEEP_ALIVE_MS, 15_000),
    sseHistorySize: parsePositiveInt(env.SSE_HISTORY_SIZE, 100),
  };
}
