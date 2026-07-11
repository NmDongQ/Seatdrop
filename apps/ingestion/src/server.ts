import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { CoreClient } from "./core-client.js";
import { getConfig } from "./config.js";
import { renderDemoPage } from "./demo-page.js";
import { readJson, sendJson, sendText } from "./http-utils.js";
import { OrderParser } from "./llm-parser.js";
import { getAdapter } from "./providers.js";
import { renderQrLanding } from "./qr.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const promptPath = join(__dirname, "../prompts/order-parser-system.md");

const config = getConfig();
const core = new CoreClient(config.coreUrl, config.queueFile);
const parser = new OrderParser({
  apiKey: config.anthropicApiKey,
  model: config.anthropicModel,
  promptPath
});
const adapter = getAdapter(config.provider);

function readHeader(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function hasValidWebhookSecret(req: IncomingMessage, url: URL): boolean {
  if (!config.webhookSecret) {
    return true;
  }
  return readHeader(req, "x-seatdrop-secret") === config.webhookSecret || url.searchParams.get("secret") === config.webhookSecret;
}

async function handleWebhook(payload: unknown) {
  const inbound = adapter.parseInbound(payload);
  const menu = await core.fetchMenu();
  const parsed = await parser.parse({
    customerPhone: inbound.from,
    text: inbound.text,
    menu
  });
  const posted = await core.postOrder(parsed);
  return { inbound, parsed, core_order: posted };
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (req.method === "GET" && url.pathname === "/health") {
      sendJson(res, 200, { ok: true, service: "ingestion" });
      return;
    }

    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/demo")) {
      sendText(res, 200, renderDemoPage(), "text/html; charset=utf-8");
      return;
    }

    if (req.method === "GET" && url.pathname === "/qr") {
      sendText(
        res,
        200,
        renderQrLanding(config.smsInboundNumber, {
          section: url.searchParams.get("section") ?? undefined,
          row: url.searchParams.get("row") ?? undefined,
          seat: url.searchParams.get("seat") ?? undefined
        }),
        "text/html; charset=utf-8"
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/webhooks/sms") {
      if (!hasValidWebhookSecret(req, url)) {
        sendJson(res, 401, { error: "unauthorized" });
        return;
      }
      const result = await handleWebhook(await readJson(req));
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/orders") {
      sendJson(res, 200, await core.listOrders());
      return;
    }

    if (req.method === "POST" && url.pathname === "/queue/flush") {
      const sent = await core.flushQueue();
      sendJson(res, 200, { sent });
      return;
    }

    sendJson(res, 404, { error: "not_found" });
  } catch (error) {
    sendJson(res, 400, { error: (error as Error).message });
  }
});

server.listen(config.port, () => {
  console.log(`Seatdrop ingestion listening on http://localhost:${config.port}`);
  console.log(`Provider=${config.provider} Core=${config.coreUrl} Model=${config.anthropicModel}`);
});
