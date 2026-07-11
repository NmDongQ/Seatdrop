import type { MenuItem, ParsedOrderPayload } from "../../../packages/shared/types.js";

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function clampConfidence(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.max(0, Math.min(1, parsed));
}

export function validateParsedOrder(value: unknown, menu: MenuItem[]): ParsedOrderPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Parsed order must be an object");
  }
  const order = value as Record<string, unknown>;
  const seat = order.seat as Record<string, unknown> | undefined;
  if (!seat || typeof seat !== "object" || Array.isArray(seat)) {
    throw new Error("Parsed order missing seat object");
  }
  if (!Array.isArray(order.items)) {
    throw new Error("Parsed order missing items array");
  }
  const items = order.items.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Item ${index} must be an object`);
    }
    const row = item as Record<string, unknown>;
    if (typeof row.name !== "string" || !row.name.trim()) {
      throw new Error(`Item ${index} missing name`);
    }
    const quantity = Number(row.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error(`Item ${index} has invalid quantity`);
    }
    if (!isStringOrNull(row.options)) {
      throw new Error(`Item ${index} has invalid options`);
    }
    if (typeof row.raw !== "string") {
      throw new Error(`Item ${index} missing raw text`);
    }
    return {
      name: row.name,
      quantity,
      options: row.options,
      raw: row.raw
    };
  });

  const menuByName = new Map(menu.map((item) => [item.name.trim().toLocaleLowerCase(), item.name]));
  const unknownItemNames: string[] = [];
  const catalogItems = items.flatMap((item) => {
    const canonicalName = menuByName.get(item.name.trim().toLocaleLowerCase());
    if (!canonicalName) {
      unknownItemNames.push(item.name);
      return [];
    }
    return [{ ...item, name: canonicalName }];
  });

  if (typeof order.customer_phone !== "string" || !order.customer_phone.trim()) {
    throw new Error("Parsed order missing customer_phone");
  }
  if (typeof seat.raw !== "string") {
    throw new Error("Seat missing raw text");
  }
  if (!isStringOrNull(seat.section) || !isStringOrNull(seat.row) || !isStringOrNull(seat.seat_no)) {
    throw new Error("Seat fields must be string or null");
  }
  if (typeof order.needs_clarification !== "boolean") {
    throw new Error("needs_clarification must be boolean");
  }
  if (!isStringOrNull(order.clarification_reason)) {
    throw new Error("clarification_reason must be string or null");
  }
  if (typeof order.raw_message !== "string") {
    throw new Error("raw_message must be string");
  }

  const hasUnknownItems = unknownItemNames.length > 0;
  const catalogReason = hasUnknownItems
    ? `Items not found in menu catalog: ${[...new Set(unknownItemNames)].join(", ")}.`
    : null;
  const existingReason = order.clarification_reason;

  return {
    customer_phone: order.customer_phone,
    seat: {
      raw: seat.raw,
      section: seat.section,
      row: seat.row,
      seat_no: seat.seat_no
    },
    items: catalogItems,
    parse_confidence: hasUnknownItems
      ? Math.min(clampConfidence(order.parse_confidence), 0.5)
      : clampConfidence(order.parse_confidence),
    needs_clarification: order.needs_clarification || hasUnknownItems,
    clarification_reason: [existingReason, catalogReason].filter(Boolean).join(" ") || null,
    raw_message: order.raw_message
  };
}

export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) {
      throw new Error("No JSON object found in LLM response");
    }
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}
