# QR Ordering Service Detail

## 목적

`agent/qr-ordering-prototype` 브랜치의 QR/PWA 주문 채널을 설명합니다. 고객은 앱 설치 없이 블록 QR을 스캔하고 메뉴를 선택해 주문하며, 매장은 기존 Core와 대시보드에서 주문을 처리합니다.

SMS ingestion은 제거하지 않고 QR 사용이 불가능한 상황의 fallback으로 유지합니다.

## 운영 모델

QR은 경기장 전체 공용이나 좌석별이 아니라 **좌석 블록별 공용**으로 운영합니다.

- 블록마다 QR 하나를 생성합니다.
- 같은 블록의 입구, 통로, 좌석 뒷면에는 동일한 QR을 반복 부착합니다.
- QR은 `?block=A`처럼 블록만 전달합니다.
- 고객은 블록 안의 `앞쪽`, `중간`, `뒤쪽`을 선택합니다.
- QR로 전달된 블록 값은 주문 화면에서 잠겨 오입력을 줄입니다.
- 대시보드는 `A 블록 · 앞쪽`처럼 표시합니다.

경기장 전체 QR 하나는 블록 오입력과 현장 재배정 비용이 크고, 좌석별 QR은 출력·교체·좌석 데이터 관리 비용이 큽니다. 블록 배송 범위에는 블록별 공용 QR이 가장 단순합니다.

## 구성과 요청 경로

```text
QR poster
  └─ GET order-web:3004/?block=A
       ├─ GET core:4000/api/menu
       └─ POST core:4000/api/orders
              ├─ SQLite/PostgreSQL 저장
              ├─ 메뉴 store_id 기준 라우팅
              └─ SSE → dashboard:3003
```

| 구성요소 | 책임 |
|---|---|
| `apps/order-web/src/qr-poster.tsx` | 블록별 QR 생성과 인쇄 화면 |
| `apps/order-web/src/app.tsx` | 메뉴, 장바구니, 위치, 전화번호, 주문 제출 |
| `apps/order-web/src/api.ts` | Core REST 호출과 메뉴 cache |
| `apps/order-web/public/sw.js` | production 앱 셸과 정적 asset cache |
| `apps/core` | 주문 검증, 멱등성, 저장, 매장 라우팅 |
| `apps/dashboard` | 매장별 실시간 주문 처리 |

QR 주문은 이미 구조화된 메뉴를 선택하므로 LLM을 호출하지 않습니다. Claude 비용과 응답 지연은 SMS ingestion 경로에만 발생합니다.

## 주문 위치 계약

공유 `SeatInfo`를 변경하지 않고 블록 배송을 다음처럼 표현합니다.

```json
{
  "raw": "Block A · Front",
  "section": "A",
  "row": "front",
  "seat_no": null
}
```

`row`는 `front`, `middle`, `rear` 중 하나입니다. 기존 SMS의 정확한 `section/row/seat_no` 주문도 Core와 대시보드에서 계속 지원합니다.

## 빠른 휴대폰 데모

### 사전 조건

- Mac과 휴대폰이 같은 Wi-Fi에 연결돼 있어야 합니다.
- 게스트 Wi-Fi의 client isolation이 꺼져 있어야 합니다.
- macOS 방화벽에서 Node.js 연결을 허용해야 합니다.
- `localhost` QR을 휴대폰에서 사용하면 안 됩니다.

현재 LAN IP 확인:

```bash
ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1
```

### 터미널 1: Core

```bash
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1)
CORS_ORIGINS="http://${LAN_IP}:3004,http://localhost:3004,http://localhost:3003" \
npm run dev:core
```

### 터미널 2: production 주문 화면

Vite 개발 서버 대신 최적화된 bundle을 미리 빌드하면 휴대폰 첫 로딩이 더 빠릅니다. Vite 환경변수는 build 시점에 주입되므로 LAN IP가 바뀌면 다시 빌드합니다.

```bash
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1)
VITE_CORE_URL="http://${LAN_IP}:4000" \
VITE_PUBLIC_ORDER_URL="http://${LAN_IP}:3004" \
npm run build:order-web

npm run preview:order-web
```

개발 중 HMR이 필요할 때만 다음을 사용합니다.

```bash
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1)
VITE_CORE_URL="http://${LAN_IP}:4000" \
VITE_PUBLIC_ORDER_URL="http://${LAN_IP}:3004" \
npm run dev:order-web
```

### 터미널 3: 실제 Core 대시보드

```bash
VITE_CORE_URL=http://localhost:4000 \
VITE_STORE_ID=vendor_a \
VITE_USE_MOCKS=false \
npm run dev:dashboard
```

### URL

`<LAN_IP>`를 실제 값으로 바꿉니다.

```text
http://<LAN_IP>:3004/?poster=1&block=A
http://<LAN_IP>:3004/?block=A
http://localhost:3003
```

## 고객 기능

- 매장별 canonical menu
- 한 주문에 한 매장만 선택하는 cart 제한
- 블록 자동입력 및 앞/중간/뒤 선택
- 인도 `+91` 휴대폰 번호 검증
- UPI demo 또는 현장 결제 선택
- 주문 초안과 메뉴 local cache
- 재시도 시 `Idempotency-Key` 재사용
- 주문 성공 영수증과 주문번호
- 오프라인 표시 및 재접속 후 재시도

현재 UPI 화면은 결제 시뮬레이션입니다. 실제 금액 승인이나 정산은 발생하지 않습니다.

## 피크타임 설계

프로토타입은 단일 Fastify 프로세스와 SQLite를 사용합니다. 운영 환경 권장 경로는 다음과 같습니다.

```text
CDN-hosted PWA
  → WAF/API Gateway
  → stateless Order API replicas
  → PostgreSQL transaction + outbox
  → managed queue
  → store worker / kitchen routing
  → Redis-backed realtime fanout
  → vendor dashboard
```

권장 구성:

| 영역 | 운영 선택 |
|---|---|
| 정적 웹 | CDN + object storage, 압축, immutable asset cache |
| API | 인도 리전의 stateless container autoscaling |
| 주문 DB | 관리형 PostgreSQL Multi-AZ |
| 중복 방지 | Redis 또는 DB unique constraint 기반 idempotency |
| 비동기 처리 | 관리형 queue와 dead-letter queue |
| 실시간 전달 | SSE gateway 또는 managed WebSocket fanout |
| 관측성 | OpenTelemetry, 구조화 로그, metric, trace, alert |
| 비밀정보 | cloud secret manager와 주기적 key rotation |

주문 생성 응답은 결제 검증과 DB commit까지만 동기 처리하고, 매장 알림·분석·메시징은 queue 뒤로 분리합니다. venue/store 단위 partition key를 사용하면 특정 매장 피크가 전체 경기장 주문을 막는 것을 줄일 수 있습니다.

대시보드는 열당 최대 60개 활성 주문만 DOM에 그리고 나머지는 backlog로 유지합니다. 운영 DB pagination과 매장별 cursor도 함께 적용해야 합니다.

## 운영 안전장치

- 주문 API의 idempotency key와 DB unique constraint
- 매장별 rate limit 및 venue capacity limit
- 메뉴 품절과 재고 reservation
- 결제 webhook signature 검증
- 주문 생성과 queue 발행 사이 transactional outbox
- queue retry, exponential backoff, dead-letter queue
- store별 주문 지연과 queue depth 경보
- 전화번호 masking과 보존 기간 제한
- 관리자 endpoint 인증과 역할 기반 권한

권장 초기 지표:

- 주문 API 성공률과 p50/p95/p99 latency
- 중복 차단 건수
- 매장별 pending/ready backlog
- 주문 접수부터 준비 완료까지 걸린 시간
- SSE 재연결률과 dashboard lag
- 결제 승인·실패·webhook 지연

## 검증

```bash
npm run typecheck
npm run build:order-web
npm run build:dashboard
npm run test:core
```

Core 실행 후 로컬 부하 테스트:

```bash
LOAD_ORDERS=500 \
LOAD_CONCURRENCY=40 \
CORE_URL=http://localhost:4000 \
npm run test:load
```

이 수치는 로컬 SQLite 프로토타입의 회귀 확인용이며 경기장 운영 용량 보증값이 아닙니다. 운영 전에는 목표 동시 사용자, 매장 수, 주문 burst를 반영한 인도 리전 staging 부하 테스트가 필요합니다.

## 문제 해결

### QR은 열리지만 `Menu unavailable`

- `http://<LAN_IP>:4000/health`를 휴대폰에서 엽니다.
- Core가 `0.0.0.0:4000`에서 실행 중인지 확인합니다.
- order-web을 올바른 `VITE_CORE_URL`로 다시 build합니다.
- Core의 `CORS_ORIGINS`에 `http://<LAN_IP>:3004`가 있는지 확인합니다.

### `EADDRINUSE`

```bash
lsof -nP -iTCP:4000 -sTCP:LISTEN
lsof -nP -iTCP:3004 -sTCP:LISTEN
kill <PID>
```

### 휴대폰에서 사이트 자체가 열리지 않음

- QR에 `localhost`가 들어갔는지 확인합니다.
- LAN IP가 Wi-Fi 재연결 후 바뀌지 않았는지 확인합니다.
- 두 기기가 같은 Wi-Fi인지 확인합니다.
- 게스트 Wi-Fi 격리와 macOS 방화벽을 확인합니다.

## 현재 제한

- 실제 UPI 결제 및 refund 없음
- 고객 인증과 주문 상태 push 알림 없음
- 메뉴/재고 관리자 화면 없음
- SQLite 단일 노드 저장소
- QR URL 서명과 venue/session 만료 없음
- production 인증, WAF, rate limit, queue 미적용
