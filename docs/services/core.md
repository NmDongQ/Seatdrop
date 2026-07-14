# Core API Service Detail

## 목적

`apps/core`는 모든 주문 채널이 공유하는 주문 system of record입니다. 메뉴 제공, 주문 검증, 매장 라우팅, 상태 전이, 실시간 이벤트를 담당합니다.

현재 구현은 Fastify와 Node SQLite를 사용하며 공유 계약은 `packages/shared/types.ts`에 있습니다.

## 실행

```bash
npm install
cp .env.example .env
npm run dev:core
```

기본 주소는 `http://localhost:4000`입니다.

## API

| Method | Path | 역할 |
|---|---|---|
| `GET` | `/health` | health check |
| `GET` | `/api/menu` | canonical menu |
| `POST` | `/api/orders` | 주문 생성과 매장 라우팅 |
| `GET` | `/api/orders?store_id=&status=` | 주문 조회 |
| `PATCH` | `/api/orders/:id/status` | 주문 상태 변경 |
| `GET` | `/api/stream?store_id=` | 매장별 SSE stream |
| `POST` | `/api/orders/seed` | 개발 주문 주입 |

주문 생성 시 `order_id`, `store_id`, `status`, `created_at`, `updated_at`은 Core가 소유합니다. 알 수 없는 메뉴와 여러 매장 메뉴가 섞인 주문은 자동 추측하지 않고 거절합니다.

## 상태 수명주기

```text
pending → accepted → preparing → ready → completed
   └────────────────────────────────────→ rejected
```

허용되지 않은 전이는 오류로 반환합니다. 대시보드는 최신 `updated_at`을 기준으로 오래된 이벤트가 새 상태를 덮지 않게 합니다.

## 멱등성과 라우팅

- `Idempotency-Key`는 8~128자의 URL-safe 문자열입니다.
- 같은 key와 같은 payload는 기존 주문을 반환합니다.
- 같은 key를 다른 payload에 재사용하면 충돌을 반환합니다.
- 메뉴 catalog의 `store_id`로 주문을 라우팅합니다.
- QR 화면은 네트워크 재시도 동안 같은 key를 유지합니다.

## SSE

매장별 stream은 named event와 공유 envelope를 사용합니다.

```text
id: 1
event: order.created
data: {"event":"order.created","data":{...}}
```

`Last-Event-ID`를 사용해 보관된 이벤트를 재생하며, 연결이 끊긴 대시보드는 REST reconciliation 후 stream을 다시 연결합니다.

## 환경변수

| 변수 | 기본값 | 용도 |
|---|---|---|
| `PORT` | `4000` | API port |
| `HOST` | `0.0.0.0` | bind host |
| `DATABASE_URL` | `sqlite:./data/seatdrop.sqlite` | 저장소 |
| `ALLOW_SEED` | 개발 `true` | seed endpoint |
| `CORS_ORIGINS` | `*` | 허용 origin 목록 |
| `SSE_KEEP_ALIVE_MS` | `15000` | keep-alive 주기 |
| `SSE_HISTORY_SIZE` | `100` | replay event 수 |

## 운영 전환

SQLite는 단일 Mac 데모에만 사용합니다. 운영 환경에서는 다음이 필요합니다.

- 관리형 PostgreSQL Multi-AZ와 connection pool
- order/idempotency unique index
- transactional outbox와 managed queue
- Redis 기반 rate limit, short-lived cache, realtime fanout
- stateless API replica와 autoscaling
- venue/store partitioning
- schema migration과 point-in-time recovery
- API 인증, WAF, request size limit
- OpenTelemetry trace와 structured audit log

주문 DB commit과 queue publish 사이의 유실을 막기 위해 outbox row를 주문과 같은 transaction에 기록하고 worker가 queue에 전달하는 방식을 권장합니다.

## 검증

```bash
npm run typecheck
npm run test:core
npm run test:load
```

부하 테스트는 로컬 회귀 확인용입니다. 운영 capacity는 실제 인도 리전 네트워크, 예상 동시 사용자, 매장별 burst, 결제 provider를 포함해 별도로 검증합니다.
