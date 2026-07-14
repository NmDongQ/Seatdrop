import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import type { AppConfig } from "../src/config.js";
import { buildApp } from "../src/app.js";

function config(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 3000,
    host: "127.0.0.1",
    databaseUrl: "sqlite::memory:",
    allowSeed: true,
    corsOrigins: ["http://localhost:5173"],
    sseKeepAliveMs: 50,
    sseHistorySize: 100,
    ...overrides,
  };
}

function orderInput(name = "Samosa") {
  return {
    customer_phone: "+919876543210",
    seat: { raw: "A-12-34", section: "A", row: "12", seat_no: "34" },
    items: [{ name, quantity: 2, options: null, raw: `${name} 2` }],
    parse_confidence: 0.98,
    needs_clarification: false,
    clarification_reason: null,
    raw_message: `A-12-34 ${name} 2`,
  };
}

test("health, menu, and CORS are available", async (t) => {
  const app = await buildApp({ config: config() });
  t.after(() => app.close());

  const health = await app.inject({ method: "GET", url: "/health" });
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), { status: "ok" });

  const menu = await app.inject({ method: "GET", url: "/api/menu" });
  assert.equal(menu.statusCode, 200);
  assert.equal(menu.json().length, 8);

  const preflight = await app.inject({
    method: "OPTIONS",
    url: "/api/orders",
    headers: {
      origin: "http://localhost:5173",
      "access-control-request-method": "POST",
    },
  });
  assert.equal(preflight.statusCode, 204);
  assert.equal(preflight.headers["access-control-allow-origin"], "http://localhost:5173");
});

test("creates, routes, stores, and filters orders using server-owned fields", async (t) => {
  const app = await buildApp({ config: config() });
  t.after(() => app.close());

  const created = await app.inject({
    method: "POST",
    url: "/api/orders",
    payload: {
      ...orderInput("사모사"),
      order_id: "client-must-not-control-this",
      store_id: "wrong-store",
      status: "completed",
    },
  });
  assert.equal(created.statusCode, 201);
  const order = created.json();
  assert.notEqual(order.order_id, "client-must-not-control-this");
  assert.equal(order.store_id, "vendor_b");
  assert.equal(order.status, "pending");
  assert.equal(order.items[0].name, "Samosa");
  assert.equal(order.created_at, order.updated_at);

  const matching = await app.inject({
    method: "GET",
    url: "/api/orders?store_id=vendor_b&status=pending",
  });
  assert.equal(matching.statusCode, 200);
  assert.equal(matching.json().length, 1);

  const otherStore = await app.inject({
    method: "GET",
    url: "/api/orders?store_id=vendor_a",
  });
  assert.deepEqual(otherStore.json(), []);
});

test("rejects invalid, unknown, and multi-store orders", async (t) => {
  const app = await buildApp({ config: config() });
  t.after(() => app.close());

  const invalidPhone = await app.inject({
    method: "POST",
    url: "/api/orders",
    payload: { ...orderInput(), customer_phone: "010-1234" },
  });
  assert.equal(invalidPhone.statusCode, 400);
  assert.equal(invalidPhone.json().error, "VALIDATION_ERROR");

  const unknown = await app.inject({
    method: "POST",
    url: "/api/orders",
    payload: orderInput("Imaginary Food"),
  });
  assert.equal(unknown.statusCode, 422);
  assert.equal(unknown.json().error, "UNKNOWN_MENU_ITEM");

  const multiStorePayload = orderInput();
  multiStorePayload.items.push({ name: "Coca-Cola 350ml", quantity: 1, options: null, raw: "콜라 1" });
  const multiStore = await app.inject({
    method: "POST",
    url: "/api/orders",
    payload: multiStorePayload,
  });
  assert.equal(multiStore.statusCode, 422);
  assert.equal(multiStore.json().error, "MULTI_STORE_ORDER");
});

test("replays identical idempotent orders and rejects key reuse", async (t) => {
  const app = await buildApp({ config: config() });
  t.after(() => app.close());
  const key = "qr-order-12345678";

  const first = await app.inject({
    method: "POST",
    url: "/api/orders",
    headers: { "idempotency-key": key },
    payload: orderInput("coke_350"),
  });
  const replay = await app.inject({
    method: "POST",
    url: "/api/orders",
    headers: { "idempotency-key": key },
    payload: orderInput("coke_350"),
  });

  assert.equal(first.statusCode, 201);
  assert.equal(replay.statusCode, 201);
  assert.equal(first.json().items[0].name, "Coca-Cola 350ml");
  assert.equal(replay.json().order_id, first.json().order_id);

  const conflict = await app.inject({
    method: "POST",
    url: "/api/orders",
    headers: { "idempotency-key": key },
    payload: { ...orderInput("coke_350"), customer_phone: "+919999999999" },
  });
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.json().error, "IDEMPOTENCY_CONFLICT");
});

test("enforces the complete order status lifecycle", async (t) => {
  const app = await buildApp({ config: config() });
  t.after(() => app.close());
  const created = await app.inject({ method: "POST", url: "/api/orders", payload: orderInput() });
  const id = created.json().order_id as string;

  const invalid = await app.inject({
    method: "PATCH",
    url: `/api/orders/${id}/status`,
    payload: { status: "ready" },
  });
  assert.equal(invalid.statusCode, 409);
  assert.deepEqual(invalid.json().details.allowed_statuses, ["accepted", "rejected"]);

  for (const status of ["accepted", "preparing", "ready", "completed"] as const) {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/orders/${id}/status`,
      payload: { status },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().status, status);
  }

  const terminal = await app.inject({
    method: "PATCH",
    url: `/api/orders/${id}/status`,
    payload: { status: "rejected" },
  });
  assert.equal(terminal.statusCode, 409);
});

test("seed endpoint is configurable and routes to the requested store", async (t) => {
  const enabled = await buildApp({ config: config({ allowSeed: true }) });
  const disabled = await buildApp({ config: config({ allowSeed: false }) });
  t.after(async () => {
    await enabled.close();
    await disabled.close();
  });

  const seeded = await enabled.inject({
    method: "POST",
    url: "/api/orders/seed",
    payload: { store_id: "vendor_a" },
  });
  assert.equal(seeded.statusCode, 201);
  assert.equal(seeded.json().store_id, "vendor_a");

  const unavailable = await disabled.inject({ method: "POST", url: "/api/orders/seed" });
  assert.equal(unavailable.statusCode, 404);
});

test("SSE emits only the subscribed store with the required envelope", async (t) => {
  const app = await buildApp({ config: config({ sseKeepAliveMs: 5_000 }) });
  await app.listen({ host: "127.0.0.1", port: 0 });
  t.after(() => app.close());
  const port = (app.server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const abort = new AbortController();
  t.after(() => abort.abort());

  const stream = await fetch(`${baseUrl}/api/stream?store_id=vendor_b`, {
    signal: abort.signal,
  });
  assert.equal(stream.status, 200);
  assert.match(stream.headers.get("content-type") ?? "", /text\/event-stream/);

  await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(orderInput("Coca-Cola 350ml")),
  });
  await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(orderInput("Samosa")),
  });

  const reader = stream.body!.getReader();
  const decoder = new TextDecoder();
  let received = "";
  const deadline = Date.now() + 3_000;
  while (!received.includes("data:") || !received.includes("vendor_b")) {
    if (Date.now() > deadline) assert.fail("Timed out waiting for SSE event");
    const chunk = await reader.read();
    if (chunk.done) assert.fail("SSE stream closed unexpectedly");
    received += decoder.decode(chunk.value, { stream: true });
  }

  assert.match(received, /event: order\.created/);
  assert.match(received, /"event":"order\.created"/);
  assert.match(received, /"store_id":"vendor_b"/);
  assert.doesNotMatch(received, /"store_id":"vendor_a"/);
});
