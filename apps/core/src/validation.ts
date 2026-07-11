import type { CreateOrderInput, OrderItem, Seat } from "../../../packages/shared/types.js";
import { ApiDomainError } from "./errors.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new ApiDomainError(400, "VALIDATION_ERROR", `${field} must be a non-empty string`);
  }
  return value.trim();
}

function nullableString(value: unknown, field: string): string | null {
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new ApiDomainError(400, "VALIDATION_ERROR", `${field} must be a string or null`);
  }
  return value.trim();
}

function parseSeat(value: unknown): Seat {
  if (!isRecord(value)) {
    throw new ApiDomainError(400, "VALIDATION_ERROR", "seat must be an object");
  }
  return {
    raw: requiredString(value.raw, "seat.raw"),
    section: nullableString(value.section, "seat.section"),
    row: nullableString(value.row, "seat.row"),
    seat_no: nullableString(value.seat_no, "seat.seat_no"),
  };
}

function parseItems(value: unknown): OrderItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ApiDomainError(400, "VALIDATION_ERROR", "items must be a non-empty array");
  }
  return value.map((candidate, index) => {
    if (!isRecord(candidate)) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", `items[${index}] must be an object`);
    }
    if (!Number.isInteger(candidate.quantity) || (candidate.quantity as number) <= 0) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        `items[${index}].quantity must be a positive integer`,
      );
    }
    return {
      name: requiredString(candidate.name, `items[${index}].name`),
      quantity: candidate.quantity as number,
      options: nullableString(candidate.options, `items[${index}].options`),
      raw: requiredString(candidate.raw, `items[${index}].raw`),
    };
  });
}

export function parseCreateOrderInput(value: unknown): CreateOrderInput {
  if (!isRecord(value)) {
    throw new ApiDomainError(400, "VALIDATION_ERROR", "request body must be an object");
  }
  const customerPhone = requiredString(value.customer_phone, "customer_phone");
  if (!/^\+[1-9]\d{7,14}$/.test(customerPhone)) {
    throw new ApiDomainError(400, "VALIDATION_ERROR", "customer_phone must use E.164 format");
  }
  if (
    typeof value.parse_confidence !== "number" ||
    !Number.isFinite(value.parse_confidence) ||
    value.parse_confidence < 0 ||
    value.parse_confidence > 1
  ) {
    throw new ApiDomainError(400, "VALIDATION_ERROR", "parse_confidence must be between 0 and 1");
  }
  if (typeof value.needs_clarification !== "boolean") {
    throw new ApiDomainError(400, "VALIDATION_ERROR", "needs_clarification must be a boolean");
  }
  return {
    customer_phone: customerPhone,
    seat: parseSeat(value.seat),
    items: parseItems(value.items),
    parse_confidence: value.parse_confidence,
    needs_clarification: value.needs_clarification,
    clarification_reason: nullableString(value.clarification_reason, "clarification_reason"),
    raw_message: requiredString(value.raw_message, "raw_message"),
  };
}
