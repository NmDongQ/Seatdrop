import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import {
  ORDER_STATUSES,
  type ApiError,
  type OrderStatus,
} from "../../../packages/shared/types.js";
import { loadConfig, type AppConfig } from "./config.js";
import { ApiDomainError } from "./errors.js";
import { OrderService } from "./order-service.js";
import type { OrderRepository } from "./repository.js";
import { SqliteOrderRepository } from "./sqlite-repository.js";
import { SseBroker } from "./sse-broker.js";
import { parseCreateOrderInput } from "./validation.js";

export interface BuildAppOptions {
  config?: AppConfig;
  repository?: OrderRepository;
  logger?: boolean;
}

function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && ORDER_STATUSES.includes(value as OrderStatus);
}

function queryString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function idempotencyKey(value: unknown): string | undefined {
  const key = Array.isArray(value) ? value[0] : value;
  if (key === undefined) return undefined;
  if (typeof key !== "string" || !/^[A-Za-z0-9._:-]{8,128}$/.test(key)) {
    throw new ApiDomainError(
      400,
      "VALIDATION_ERROR",
      "Idempotency-Key must be 8-128 URL-safe characters",
    );
  }
  return key;
}

function corsOriginForStream(config: AppConfig, origin: unknown): string | undefined {
  if (config.corsOrigins === true) return "*";
  if (typeof origin !== "string") return undefined;
  return config.corsOrigins.includes(origin) ? origin : undefined;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig();
  const repository = options.repository ?? new SqliteOrderRepository(config.databaseUrl);
  repository.initialize();
  const broker = new SseBroker(config.sseKeepAliveMs, config.sseHistorySize);
  const service = new OrderService(repository, broker);
  const app = Fastify({ logger: options.logger ?? false });

  await app.register(cors, {
    origin: config.corsOrigins,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiDomainError) {
      const payload: ApiError = {
        error: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      };
      return reply.status(error.statusCode).send(payload);
    }
    app.log.error(error);
    return reply.status(500).send({ error: "INTERNAL_ERROR", message: "Internal server error" });
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.get("/api/menu", async () => repository.listMenu());

  app.get("/api/orders", async (request) => {
    const query = (request.query ?? {}) as Record<string, unknown>;
    const storeId = queryString(query.store_id);
    const rawStatus = queryString(query.status);
    if (rawStatus && !isOrderStatus(rawStatus)) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "status is not valid");
    }
    const status = rawStatus as OrderStatus | undefined;
    return repository.listOrders({
      ...(storeId ? { storeId } : {}),
      ...(status ? { status } : {}),
    });
  });

  app.post("/api/orders", async (request, reply) => {
    const order = service.create(
      parseCreateOrderInput(request.body),
      idempotencyKey(request.headers["idempotency-key"]),
    );
    return reply.status(201).send(order);
  });

  app.patch("/api/orders/:id/status", async (request) => {
    const { id } = request.params as { id: string };
    const body = request.body as Record<string, unknown> | null;
    const status = body?.status;
    if (!isOrderStatus(status)) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "status is not valid");
    }
    return service.updateStatus(id, status);
  });

  app.post("/api/orders/seed", async (request, reply) => {
    if (!config.allowSeed) {
      throw new ApiDomainError(404, "NOT_FOUND", "Seed endpoint is disabled");
    }
    const body = (request.body ?? {}) as Record<string, unknown>;
    const requestedStore = queryString(body.store_id);
    const menu = repository.listMenu();
    const menuItem = requestedStore
      ? menu.find((item) => item.store_id === requestedStore)
      : menu.find((item) => item.store_id === "vendor_a") ?? menu[0];
    if (!menuItem) {
      throw new ApiDomainError(400, "UNKNOWN_STORE", "No menu item exists for the requested store");
    }
    const order = service.create({
      customer_phone: "+919876543210",
      seat: { raw: "A-12-34", section: "A", row: "12", seat_no: "34" },
      items: [{ name: menuItem.name, quantity: 2, options: null, raw: `${menuItem.name} 2` }],
      parse_confidence: 1,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: `SEED A-12-34 ${menuItem.name} 2`,
    });
    return reply.status(201).send(order);
  });

  app.get("/api/stream", async (request, reply) => {
    const query = (request.query ?? {}) as Record<string, unknown>;
    const storeId = queryString(query.store_id);
    if (!storeId) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "store_id query parameter is required");
    }

    reply.hijack();
    const streamCorsOrigin = corsOriginForStream(config, request.headers.origin);
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...(streamCorsOrigin ? { "Access-Control-Allow-Origin": streamCorsOrigin, Vary: "Origin" } : {}),
    });
    reply.raw.write("retry: 3000\n\n");
    const lastEventId = request.headers["last-event-id"];
    broker.subscribe(storeId, reply.raw, Array.isArray(lastEventId) ? lastEventId[0] : lastEventId);
  });

  app.addHook("onClose", async () => {
    broker.close();
    repository.close();
  });

  return app;
}
