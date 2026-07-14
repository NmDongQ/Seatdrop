import { randomUUID } from "node:crypto";
import type {
  CreateOrderInput,
  MenuItem,
  Order,
  OrderStatus,
} from "../../../packages/shared/types.js";
import { allowedTransitions, canTransition } from "../../../packages/shared/status.js";
import { ApiDomainError } from "./errors.js";
import type { OrderRepository } from "./repository.js";
import type { SseBroker } from "./sse-broker.js";

interface RouteResult {
  storeId: string;
  calculatedTotal: number;
  normalizedItems: CreateOrderInput["items"];
}

function sameCreateRequest(existing: Order, input: CreateOrderInput): boolean {
  return (
    existing.customer_phone === input.customer_phone &&
    JSON.stringify(existing.seat) === JSON.stringify(input.seat) &&
    JSON.stringify(existing.items) === JSON.stringify(input.items) &&
    existing.parse_confidence === input.parse_confidence &&
    existing.needs_clarification === input.needs_clarification &&
    existing.clarification_reason === input.clarification_reason &&
    existing.raw_message === input.raw_message
  );
}

function normalize(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}

function buildMenuLookup(menu: readonly MenuItem[]): Map<string, MenuItem> {
  const lookup = new Map<string, MenuItem>();
  for (const menuItem of menu) {
    lookup.set(normalize(menuItem.name), menuItem);
    lookup.set(normalize(menuItem.id), menuItem);
    for (const alias of menuItem.aliases) lookup.set(normalize(alias), menuItem);
  }
  return lookup;
}

function routeOrder(input: CreateOrderInput, menu: readonly MenuItem[]): RouteResult {
  const lookup = buildMenuLookup(menu);
  const matched = input.items.map((item) => ({ item, menuItem: lookup.get(normalize(item.name)) }));
  const unknownItems = matched.filter(({ menuItem }) => !menuItem).map(({ item }) => item.name);
  if (unknownItems.length > 0) {
    throw new ApiDomainError(422, "UNKNOWN_MENU_ITEM", "One or more menu items are unknown", {
      items: unknownItems,
    });
  }

  const stores = new Set(matched.map(({ menuItem }) => menuItem!.store_id));
  if (stores.size !== 1) {
    throw new ApiDomainError(
      422,
      "MULTI_STORE_ORDER",
      "MVP orders must contain items from exactly one store",
      { store_ids: [...stores] },
    );
  }

  const calculatedTotal = matched.reduce(
    (total, { item, menuItem }) => total + item.quantity * menuItem!.price,
    0,
  );
  const normalizedItems = matched.map(({ item, menuItem }) => ({
    ...item,
    name: menuItem!.name,
  }));
  return { storeId: [...stores][0]!, calculatedTotal, normalizedItems };
}

export class OrderService {
  constructor(
    private readonly repository: OrderRepository,
    private readonly events: SseBroker,
    private readonly now: () => Date = () => new Date(),
  ) {}

  create(input: CreateOrderInput, idempotencyKey?: string): Order {
    const route = routeOrder(input, this.repository.listMenu());
    const normalizedInput: CreateOrderInput = { ...input, items: route.normalizedItems };
    if (idempotencyKey) {
      const existing = this.repository.getOrderByIdempotencyKey(idempotencyKey);
      if (existing) {
        if (!sameCreateRequest(existing, normalizedInput)) {
          throw new ApiDomainError(
            409,
            "IDEMPOTENCY_CONFLICT",
            "Idempotency key was already used for a different order",
          );
        }
        return existing;
      }
    }

    const timestamp = this.now().toISOString();
    const order: Order = {
      ...normalizedInput,
      order_id: randomUUID(),
      store_id: route.storeId,
      status: "pending",
      created_at: timestamp,
      updated_at: timestamp,
    };
    this.repository.createOrder(order, route.calculatedTotal, idempotencyKey);
    this.events.publish("order.created", order);
    return order;
  }

  updateStatus(orderId: string, nextStatus: OrderStatus): Order {
    const existing = this.repository.getOrder(orderId);
    if (!existing) {
      throw new ApiDomainError(404, "ORDER_NOT_FOUND", `Order ${orderId} was not found`);
    }
    if (!canTransition(existing.status, nextStatus)) {
      throw new ApiDomainError(
        409,
        "INVALID_STATUS_TRANSITION",
        `Cannot transition order from ${existing.status} to ${nextStatus}`,
        { current_status: existing.status, allowed_statuses: allowedTransitions(existing.status) },
      );
    }
    const updated = this.repository.updateOrderStatus(
      orderId,
      existing.status,
      nextStatus,
      this.now().toISOString(),
    );
    if (!updated) {
      throw new ApiDomainError(409, "ORDER_CONFLICT", "Order changed while the request was processed");
    }
    this.events.publish("order.updated", updated);
    return updated;
  }
}
