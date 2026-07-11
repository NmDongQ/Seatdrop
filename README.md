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

### 데모 테스트 실행 순서

이 섹션은 `agent/hosted-demo-test` 브랜치 기준입니다. 실제 SMS 수신 없이 서버가 문자를 받았다고 가정하고 LLM 파싱, Core 저장, 가게 대시보드 표시까지 확인합니다.

#### 1. 의존성 설치

```bash
cd "/Users/xxoenxx/Documents/Codex/2026-07-11/new-chat/Seatdrop"
npm install
```

#### 2. 빠른 웹 데모만 보기

Core와 Dashboard를 따로 띄우지 않고 `/demo` 페이지에서 바로 테스트합니다. 주문은 서버 메모리에만 저장되므로 서버를 재시작하면 사라집니다.

```bash
cd "/Users/xxoenxx/Documents/Codex/2026-07-11/new-chat/Seatdrop"

export ANTHROPIC_API_KEY="<Claude API key>"
export ANTHROPIC_MODEL="claude-sonnet-4-6"

CORE_URL=memory \
PROVIDER=phone \
WEBHOOK_SECRET=dev-secret \
npm start
```

브라우저에서 엽니다.

```text
http://localhost:3001/demo
```

입력값 예시:

```text
Sender phone: +821012345678
SMS body: A구역 12열 34번 콜라 두개랑 물 하나
Webhook secret: dev-secret
```

#### 3. 가게 대시보드까지 보는 전체 데모

터미널을 3개 열어 각각 실행합니다.

터미널 1: Task 2 Core 서버

```bash
cd "/Users/xxoenxx/Documents/Codex/2026-07-11/new-chat/Seatdrop"
npm run dev:core
```

터미널 2: Task 1 Ingestion 서버

```bash
cd "/Users/xxoenxx/Documents/Codex/2026-07-11/new-chat/Seatdrop"

export ANTHROPIC_API_KEY="<Claude API key>"
export ANTHROPIC_MODEL="claude-sonnet-4-6"

CORE_URL=http://localhost:4000 \
PROVIDER=phone \
WEBHOOK_SECRET=dev-secret \
npm start
```

터미널 3: Vendor Dashboard

```bash
cd "/Users/xxoenxx/Documents/Codex/2026-07-11/new-chat/Seatdrop"

VITE_CORE_URL=http://localhost:4000 \
VITE_STORE_ID=vendor_a \
VITE_USE_MOCKS=false \
npm run dev:dashboard
```

브라우저에서 가게 화면을 엽니다.

```text
http://localhost:3003
```

화면 상단에 `CORE LIVE`와 `실시간 연결됨`이 보여야 합니다.

#### 4. 서버가 SMS를 받았다고 가정하고 주문 넣기

새 터미널에서 실행합니다.

```bash
curl -X POST http://localhost:3001/webhooks/sms \
  -H 'content-type: application/json' \
  -H 'x-seatdrop-secret: dev-secret' \
  -d '{"from":"+821012345678","text":"A구역 12열 34번 콜라 두개랑 물 하나"}'
```

성공하면 `http://localhost:3003`의 `신규 주문` 칸에 새 주문이 실시간으로 표시됩니다. `vendor_a` 대시보드에서 보려면 같은 가게 메뉴끼리 주문해야 합니다. 예를 들어 `콜라`와 `물`은 `vendor_a` 주문이고, `사모사`는 다른 가게 주문입니다.

#### 5. Render에 호스팅해서 보기

Render에서 새 Web Service를 만들고 GitHub repo `NmDongQ/Seatdrop`를 연결합니다.

```text
Branch: agent/hosted-demo-test
Build Command: npm install
Start Command: npm start
```

Environment Variables:

```text
CORE_URL=memory
PROVIDER=phone
ANTHROPIC_MODEL=claude-sonnet-4-6
WEBHOOK_SECRET=dev-secret
ANTHROPIC_API_KEY=<Claude API key>
```

배포가 끝나면 아래 주소로 접속합니다.

```text
https://<render-service-name>.onrender.com/demo
```

Render의 `CORE_URL=memory` 모드는 발표용 빠른 데모입니다. 실제 가게 대시보드와 장기 저장까지 보려면 Task 2 Core도 별도 서비스로 배포하고 `CORE_URL`을 그 Core 주소로 바꿔야 합니다.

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
