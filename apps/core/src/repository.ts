import type { MenuItem, Order, OrderStatus } from "../../../packages/shared/types.js";

export interface OrderFilters {
  storeId?: string;
  status?: OrderStatus;
}

export interface OrderRepository {
  initialize(): void;
  createOrder(order: Order, calculatedTotal: number, idempotencyKey?: string): Order;
  getOrder(orderId: string): Order | null;
  getOrderByIdempotencyKey(idempotencyKey: string): Order | null;
  listOrders(filters: OrderFilters): Order[];
  updateOrderStatus(
    orderId: string,
    expectedStatus: OrderStatus,
    nextStatus: OrderStatus,
    updatedAt: string,
  ): Order | null;
  listMenu(): MenuItem[];
  close(): void;
}
