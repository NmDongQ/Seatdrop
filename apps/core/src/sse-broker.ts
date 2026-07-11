import type { ServerResponse } from "node:http";
import type { Order, OrderEvent, OrderEventName } from "../../../packages/shared/types.js";

interface StoredEvent extends OrderEvent {
  id: number;
  storeId: string;
}

interface Subscriber {
  storeId: string;
  response: ServerResponse;
  keepAlive: NodeJS.Timeout;
}

function writeEvent(response: ServerResponse, event: StoredEvent): void {
  const envelope: OrderEvent = { event: event.event, data: event.data };
  response.write(`id: ${event.id}\n`);
  response.write(`event: ${event.event}\n`);
  response.write(`data: ${JSON.stringify(envelope)}\n\n`);
}

export class SseBroker {
  private nextId = 1;
  private readonly history: StoredEvent[] = [];
  private readonly subscribers = new Set<Subscriber>();

  constructor(
    private readonly keepAliveMs: number,
    private readonly historySize: number,
  ) {}

  publish(eventName: OrderEventName, order: Order): void {
    const event: StoredEvent = {
      id: this.nextId++,
      event: eventName,
      data: order,
      storeId: order.store_id,
    };
    this.history.push(event);
    while (this.history.length > this.historySize) this.history.shift();

    for (const subscriber of [...this.subscribers]) {
      if (subscriber.storeId !== event.storeId) continue;
      try {
        writeEvent(subscriber.response, event);
      } catch {
        this.remove(subscriber);
      }
    }
  }

  subscribe(storeId: string, response: ServerResponse, lastEventId?: string): () => void {
    const subscriber: Subscriber = {
      storeId,
      response,
      keepAlive: setInterval(() => {
        if (!response.destroyed && !response.writableEnded) response.write(": keep-alive\n\n");
      }, this.keepAliveMs),
    };
    subscriber.keepAlive.unref();
    this.subscribers.add(subscriber);

    const lastSeen = lastEventId ? Number.parseInt(lastEventId, 10) : Number.NaN;
    if (Number.isFinite(lastSeen)) {
      for (const event of this.history) {
        if (event.id > lastSeen && event.storeId === storeId) writeEvent(response, event);
      }
    }

    const cleanup = () => this.remove(subscriber);
    response.once("close", cleanup);
    response.once("error", cleanup);
    return cleanup;
  }

  close(): void {
    for (const subscriber of [...this.subscribers]) {
      if (!subscriber.response.writableEnded) subscriber.response.end();
      this.remove(subscriber);
    }
  }

  private remove(subscriber: Subscriber): void {
    if (!this.subscribers.delete(subscriber)) return;
    clearInterval(subscriber.keepAlive);
  }
}
