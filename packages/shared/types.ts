export const ORDER_STATUSES = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "completed",
  "rejected",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface SeatInfo {
  raw: string;
  section: string | null;
  row: string | null;
  seat_no: string | null;
}

export type Seat = SeatInfo;

export interface OrderItem {
  name: string;
  quantity: number;
  options: string | null;
  raw: string;
}

export interface ParsedOrderPayload {
  customer_phone: string;
  seat: SeatInfo;
  items: OrderItem[];
  parse_confidence: number;
  needs_clarification: boolean;
  clarification_reason: string | null;
  raw_message: string;
}

export type CreateOrderInput = ParsedOrderPayload;

export interface Order extends ParsedOrderPayload {
  order_id: string;
  store_id: string;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  store_id: string;
  aliases: string[];
}

export interface SseEvent {
  event: "order.created" | "order.updated";
  data: Order;
}

export type OrderEventName = SseEvent["event"];
export type OrderStreamEvent = SseEvent;
export type OrderEvent = SseEvent;

export interface ApiError {
  error: string;
  message: string;
  details?: unknown;
}
