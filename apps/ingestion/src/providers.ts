export interface InboundSms {
  from: string;
  text: string;
  receivedAt: string;
}

export interface SmsProviderAdapter {
  parseInbound(rawProviderPayload: unknown): InboundSms;
}

function asRecord(payload: unknown): Record<string, unknown> {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    return payload as Record<string, unknown>;
  }
  throw new Error("Inbound payload must be a JSON object");
}

function readString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function inbound(from: string | undefined, text: string | undefined, receivedAt?: string): InboundSms {
  if (!from) {
    throw new Error("Inbound payload is missing sender phone");
  }
  if (!text) {
    throw new Error("Inbound payload is missing SMS text");
  }
  return {
    from,
    text,
    receivedAt: receivedAt ?? new Date().toISOString()
  };
}

export const stubAdapter: SmsProviderAdapter = {
  parseInbound(rawProviderPayload) {
    const raw = asRecord(rawProviderPayload);
    return inbound(
      readString(raw, ["from", "sender", "phone"]),
      readString(raw, ["text", "body", "message"]),
      readString(raw, ["receivedAt", "received_at", "timestamp"])
    );
  }
};

export const phoneAdapter: SmsProviderAdapter = {
  parseInbound(rawProviderPayload) {
    const raw = asRecord(rawProviderPayload);
    return inbound(
      readString(raw, ["from", "sender", "phone", "address", "number", "contact"]),
      readString(raw, ["text", "body", "message", "sms"]),
      readString(raw, ["receivedAt", "received_at", "timestamp", "time", "date"])
    );
  }
};

export const twilioAdapter: SmsProviderAdapter = {
  parseInbound(rawProviderPayload) {
    const raw = asRecord(rawProviderPayload);
    return inbound(
      readString(raw, ["From", "from"]),
      readString(raw, ["Body", "body"]),
      readString(raw, ["MessageSid"]) ? new Date().toISOString() : undefined
    );
  }
};

export const msg91Adapter: SmsProviderAdapter = {
  parseInbound(rawProviderPayload) {
    const raw = asRecord(rawProviderPayload);
    return inbound(
      readString(raw, ["mobile", "from", "sender"]),
      readString(raw, ["message", "text", "body"]),
      readString(raw, ["receivedAt", "timestamp", "date"])
    );
  }
};

export const gupshupAdapter: SmsProviderAdapter = {
  parseInbound(rawProviderPayload) {
    const raw = asRecord(rawProviderPayload);
    return inbound(
      readString(raw, ["sender", "from", "mobile"]),
      readString(raw, ["message", "text", "body"]),
      readString(raw, ["receivedAt", "timestamp"])
    );
  }
};

export function getAdapter(name: string): SmsProviderAdapter {
  switch (name) {
    case "phone":
      return phoneAdapter;
    case "twilio":
      return twilioAdapter;
    case "msg91":
      return msg91Adapter;
    case "gupshup":
      return gupshupAdapter;
    default:
      return stubAdapter;
  }
}
