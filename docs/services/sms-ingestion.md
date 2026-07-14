# SMS Ingestion Service Detail

## 목적

`apps/ingestion`은 SMS 또는 데모 입력을 표준 주문 payload로 변환해 Core에 전달합니다. QR 주문이 기본 채널일 때도 데이터 연결이 불안정하거나 feature phone을 사용하는 관람객을 위한 fallback입니다.

## 처리 흐름

```text
SMS provider / Android automation / demo page
  → POST /webhooks/sms
  → provider payload normalization
  → Claude parser (API key가 있을 때)
  → deterministic fallback (키 없음 또는 Claude 실패)
  → order validation
  → POST Core /api/orders
```

Claude는 자유 형식 메시지를 구조화하는 기본 parser입니다. `ANTHROPIC_API_KEY`가 없거나 API가 실패하면 deterministic fallback parser를 사용하며, 불확실한 주문은 `needs_clarification=true`로 표시합니다.

## 로컬 데모

터미널 1:

```bash
npm install
npm run dev:core-stub
```

터미널 2:

```bash
CORE_URL=http://localhost:4000 \
SMS_INBOUND_NUMBER=+910000000000 \
PROVIDER=stub \
ANTHROPIC_API_KEY=your_key \
ANTHROPIC_MODEL=claude-sonnet-4-6 \
npm run dev:ingestion
```

Webhook 테스트:

```bash
curl -X POST http://localhost:3001/webhooks/sms \
  -H 'content-type: application/json' \
  -d '{"from":"+919876543210","text":"A구역 12열 34번 콜라 두개랑 사모사 1개"}'
```

Parser 샘플:

```bash
npm run test:ingestion
npm run test:validation
```

## Android SMS 수신 경로

```bash
CORE_URL=http://localhost:4000 \
PROVIDER=phone \
WEBHOOK_SECRET=dev-secret \
ANTHROPIC_API_KEY=your_key \
npm run dev:ingestion
```

로컬 서버를 공개합니다.

```bash
ngrok http 3001
```

Tasker 또는 Automate가 수신 SMS를 다음 형식으로 전달합니다.

```http
POST https://your-ngrok-host/webhooks/sms
x-seatdrop-secret: dev-secret
content-type: application/json
```

```json
{
  "from": "+919876543210",
  "text": "A block front coke two",
  "receivedAt": "2026-07-14T12:00:00.000Z"
}
```

## Hosted Demo

실제 SMS provider 없이 memory Core를 사용합니다.

```bash
CORE_URL=memory \
PROVIDER=phone \
WEBHOOK_SECRET=dev-secret \
ANTHROPIC_API_KEY=your_key \
npm start
```

```text
http://localhost:3001/demo
```

`render.yaml`에는 `seatdrop-ingestion-demo` 설정이 포함돼 있습니다. 운영 secret은 저장소에 커밋하지 않고 배포 플랫폼 환경변수에 저장합니다.

## 주요 환경변수

| 변수 | 기본값 | 용도 |
|---|---|---|
| `PORT` | `3001` | ingestion port |
| `CORE_URL` | `http://localhost:4000` | Core API 또는 `memory` |
| `PROVIDER` | `stub` | `stub`, `phone`, `twilio`, `msg91`, `gupshup` |
| `ANTHROPIC_API_KEY` | 없음 | Claude API key |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | parser model |
| `WEBHOOK_SECRET` | 없음 | inbound shared secret |
| `SMS_INBOUND_NUMBER` | `+910000000000` | SMS 안내 번호 |

## 운영 전 보완

- provider signature 검증과 IP allowlist
- inbound event id 기반 중복 제거
- queue로 parser와 Core 전달 분리
- LLM timeout, retry budget, circuit breaker
- prompt/version 기록과 parser 평가 dataset
- PII masking, encryption, retention policy
- clarification 메시지 발송 및 회신 상태 관리
- provider delivery report와 비용 지표
