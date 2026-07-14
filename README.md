# Seatdrop

Stadium SMS ordering system split into three independently developed tasks.

## Structure

```text
packages/shared/        Shared TypeScript contract for all tasks
apps/ingestion/         Task 1: QR landing, SMS webhook, Claude parsing, Core POST
apps/core/              Task 2: Core server, storage, SSE (to be merged)
apps/dashboard/         Task 3: Vendor dashboard
apps/order-web/         QR/PWA customer ordering prototype
```

Task 1 is implemented in `apps/ingestion` and only depends on the shared contract plus the Core REST API. Until Task 2 lands, run the local Core stub.

Task 3 is implemented in `apps/dashboard` as a responsive React/Vite operations board. It uses protocol-compatible mock orders until Task 2 Core is available.

## QR 주문 프로토타입

`agent/qr-ordering-prototype` 브랜치는 QR/PWA를 기본 주문 채널로 사용하고 기존 SMS ingestion을 fallback으로 유지하는 프로토타입입니다.

구현 범위:

- 좌석 블록별 공용 QR 포스터 생성 및 인쇄
- QR의 `block` 값으로 블록 자동입력, 고객이 블록 안의 앞쪽/중간/뒤쪽 선택
- 매장별 메뉴, 장바구니, 인도 휴대폰 번호 확인, 데모 결제 선택
- 앱 셸/메뉴/주문 초안 캐시와 오프라인 재접속
- 네트워크 재시도 시 중복 주문을 막는 `Idempotency-Key`
- 기존 Core 저장, 매장 라우팅, SSE 대시보드 실시간 반영
- 피크 상황에서 대시보드가 한 번에 그리는 주문을 열당 60건으로 제한하고 나머지는 backlog로 유지

현재 UPI 화면은 프로토타입이며 실제 결제는 발생하지 않습니다. 운영 전에는 인도 PSP의 UPI Intent/Collect와 결제 webhook을 Core 주문 상태에 연결해야 합니다.

### 로컬 실행

처음 한 번 의존성을 설치합니다.

```bash
cd "/Users/xxoenxx/Documents/Codex/2026-07-11/new-chat/Seatdrop"
npm install
```

터미널 1: Core 서버

```bash
CORS_ORIGINS=http://localhost:3003,http://localhost:3004 \
npm run dev:core
```

터미널 2: 고객 QR 주문 화면

```bash
VITE_CORE_URL=http://localhost:4000 \
npm run dev:order-web
```

터미널 3: 매장 대시보드

```bash
VITE_CORE_URL=http://localhost:4000 \
VITE_STORE_ID=vendor_a \
VITE_USE_MOCKS=false \
npm run dev:dashboard
```

블록별 공용 QR 포스터:

```text
http://localhost:3004/?poster=1&block=A
```

고객 주문 화면을 직접 열어 테스트:

```text
http://localhost:3004/?block=A
```

매장 화면:

```text
http://localhost:3003
```

QR 주문을 완료하면 해당 메뉴의 `store_id` 대시보드에 즉시 표시됩니다. 한 주문에는 현재 한 매장의 메뉴만 담을 수 있습니다.

한 경기장 전체에 QR 하나를 쓰면 고객이 블록을 잘못 입력할 가능성이 크고, 좌석마다 QR을 만들면 출력과 교체 관리가 과도합니다. 따라서 **좌석 블록마다 QR 하나**를 만들고 해당 블록 안에는 같은 QR을 반복 부착하는 방식을 권장합니다. 고객은 스캔 후 앞쪽/중간/뒤쪽만 선택하며, 매장 대시보드에는 `A 블록 · 앞쪽`처럼 표시됩니다.

### 실제 휴대폰으로 QR 스캔

`localhost`는 QR을 스캔한 기기 자신을 뜻합니다. 따라서 Mac에서 만든 `http://localhost:3004` QR을 iPhone으로 스캔하면 iPhone 내부의 3004번 포트를 찾다가 `This site can't be reached`가 표시됩니다.

Mac과 휴대폰을 같은 Wi-Fi에 연결하고 `localhost` 대신 Mac의 LAN IP를 사용합니다. 먼저 Mac의 IP를 확인합니다.

```bash
ipconfig getifaddr en0
```

예를 들어 출력이 `192.168.0.20`이면 터미널 1에서 Core를 실행합니다.

```bash
CORS_ORIGINS=http://192.168.0.20:3004,http://localhost:3003 \
npm run dev:core
```

터미널 2에서 QR 주문 화면을 실행합니다.

```bash
VITE_CORE_URL=http://192.168.0.20:4000 \
VITE_PUBLIC_ORDER_URL=http://192.168.0.20:3004 \
npm run dev:order-web
```

터미널 3에서 매장 대시보드를 실행합니다.

```bash
VITE_CORE_URL=http://localhost:4000 \
VITE_STORE_ID=vendor_a \
VITE_USE_MOCKS=false \
npm run dev:dashboard
```

Mac 브라우저에서 아래 포스터를 열고 iPhone 카메라로 스캔합니다. `A`만 실제 블록명으로 바꾸면 되며, 같은 블록에 붙이는 포스터는 모두 같은 QR을 사용합니다.

```text
http://192.168.0.20:3004/?poster=1&block=A
```

Mac의 방화벽이 연결 허용을 물으면 Node.js를 허용해야 합니다. 휴대폰에서 계속 열리지 않으면 두 기기가 같은 Wi-Fi인지, 게스트 Wi-Fi의 기기 간 통신 차단 기능이 켜져 있지 않은지 확인합니다.

### 검증과 부하 테스트

```bash
npm run typecheck
npm run build:order-web
npm run test:core
```

Core를 실행한 상태에서 로컬 주문 부하 테스트:

```bash
LOAD_ORDERS=500 \
LOAD_CONCURRENCY=40 \
CORE_URL=http://localhost:4000 \
npm run test:load
```

부하 스크립트는 성공/오류 수, 초당 처리량, p50/p95/p99 응답시간을 출력합니다. 이는 로컬 SQLite 프로토타입 수치이며 경기장 운영 용량 보증값이 아닙니다. 운영 환경은 PostgreSQL, Redis 기반 idempotency/rate limit, 관리형 queue, 인도 리전 배포로 교체해야 합니다.

### 주문 흐름

```text
블록 QR → 위치 선택 → Order PWA → Core POST /api/orders → SQLite/PostgreSQL
                              └────────────→ SSE → Vendor Dashboard

SMS fallback → Ingestion → deterministic parser/LLM fallback → Core
```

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
