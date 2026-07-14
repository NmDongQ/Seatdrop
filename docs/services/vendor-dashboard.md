# Vendor Dashboard Service Detail

## 목적

`apps/dashboard`는 매장 직원이 실시간 주문을 접수하고 준비 상태를 변경하는 운영 화면입니다.

## 화면 흐름

```text
신규 주문 → 접수 → 준비 시작 → 준비 완료 → 전달 완료
      └────────────────────────────→ 주문 거절
```

주문은 매장 `store_id`로 분리됩니다. QR 블록 배송은 `A 블록 · 앞쪽`, 기존 SMS 좌석 주문은 `A구역 · 12열 · 34번`처럼 표시합니다.

## 실행

### Mock 모드

```bash
npm install
cp apps/dashboard/.env.example apps/dashboard/.env.local
npm run dev:dashboard
```

`http://localhost:3003`을 엽니다. Mock 모드는 주문 생성과 상태 변경 이벤트를 주기적으로 발생시킵니다. 브라우저 정책상 소리 알림은 직원이 버튼을 한 번 눌러 활성화해야 합니다.

### 실제 Core 연결

```bash
VITE_CORE_URL=http://localhost:4000 \
VITE_STORE_ID=vendor_a \
VITE_USE_MOCKS=false \
npm run dev:dashboard
```

## 데이터 연결

모든 I/O는 `apps/dashboard/src/api.ts`에 격리돼 있습니다.

- 초기 `GET /api/orders`
- `EventSource` 기반 `/api/stream`
- 재연결 후 REST reconciliation
- `PATCH /api/orders/:id/status`
- 상태 변경 충돌 처리

cross-origin Core는 REST, PATCH preflight, SSE에 대해 dashboard origin을 허용해야 합니다.

## 피크타임 UI

- 활성 lane별 최대 60개 주문만 DOM에 렌더링합니다.
- 완료/거절 history는 별도 제한을 둡니다.
- 나머지는 backlog count로 표시합니다.
- 신규 주문은 시각 강조와 선택적 소리 알림을 사용합니다.
- 5분과 10분 경과 주문은 단계적으로 강조합니다.

운영 규모에서는 Core 조회 API에 cursor pagination을 추가하고, 매장/상태별 server-side filtering을 적용해야 합니다.

## 운영 전 보완

- 직원 로그인과 역할 기반 권한
- 기기와 매장 assignment
- optimistic concurrency version
- 여러 태블릿 간 상태 충돌 UX
- 주문 검색, 품절 처리, runner assignment
- reconnect/stream lag 표시와 경보
- 키보드·터치 접근성 현장 검증
- 대형 주문량에서 virtualized list 적용

## 검증

```bash
npm run typecheck
npm run build:dashboard
```

실제 검증에서는 Core에 주문을 생성하고 대시보드가 새로고침 없이 주문을 표시하는지, 상태 변경이 다른 대시보드에도 반영되는지 확인합니다.
