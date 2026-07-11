export type ProviderName = "stub" | "phone" | "twilio" | "msg91" | "gupshup";

export interface AppConfig {
  port: number;
  coreUrl: string;
  anthropicApiKey?: string;
  anthropicModel: string;
  smsInboundNumber: string;
  provider: ProviderName;
  queueFile: string;
  webhookSecret?: string;
}

function getProvider(value: string | undefined): ProviderName {
  if (value === "phone" || value === "twilio" || value === "msg91" || value === "gupshup") {
    return value;
  }
  return "stub";
}

export function getConfig(): AppConfig {
  return {
    port: Number(process.env.PORT ?? "3001"),
    coreUrl: process.env.CORE_URL ?? "http://localhost:4000",
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6",
    smsInboundNumber: process.env.SMS_INBOUND_NUMBER ?? "+910000000000",
    provider: getProvider(process.env.PROVIDER),
    queueFile: process.env.ORDER_QUEUE_FILE ?? "failed-orders.jsonl",
    webhookSecret: process.env.WEBHOOK_SECRET
  };
}
