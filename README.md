# Seatdrop

Stadium SMS ordering system split into three independently developed tasks.

## Structure

```text
packages/shared/        Shared TypeScript contract for all tasks
apps/ingestion/         Task 1: QR landing, SMS webhook, Claude parsing, Core POST
apps/core/              Task 2: Core server, storage, SSE (to be merged)
apps/dashboard/         Task 3: Vendor dashboard (to be merged)
```

Task 1 is implemented in `apps/ingestion` and only depends on the shared contract plus the Core REST API. Until Task 2 lands, run the local Core stub.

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

For a hosted demo without Task 2, run the ingestion server with the in-memory Core replacement:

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

Render deployment is preconfigured in `render.yaml`. Create a Render Web Service from this repo and set these environment variables:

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

## Integration Notes

Task 1 sends `POST /api/orders` with server-owned fields omitted: `order_id`, `store_id`, `status`, `created_at`, and `updated_at`. Switching from the local stub to Task 2 only requires changing `CORE_URL`.
