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

Run ten dirty-message parser samples:

```bash
npm run test:ingestion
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

Validate both tasks with:

```bash
npm run typecheck
npm run test:ingestion
npm run build:dashboard
```

## Environment

| Variable | Default | Purpose |
|---|---:|---|
| `PORT` | `3001` | Task 1 server port |
| `CORE_URL` | `http://localhost:4000` | Task 2 base URL |
| `ANTHROPIC_API_KEY` | unset | Claude API key. If absent, dev fallback parser is used. |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-20250514` | Sonnet-class Claude model |
| `SMS_INBOUND_NUMBER` | `+910000000000` | SMS number for QR deep links |
| `PROVIDER` | `stub` | `stub`, `twilio`, `msg91`, or `gupshup` |

## Integration Notes

Task 1 sends `POST /api/orders` with server-owned fields omitted: `order_id`, `store_id`, `status`, `created_at`, and `updated_at`. Switching from the local stub to Task 2 only requires changing `CORE_URL`.
