import { performance } from "node:perf_hooks";

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function percentile(values: number[], ratio: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))]!;
}

const coreUrl = (process.env.CORE_URL ?? "http://localhost:4000").replace(/\/+$/, "");
const orderCount = positiveInt(process.env.LOAD_ORDERS, 500);
const concurrency = Math.min(orderCount, positiveInt(process.env.LOAD_CONCURRENCY, 40));
const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
const latencies: number[] = [];
const errors: string[] = [];
let cursor = 0;

async function createOrder(index: number): Promise<void> {
  const started = performance.now();
  const section = String.fromCharCode(65 + (index % 8));
  const row = String(1 + (index % 20));
  const seat = String(1 + (index % 50));
  const itemId = index % 2 === 0 ? "coke_350" : "water";
  const response = await fetch(`${coreUrl}/api/orders`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `load-${runId}-${index}`,
    },
    body: JSON.stringify({
      customer_phone: `+91${9000000000 + (index % 100000000)}`,
      seat: { raw: `${section}-${row}-${seat}`, section, row, seat_no: seat },
      items: [{ name: itemId, quantity: 1, options: null, raw: `${itemId} x1` }],
      parse_confidence: 1,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: `LOAD ${runId} ${index}`,
    }),
  });
  latencies.push(performance.now() - started);
  if (!response.ok) errors.push(`${index}: HTTP ${response.status} ${await response.text()}`);
}

async function worker(): Promise<void> {
  while (cursor < orderCount) {
    const index = cursor++;
    try {
      await createOrder(index);
    } catch (error) {
      errors.push(`${index}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

const started = performance.now();
await Promise.all(Array.from({ length: concurrency }, () => worker()));
const durationMs = performance.now() - started;
const result = {
  core_url: coreUrl,
  orders: orderCount,
  concurrency,
  successful: orderCount - errors.length,
  errors: errors.length,
  throughput_per_second: Number(((orderCount - errors.length) / (durationMs / 1_000)).toFixed(1)),
  latency_ms: {
    p50: Number(percentile(latencies, 0.5).toFixed(1)),
    p95: Number(percentile(latencies, 0.95).toFixed(1)),
    p99: Number(percentile(latencies, 0.99).toFixed(1)),
    max: Number(latencies.reduce((maximum, value) => Math.max(maximum, value), 0).toFixed(1)),
  },
};

console.log(JSON.stringify(result, null, 2));
if (errors.length > 0) {
  console.error(errors.slice(0, 10).join("\n"));
  process.exitCode = 1;
}
