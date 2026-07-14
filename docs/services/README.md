# Service Documentation

서비스별 상세 기술 및 운영 문서를 모으는 디렉터리입니다.

| 문서 | 소유 영역 |
|---|---|
| [`qr-ordering.md`](qr-ordering.md) | 고객 QR/PWA 주문 채널 |
| [`sms-ingestion.md`](sms-ingestion.md) | SMS 수신 및 LLM parser |
| [`core.md`](core.md) | 주문 Core API 및 저장소 |
| [`vendor-dashboard.md`](vendor-dashboard.md) | 매장 운영 화면 |

## 브랜치 규칙

1. 기능 브랜치는 자신이 변경한 서비스 문서를 함께 갱신합니다.
2. 루트 `README.md`에는 전체 개요, 최소 실행법, 문서 링크만 둡니다.
3. 상세 API, 환경변수, 장애 대응, 배포 및 운영 절차는 서비스 문서에 둡니다.
4. 새 서비스는 고유 파일을 추가합니다. 여러 브랜치가 동일한 상세 문서를 새로 만들지 않도록 합니다.
5. 브랜치를 병합할 때 구현과 문서가 일치하는지 확인합니다.
