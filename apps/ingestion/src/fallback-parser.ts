import type { MenuItem, ParsedOrderPayload } from "../../../packages/shared/types.js";

const numberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  하나: 1,
  한개: 1,
  한: 1,
  두개: 2,
  두: 2,
  세개: 3,
  세: 3,
  네개: 4,
  네: 4
};

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function parseSeat(text: string) {
  const section =
    text.match(/\b(?:section|sec)\s*([a-z0-9]+)/i)?.[1] ??
    text.match(/([a-z0-9]+)\s*구역/i)?.[1] ??
    text.match(/\b([a-z])\s*section\b/i)?.[1] ??
    null;
  const row =
    text.match(/\b(?:row)\s*([a-z0-9]+)/i)?.[1] ??
    text.match(/\b([0-9]+)\s*열/i)?.[1] ??
    null;
  const seatNo =
    text.match(/\b(?:seat)\s*([a-z0-9]+)/i)?.[1] ??
    text.match(/\b([0-9]+)\s*번/i)?.[1] ??
    null;
  const rawParts = [section ? `section ${section}` : "", row ? `row ${row}` : "", seatNo ? `seat ${seatNo}` : ""].filter(Boolean);
  return {
    raw: rawParts.length ? rawParts.join(" ") : "",
    section,
    row,
    seat_no: seatNo
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function quantityNear(text: string, alias: string): number {
  const escaped = escapeRegExp(alias);
  const afterPattern = new RegExp(`${escaped}\\s*(?:x\\s*)?(\\d+|one|two|three|four|five|하나|한개|두개|세개|네개)(?:개|랑|와|과)?`, "i");
  const beforePattern = new RegExp(`\\b(\\d+)\\s*x\\s*${escaped}`, "i");
  const after = text.match(afterPattern)?.[1];
  const before = text.match(beforePattern)?.[1];
  for (const token of [after, before]) {
    if (!token) {
      continue;
    }
    if (/^\d+$/.test(token)) {
      return Number(token);
    }
    if (numberWords[token] != null) {
      return numberWords[token];
    }
  }
  return 1;
}

export function fallbackParseOrder(customerPhone: string, text: string, menu: MenuItem[]): ParsedOrderPayload {
  const normalized = normalizeText(text);
  const items = [];
  for (const item of menu) {
    const aliases = [item.name, ...item.aliases].map(normalizeText).sort((a, b) => b.length - a.length);
    const matchedAlias = aliases.find((alias) => normalized.includes(alias));
    if (!matchedAlias) {
      continue;
    }
    items.push({
      name: item.name,
      quantity: quantityNear(normalized, matchedAlias),
      options: null,
      raw: matchedAlias
    });
  }
  const seat = parseSeat(text);
  const reasons = [];
  if (!seat.section || !seat.row || !seat.seat_no) {
    reasons.push("Seat section, row, or seat number is missing or ambiguous.");
  }
  if (items.length === 0) {
    reasons.push("No requested item matched the menu catalog.");
  }
  return {
    customer_phone: customerPhone,
    seat,
    items,
    parse_confidence: reasons.length ? 0.35 : 0.72,
    needs_clarification: reasons.length > 0,
    clarification_reason: reasons.length ? reasons.join(" ") : null,
    raw_message: text
  };
}
