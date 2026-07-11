# Seatdrop

Stadium SMS ordering system split into three independently developed tasks.

## Structure

```text
packages/shared/        Shared TypeScript contract for all tasks
apps/ingestion/         Task 1: QR landing, SMS webhook, Claude parsing, Core POST
apps/core/              Task 2: Core server, storage, SSE (to be merged)
apps/dashboard/         Task 3: Vendor dashboard
```

Task 1 is implemented in `apps/ingestion` and only depends on the shared contract plus the Core REST API. Until Task 2 lands, run the local Core stub.

Task 3 is implemented in `apps/dashboard` as a responsive React/Vite operations board. It uses protocol-compatible mock orders until Task 2 Core is available.

## Task 1 Quick Start

```bash
npm install
npm run dev:core-stub
```

In another terminal:

```bash
CORE_URL=http://localhost:4000 \
SMS_INBOUND_NUMBER=+910000000000 \
PROVIDER=stub \
ANTHROPIC_API_KEY=your_key \
npm run dev:ingestion
```

Open:

```text
http://localhost:3001/qr?section=A&row=12&seat=34
```

Test the webhook without a real SMS provider:

```bash
curl -X POST http://localhost:3001/webhooks/sms \
  -H 'content-type: application/json' \
  -d '{"from":"+919876543210","text":"A구역 12열 34번 콜라 두개랑 사모사 1개"}'
```

Test with an Android phone receiving SMS directly:

```bash
CORE_URL=http://localhost:4000 \
PROVIDER=phone \
WEBHOOK_SECRET=dev-secret \
ANTHROPIC_API_KEY=your_key \
npm run dev:ingestion
```

Expose the local ingestion server:

```bash
ngrok http 3001
```

Configure an Android automation app such as Tasker or Automate to run on incoming SMS and send:

```http
POST https://your-ngrok-host/webhooks/sms
x-seatdrop-secret: dev-secret
content-type: application/json
```

```json
{
  "from": "<sms sender phone>",
  "text": "<sms message body>",
  "receivedAt": "<optional timestamp>"
}
```

Run ten dirty-message parser samples:

```bash
npm run test:ingestion
```

## Hosted Demo

For a hosted demo without a phone or SMS provider, run the ingestion server with the in-memory Core replacement:

```bash
CORE_URL=memory \
PROVIDER=phone \
WEBHOOK_SECRET=dev-secret \
ANTHROPIC_API_KEY=your_key \
npm start
```

Open:

```text
http://localhost:3001/demo
```

The demo page submits simulated SMS JSON to `POST /webhooks/sms` and lists saved orders from `GET /api/orders`.

Render deployment is preconfigured in `render.yaml` as `seatdrop-ingestion-demo`. Create a Render Web Service from this repo and set these environment variables:

```text
CORE_URL=memory
PROVIDER=phone
ANTHROPIC_MODEL=claude-sonnet-4-6
WEBHOOK_SECRET=<demo secret>
ANTHROPIC_API_KEY=<Claude API key>
```

After deployment, open:

```text
https://your-render-service.onrender.com/demo
```

## Task 3 Dashboard

```bash
npm install
cp apps/dashboard/.env.example apps/dashboard/.env.local
npm run dev:dashboard
```

Open `http://localhost:3003`. Mock mode loads current orders, emits alternating `order.created` and `order.updated` events every nine seconds, supports the full status flow, and exercises visual/audio alerts. Click **소리 알림 시작** once to unlock browser audio.

Connect Task 2 Core with:

```dotenv
VITE_CORE_URL=https://core.example.com
VITE_STORE_ID=vendor_a
VITE_USE_MOCKS=false
```

All dashboard I/O is isolated in `apps/dashboard/src/api.ts`: initial `GET /api/orders`, `EventSource` SSE with reconnect/reconciliation, and `PATCH /api/orders/:id/status`. A cross-origin Core must allow the dashboard origin for REST, PATCH preflight, and SSE.

## Task 2 Core Server

Task 2 is implemented in `apps/core` with Fastify, SQLite, strict status transitions, menu-based store routing, and store-filtered SSE. The shared protocol remains in `packages/shared/types.ts`.

```bash
npm install
cp .env.example .env
npm run dev:core
```

The default Core URL is `http://localhost:4000`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health check |
| `GET` | `/api/menu` | Canonical menu catalog |
| `POST` | `/api/orders` | Create and route an order |
| `GET` | `/api/orders?store_id=&status=` | Filter current orders |
| `PATCH` | `/api/orders/:id/status` | Validate and apply a status transition |
| `GET` | `/api/stream?store_id=` | Store-filtered SSE stream |
| `POST` | `/api/orders/seed` | Development order injection |

SSE uses named events plus the shared JSON envelope:

```text
id: 1
event: order.created
data: {"event":"order.created","data":{...Order}}
```

Unknown menu items and cross-store orders are rejected rather than silently routed. `Last-Event-ID` replays retained events for the requested store after reconnect.

Validate both tasks with:

```bash
npm run typecheck
npm run test:ingestion
npm run test:core
npm run build:dashboard
```

## Environment

| Variable | Default | Purpose |
|---|---:|---|
| `PORT` | `3001` | Task 1 server port |
| `CORE_URL` | `http://localhost:4000` | Task 2 base URL |
| `ANTHROPIC_API_KEY` | unset | Claude API key. If absent, dev fallback parser is used. |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | Sonnet-class Claude model |
| `SMS_INBOUND_NUMBER` | `+910000000000` | SMS number for QR deep links |
| `PROVIDER` | `stub` | `stub`, `phone`, `twilio`, `msg91`, or `gupshup` |
| `WEBHOOK_SECRET` | unset | Optional shared secret required by `x-seatdrop-secret` header or `?secret=` query |
| `DATABASE_URL` | `sqlite:./data/seatdrop.sqlite` | Task 2 SQLite location |
| `ALLOW_SEED` | development `true` | Enable Task 2 seed endpoint |
| `CORS_ORIGINS` | `*` | Comma-separated dashboard origins |
| `SSE_KEEP_ALIVE_MS` | `15000` | SSE keep-alive interval |

## Integration Notes

Task 1 sends `POST /api/orders` with server-owned fields omitted: `order_id`, `store_id`, `status`, `created_at`, and `updated_at`. Switching from the local stub to Task 2 only requires changing `CORE_URL`.
