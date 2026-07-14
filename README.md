# Seatdrop

Seatdrop은 경기장 관람객이 줄을 서지 않고 식음료를 주문하고, 운영자가 좌석 블록 단위로 전달할 수 있게 하는 주문 시스템입니다.

QR 웹 주문을 기본 채널로 사용하고 SMS 주문을 네트워크 취약 상황의 fallback으로 유지합니다.

## 주문 흐름

```text
블록 QR → 고객 주문 웹 → Core API → 매장별 주문 라우팅 → 실시간 대시보드
SMS     → Ingestion/LLM ────────┘
```

## 구성

| 경로 | 역할 | 기본 포트 |
|---|---|---:|
| `apps/order-web` | 고객 QR/PWA 주문 화면 | `3004` |
| `apps/ingestion` | SMS 수신, 검증, Claude parser | `3001` |
| `apps/core` | 메뉴, 주문 저장, 상태 전이, SSE | `4000` |
| `apps/dashboard` | 매장 운영 대시보드 | `3003` |
| `packages/shared` | 서비스 간 TypeScript 계약 | - |

## QR 휴대폰 데모

Mac과 휴대폰을 같은 Wi-Fi에 연결합니다. 처음 한 번만 설치합니다.

```bash
npm install
```

### 1. Core 실행

터미널 1:

```bash
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1)
CORS_ORIGINS="http://${LAN_IP}:3004,http://localhost:3004,http://localhost:3003" \
npm run dev:core
```

### 2. 고객 주문 화면 빌드 및 실행

개발 서버보다 휴대폰 로딩이 빠른 production preview를 사용합니다.

터미널 2:

```bash
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1)
VITE_CORE_URL="http://${LAN_IP}:4000" \
VITE_PUBLIC_ORDER_URL="http://${LAN_IP}:3004" \
npm run build:order-web

npm run preview:order-web
```

### 3. 매장 대시보드 실행

터미널 3:

```bash
VITE_CORE_URL=http://localhost:4000 \
VITE_STORE_ID=vendor_a \
VITE_USE_MOCKS=false \
npm run dev:dashboard
```

### 4. QR 열기

Mac의 LAN IP가 `192.168.0.20`이고 A 블록을 테스트한다면:

```text
QR 포스터  http://192.168.0.20:3004/?poster=1&block=A
직접 주문  http://192.168.0.20:3004/?block=A
대시보드  http://localhost:3003
```

`localhost`가 들어간 QR은 휴대폰에서 열리지 않습니다. 블록마다 QR 하나를 만들고 같은 블록 안에는 동일한 QR을 반복 부착합니다.

## 주요 명령

| 명령 | 용도 |
|---|---|
| `npm run dev:core` | Core 개발 서버 |
| `npm run dev:order-web` | QR 주문 개발 서버 |
| `npm run preview:order-web` | 빌드된 QR 주문 화면의 빠른 로컬 호스팅 |
| `npm run dev:ingestion` | SMS ingestion 서버 |
| `npm run dev:dashboard` | 매장 대시보드 |
| `npm run typecheck` | 전체 TypeScript 검사 |
| `npm run test:core` | Core API 테스트 |
| `npm run test:ingestion` | SMS parser 샘플 테스트 |
| `npm run test:load` | Core 주문 부하 테스트 |

## 서비스 문서

- [QR 주문 서비스](docs/services/qr-ordering.md)
- [SMS Ingestion](docs/services/sms-ingestion.md)
- [Core API](docs/services/core.md)
- [매장 대시보드](docs/services/vendor-dashboard.md)
- [서비스 문서 관리 규칙](docs/services/README.md)

각 기능 브랜치는 루트 README에 세부 내용을 누적하지 않고 자신이 소유한 `docs/services/<service>.md`를 갱신합니다.

## 현재 범위

이 저장소는 경기장 데모와 아키텍처 검증용 프로토타입입니다. UPI는 실제 결제가 아니며, 로컬 SQLite와 단일 프로세스 구성은 운영 배포 전에 PostgreSQL, Redis, queue, 관리형 인도 리전 인프라로 교체해야 합니다.
