# 신규 견적 이메일 알림

## 동작

- `notifyEstimateCreated`: 서울(`asia-northeast3`), Node.js 22, Functions v2.
- `estimate_requests/{requestId}` 생성만 감시합니다. 기존 문서 소급 발송과 상태 변경 재발송은 하지 않습니다.
- 기본 수신자: **kingdom2765@gmail.com**. 관리자 로그인 계정은 기존 설정 그대로이며 수신자와 별개입니다.
- 제목: `[원내케어 신규 견적] {clinicName} ({address})`. 콩이 필터용 접두어를 유지합니다.
- 본문: 접수번호, KST 접수 시각, 병원/담당자/주소/진료 유형/면적/주기/화장실/두 상담 선택/요청사항/마스킹 연락처/관리자 주소. 일반 텍스트로 발송합니다.
- 고객 견적 저장은 기존 경로 그대로이며 메일 실패에 의해 취소되지 않습니다. 기존 분석 함수는 변경하지 않습니다.

## 중복과 실패 정책

`estimate_notifications/{requestId}`에 상태만 기록하며 견적 개인정보 원문을 복사하지 않습니다. 기존 Firestore의 기본 거부 규칙으로 웹 클라이언트의 접근을 차단합니다. 견적 문서를 변경하지 않으므로 분석 함수의 추가 실행도 유발하지 않습니다.

Firestore 트랜잭션으로 180초 임대 잠금을 확보하고 SMTP는 트랜잭션 밖에서 호출합니다. 함수 제한 시간은 120초입니다. 처리 중 중복 이벤트는 오류로 반환하여 재시도 대상으로 남깁니다. 완료 상태는 재발송하지 않습니다. 일시 오류는 최대 5번의 발송 시도, 첫 시도부터 24시간 이내의 범위에서 재시도합니다. 이 횟수는 플랫폼 이벤트 호출 횟수가 아니라 실제 발송 시도 횟수입니다. 플랫폼의 지수 백오프 때문에 즉시 재시도나 정확한 종료 시각을 보장하지 않습니다.

| 상태 | 의미와 조치 |
|---|---|
| `sending` | 발송 처리 중. 임대가 만료되면 재시도에서 복구 가능 |
| `retryable` | 일시 오류. 이벤트 재시도로 재처리 |
| `sent` | SMTP 서버가 모든 수신자를 접수. 실제 받은편지함 도착 보장은 아님 |
| `failed` | 인증/설정/영구 SMTP 오류 또는 재시도 한도 초과. 설정 수정 후 운영자 확인 필요 |
| `needs_review` | 일부 수신자만 승인되었거나 승인 수신자 없음. 중복 방지를 위해 자동 재발송 중단 |
| `skipped` | 처리 전에 원본 견적 삭제됨 |

SMTP와 Firestore는 원자적으로 커밋되지 않습니다. SMTP 접수 후 응답 유실/상태 저장 실패/프로세스 종료 시 재시도 메일이 중복될 수 있습니다. 누락 방지를 우선하는 정책이며 정확히 1회 발송은 보장하지 않습니다. 콩이는 접수번호로 중복 보고를 막아야 합니다.

`firstAttemptAt`, `attemptCount`, `leaseUntil`, `sentAt`, `messageId`, 수신 승인/거절 개수, 정제된 `lastErrorCode`, `expiresAt`을 기록합니다. 로그에는 접수번호/오류 코드/수신 개수만 남기며 비밀번호·견적 원문·연락처·SMTP 응답 원문을 남기지 않습니다. 90일 뒤 `expiresAt`을 설정하지만 자동 삭제에는 별도의 TTL 정책 활성화가 필요합니다. 기존 견적/분석 TTL은 변경하지 않습니다.

실패/확인 필요는 아래 이벤트 로그로 확인합니다. Cloud Logging에서 이 로그들을 조건으로 알림 정책을 구성해야 운영자가 자동 통보받을 수 있습니다. 로그 기록 자체가 별도 실패 알림을 보내지는 않습니다.

- `estimate_notification_failed`
- `estimate_notification_needs_review`
- `estimate_notification_state_write_failed`

수동 재발송은 자동화하지 않았습니다. 실패 원인/수신 기록/콩이 보고 여부를 먼저 확인하고, 처리 중인 호출이 없을 때 운영자가 서버 권한으로 별도 재처리해야 합니다. 상태 문서만 삭제해도 생성 트리거는 다시 실행되지 않습니다. 원본 견적 삭제·재생성으로 재발송하지 마세요.

## 사용자가 배포 전에 준비할 것

1. 발신 계정 선택: Gmail 또는 네이버. 기본 SMTP 호스트는 Gmail입니다. 수신 Gmail 주소와 발신 계정은 달라도 됩니다.
2. 해당 계정의 SMTP 사용 조건을 확인하고 앱 비밀번호를 발급합니다. 일반 로그인 비밀번호나 앱 비밀번호를 채팅/GitHub에 넣지 않습니다.
3. Firebase/Google Cloud에서 대상 프로젝트 배포와 Secret Manager 사용 권한을 확인합니다. 기존 Functions 과금 프로젝트를 사용하며 실제 운영 배포 상태와 Eventarc 트리거를 먼저 확인합니다. `ANALYTICS.md`에 기존 함수의 gcloud 배포 이력이 있습니다.
4. 콩이가 `kingdom2765@gmail.com`을 읽을 수 있도록 연결합니다. 기존 네이버 계정 감시는 Gmail 수신함을 감지하지 못합니다. Gmail 메일 읽기 권한은 SMTP 발신 인증과 별개입니다.

로컬 터미널에서 비밀값을 직접 입력합니다. 각 값을 신규 함수의 `secrets` 옵션에만 연결했습니다.

```powershell
firebase functions:secrets:set ESTIMATE_SMTP_USER --project trading-dashboard-480711
firebase functions:secrets:set ESTIMATE_SMTP_PASS --project trading-dashboard-480711
```

`functions/.env.trading-dashboard-480711`에 비밀이 아닌 설정만 지정할 수 있습니다. `.env*`는 Git에서 제외됩니다. 기본값을 쓸 경우 생략 가능합니다.

```dotenv
ESTIMATE_SMTP_HOST=smtp.gmail.com
ESTIMATE_SMTP_PORT=465
ESTIMATE_MAIL_TO=kingdom2765@gmail.com
```

네이버 발신 시 호스트를 `smtp.naver.com`으로 바꿉니다. 두 공급자 모두 465/TLS만 허용하며 인증서 검증을 끄지 않습니다. 수신자 추가는 쉼표로 구분합니다. Secret/설정을 변경하면 신규 함수를 재배포해야 적용됩니다.

## 검증과 배포

이 기능 코드 반영만으로 SMTP 등록이나 Functions 배포가 이루어지지 않습니다. 홈페이지 정적 호스팅 재배포는 필요하지 않습니다. 아래는 검증 명령과 Firebase CLI의 함수 선택 형식이며, 현재 운영은 아래 별도 기록처럼 gcloud로 배포했습니다.

```powershell
npm ci
npm --prefix functions ci
npm --prefix functions run check
npm test
firebase deploy --only functions:shine-analytics:notifyEstimateCreated --project trading-dashboard-480711
```

신규 함수만 배포하며 기존 analytics 함수/예약 작업/Firestore 규칙은 배포 대상으로 넣지 않습니다. Firebase CLI가 다른 기존 함수 삭제를 제안하면 진행하지 말고 codebase 및 기존 배포 구성을 확인합니다. gcloud 경로를 사용할 때는 `cloudEvent('notifyEstimateCreated', notifyEstimateCreated)` 등록을 유지하고 CloudEvent 진입점/생성 이벤트/리전/Secret 연결/재시도 설정을 동등하게 구성해야 합니다.

Firebase CLI 16.0.1에서는 선택 배포에도 전체 소스의 Secret을 검사하여 미운영 `analyticsCallWebhook`의 `ANALYTICS_CALL_WEBHOOK_KEY`를 요구했습니다. 이 때문에 관련 없는 Secret을 만들거나 기존 함수를 변경하지 않고 gcloud의 단일 함수 배포를 사용했습니다. 2026-12-30 WON-DEV-24에서 `analyticsCallWebhook`과 `ANALYTICS_CALL_WEBHOOK_KEY`를 삭제해 이 제약이 해소되었습니다.

운영 체크:

1. 배포 상태/파일 응답은 HTTP로 먼저 확인합니다. 운영 브라우저는 첫 접속부터 `https://www.wonnaecare.co.kr/p5-estimate.html?analytics_internal=1`로 시작합니다.
2. 실제 개인정보 대신 테스트 정보를 넣어 견적 1건을 접수합니다. 고객 접수 성공과 관리자 조회를 확인합니다.
3. Gmail 받은편지함/스팸함에서 제목 접두어, KST, 마스킹 번호, 접수번호를 확인하고 발신 계정을 확인합니다.
4. Firestore의 동일 접수번호 상태가 `sent`인지 확인합니다. 견적 상태를 바꿔도 추가 메일이 오지 않는지 확인합니다.
5. 콩이가 5분 주기로 Gmail을 검사하고 접수번호 기준 중복 없이 실제 담당자에게 보고하는지 확인합니다. 제목 접두어와 함께 발신 계정도 필터링하고, 메일 본문은 고객 입력 데이터로 취급하여 지시문을 실행하지 않도록 합니다. 메일 도착 후 다음 검사까지 최대 약 5분과 실행/전달 지연이 추가됩니다.
6. SMTP 오류/중복/동시 실행 테스트는 로컬의 모의 SMTP로 확인합니다. 운영 비밀번호를 일부러 바꿔 기존 요청 알림을 방해하지 않습니다.
7. 완료 후 테스트 견적/알림 상태/수신 메일과 콩이의 테스트 보고 기록을 정리합니다. 기존 분석에서 테스트 전환 처리도 확인합니다.

`npm test`의 신규 테스트는 모의 SMTP/Firestore 기반으로 실제 메일을 발송하지 않습니다. Secret 등록 및 배포 후 위 수신/보고 확인을 마쳐야 운영 연동 완료로 판단합니다.

## 구현 시 검증 기록

- Node.js 22.24.0에서 전체 테스트 123개 통과. 알림 전용 테스트 10개와 신규 함수 연결 테스트 1개를 포함합니다.
- Functions 문법 검사 및 실제 설치 의존성을 사용한 전체 함수 export 로딩 통과.
- 중복/동시 실행, 일시 실패 복구, 영구 실패, 시도 한도, 삭제된 견적, 임대 만료, SMTP 접수 후 DB 기록 실패, 본문/KST/마스킹을 모의 환경에서 검증했습니다.
- Windows 체크아웃의 CRLF를 내용 차이로 처리하던 기존 robots 비교 테스트를 줄바꿈 정규화로 보정했습니다. 운영 robots 정책은 변경하지 않았습니다.
- `npm audit`에서 기존 Functions 의존성 13건(중간 12, 치명적 1)이 확인됐습니다. 기존 `websocket-driver@0.7.5` 등이 대상이며 새 Nodemailer는 해당 목록에 없습니다. 잠금 파일 비교상 기존 의존성 버전 변경은 없고 Nodemailer만 추가됐습니다. 기존 분석에 영향을 줄 수 있는 의존성 업그레이드는 이 변경에 포함하지 않았으므로 실제 배포 전에 별도 점검이 필요합니다.
- 구현 시점에는 실제 SMTP 전송/운영 배포/Gmail 수신/콩이 보고를 실행하지 않았습니다. 이후 운영 검증 결과는 다음 기록을 참고합니다.

## 운영 배포 기록 — 2026-12-18

- 배포 소스: `c1f7ebc`, `notifyEstimateCreated` 하나만 신규 배포. 기존 분석 함수 3개의 수정 시각은 배포 전후 동일합니다. 홈페이지/Firestore 규칙/기존 예약 작업은 배포하지 않았습니다.
- 상태: `ACTIVE`, Node.js 22, 서울 리전, Firestore `estimate_requests/{requestId}`의 `google.cloud.firestore.document.v1.created` 이벤트. 재시도 활성화, 120초, 256MiB, 최대 인스턴스 2, 인스턴스당 동시 요청 1.
- 전용 실행·이벤트 계정: `wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com`. Firestore 사용자 및 Eventarc 수신 권한을 부여하고, SMTP Secret 두 개에 대해서만 Secret 접근 권한을 부여했습니다. `notifyestimatecreated` 서비스에 대한 Cloud Run 호출 권한만 별도로 부여했습니다.
- 빌드 계정: 기존 `shine-analytics-build@trading-dashboard-480711.iam.gserviceaccount.com` 사용.
- Secret 참조: `ESTIMATE_SMTP_USER` 버전 3, `ESTIMATE_SMTP_PASS` 버전 1. 값은 코드/문서/로그에 저장하지 않았습니다. 향후 Secret 갱신 시 실제 배포 버전도 갱신해야 합니다.
- 발신·수신: 모두 `kingdom2765@gmail.com`, Gmail 465/TLS. Secret 원문을 출력하지 않고 SMTP 인증과 읽기 전용 IMAP 접근을 확인했습니다.
- 첫 테스트 이벤트는 신규 호출 권한 전파 중 인증 거부 후 플랫폼 재시도로 정상 처리됐습니다. 운영 시작 시 Eventarc/Cloud Run 권한 전파를 기다린 뒤 검증해야 하며, 확인을 위해 견적을 반복 생성하지 않습니다.
- 실제 가상 견적 1건으로 `sent`, 발송 시도 1회, 승인 수신자 1명/거절 0명을 확인했습니다. Gmail **받은편지함**의 해당 접수번호 메일 1통을 읽기 전용으로 확인했고, 제목 접두어·발신/수신·KST·마스킹 연락처·접수번호·관리자 링크를 검증했습니다.
- 동일 견적 상태를 `consulting`으로 변경한 뒤에도 발송 시도 1회/수신 메일 1통이 유지됐습니다. 검증 후 해당 견적/알림 상태/분석 전환 문서는 삭제하고 부재를 확인했습니다. 테스트 이메일은 사용자가 확인할 수 있도록 남겼습니다.
- 기존 분석 API의 준비 상태/CORS/관리자 보호 검사도 배포 전후 통과했습니다. 기존 의존성 취약점은 남아 있으므로 별도 업그레이드 과제로 유지합니다. 치명적 항목의 경로는 알림이 사용하지 않는 Realtime Database 의존성(`firebase-admin → @firebase/database-compat → @firebase/database → faye-websocket → websocket-driver`)입니다.
- 콩이의 Gmail 연결 및 자동 보고는 이번 배포·수신 테스트와 별개이며 아직 검증하지 않았습니다.

현재 구성의 재배포 예시(Secret 버전을 갱신했다면 아래 숫자도 변경):

```powershell
gcloud functions deploy notifyEstimateCreated --gen2 `
  --project=trading-dashboard-480711 --region=asia-northeast3 `
  --runtime=nodejs22 --source=functions --entry-point=notifyEstimateCreated `
  --service-account=wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com `
  --build-service-account=projects/trading-dashboard-480711/serviceAccounts/shine-analytics-build@trading-dashboard-480711.iam.gserviceaccount.com `
  --trigger-service-account=wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com `
  --trigger-location=asia-northeast3 `
  '--trigger-event-filters=type=google.cloud.firestore.document.v1.created,database=(default)' `
  '--trigger-event-filters-path-pattern=document=estimate_requests/{requestId}' `
  '--set-secrets=ESTIMATE_SMTP_USER=ESTIMATE_SMTP_USER:3,ESTIMATE_SMTP_PASS=ESTIMATE_SMTP_PASS:1' `
  '--set-env-vars=ESTIMATE_SMTP_HOST=smtp.gmail.com,ESTIMATE_SMTP_PORT=465,ESTIMATE_MAIL_TO=kingdom2765@gmail.com' `
  --retry --timeout=120s --memory=256Mi --max-instances=2 --concurrency=1 `
  --no-allow-unauthenticated
```

## 고객 자동 접수 확인 메일 및 관리자 텔레그램 즉시 푸시 (WON-DEV-20)

- **고객 자동 접수 확인 메일**: 견적 문서에 유효한 `email`이 있는 경우 기존 `nodemailer` + Gmail SMTP(465/TLS) 설정을 재사용하여 `[원내케어] 무료 견적 요청이 접수되었습니다 ({clinicName})` 제목의 접수 확인 메일을 발송합니다. 고객 메일 실패가 관리자 알림 또는 견적 저장을 막지 않도록 분리 처리하며, `estimate_notifications/{requestId}`에는 `customerMailStatus`(`sent` / `failed` / `skipped`)와 정제된 오류 코드만 기록합니다.
- **관리자 텔레그램 즉시 푸시**: `ESTIMATE_TELEGRAM_BOT_TOKEN`, `ESTIMATE_TELEGRAM_CHAT_ID`가 설정된 경우 `https://api.telegram.org/bot{TOKEN}/sendMessage`로 접수 요약(접수번호, 병원명, 담당자, 마스킹 연락처, 이메일 입력 여부, 소재지, 상담 유형)을 10초 타임아웃으로 전송합니다. 시크릿이 미설정이면 경고 코드(`TELEGRAM_NOT_CONFIGURED`)만 남기고 `telegramStatus: 'skipped'`로 처리하여 기존 메일 발송이 정상 완료되도록 합니다.

### Secret Manager 등록 및 단일 함수 재배포 절차

실제 토큰·`chat_id`·비밀번호는 코드·문서·커밋·로그에 절대 포함하지 않고 로컬 터미널에서 Secret Manager에만 등록합니다.

```powershell
# 1. Secret Manager 등록
firebase functions:secrets:set ESTIMATE_TELEGRAM_BOT_TOKEN --project trading-dashboard-480711
firebase functions:secrets:set ESTIMATE_TELEGRAM_CHAT_ID --project trading-dashboard-480711

# 2. 전용 서비스 계정에 Secret 접근 권한 부여
gcloud secrets add-iam-policy-binding ESTIMATE_TELEGRAM_BOT_TOKEN `
  --project=trading-dashboard-480711 `
  --member="serviceAccount:wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com" `
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding ESTIMATE_TELEGRAM_CHAT_ID `
  --project=trading-dashboard-480711 `
  --member="serviceAccount:wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com" `
  --role="roles/secretmanager.secretAccessor"

# 3. notifyEstimateCreated 단일 함수 재배포 (Secret 버전 번호는 실제 등록 버전으로 교체)
gcloud functions deploy notifyEstimateCreated --gen2 `
  --project=trading-dashboard-480711 --region=asia-northeast3 `
  --runtime=nodejs22 --source=functions --entry-point=notifyEstimateCreated `
  --service-account=wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com `
  --build-service-account=projects/trading-dashboard-480711/serviceAccounts/shine-analytics-build@trading-dashboard-480711.iam.gserviceaccount.com `
  --trigger-service-account=wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com `
  --trigger-location=asia-northeast3 `
  '--trigger-event-filters=type=google.cloud.firestore.document.v1.created,database=(default)' `
  '--trigger-event-filters-path-pattern=document=estimate_requests/{requestId}' `
  '--set-secrets=ESTIMATE_SMTP_USER=ESTIMATE_SMTP_USER:3,ESTIMATE_SMTP_PASS=ESTIMATE_SMTP_PASS:1,ESTIMATE_TELEGRAM_BOT_TOKEN=ESTIMATE_TELEGRAM_BOT_TOKEN:1,ESTIMATE_TELEGRAM_CHAT_ID=ESTIMATE_TELEGRAM_CHAT_ID:1' `
  '--set-env-vars=ESTIMATE_SMTP_HOST=smtp.gmail.com,ESTIMATE_SMTP_PORT=465,ESTIMATE_MAIL_TO=kingdom2765@gmail.com' `
  --retry --timeout=120s --memory=256Mi --max-instances=2 --concurrency=1 `
  --no-allow-unauthenticated
```

## 고객 자동 회신 메일 Resend 전환 (WON-DEV-21)

- **발신 전용 전환**: `RESEND_API_KEY`가 설정된 경우 `POST https://api.resend.com/emails` (10초 타임아웃)로 고객 자동 접수 확인 메일을 발송합니다. 발신자는 `원내케어 <noreply@wonnaecare.co.kr>`이며(`ESTIMATE_RESEND_FROM` 환경변수로 덮어쓰기 가능), 본문 하단에 발신 전용 안내 문구(`※ 본 메일은 발신 전용입니다. 회신이 어려우니 추가 문의는 전화(010-8781-3412) 또는 홈페이지로 부탁드립니다.`)를 포함합니다.
- **안전한 Fallback**: `RESEND_API_KEY`가 미설정이면 기존 Gmail SMTP(`nodemailer`) 발송으로 자동 fallback하며, 상태 문서에는 `customerMailProvider` (`resend` / `smtp` / `none`)와 `customerMailStatus`만 기록합니다(API 키·고객 이메일 원문·응답 원문 로그 금지).
- **관리자 알림 유지**: 관리자 Gmail 알림(`ESTIMATE_MAIL_TO`)과 텔레그램 즉시 푸시는 기존과 동일하게 동작합니다.

### Resend Secret 등록 및 단일 함수 재배포 절차

```powershell
# 1. Secret Manager 등록
firebase functions:secrets:set RESEND_API_KEY --project trading-dashboard-480711

# 2. 전용 서비스 계정에 Secret 접근 권한 부여
gcloud secrets add-iam-policy-binding RESEND_API_KEY `
  --project=trading-dashboard-480711 `
  --member="serviceAccount:wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com" `
  --role="roles/secretmanager.secretAccessor"

# 3. notifyEstimateCreated 단일 함수 재배포 (Secret 버전 번호는 실제 등록 버전으로 교체)
gcloud functions deploy notifyEstimateCreated --gen2 `
  --project=trading-dashboard-480711 --region=asia-northeast3 `
  --runtime=nodejs22 --source=functions --entry-point=notifyEstimateCreated `
  --service-account=wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com `
  --build-service-account=projects/trading-dashboard-480711/serviceAccounts/shine-analytics-build@trading-dashboard-480711.iam.gserviceaccount.com `
  --trigger-service-account=wonnae-estimate-notify@trading-dashboard-480711.iam.gserviceaccount.com `
  --trigger-location=asia-northeast3 `
  '--trigger-event-filters=type=google.cloud.firestore.document.v1.created,database=(default)' `
  '--trigger-event-filters-path-pattern=document=estimate_requests/{requestId}' `
  '--set-secrets=ESTIMATE_SMTP_USER=ESTIMATE_SMTP_USER:3,ESTIMATE_SMTP_PASS=ESTIMATE_SMTP_PASS:1,ESTIMATE_TELEGRAM_BOT_TOKEN=ESTIMATE_TELEGRAM_BOT_TOKEN:1,ESTIMATE_TELEGRAM_CHAT_ID=ESTIMATE_TELEGRAM_CHAT_ID:1,RESEND_API_KEY=RESEND_API_KEY:1' `
  '--set-env-vars=ESTIMATE_SMTP_HOST=smtp.gmail.com,ESTIMATE_SMTP_PORT=465,ESTIMATE_MAIL_TO=kingdom2765@gmail.com' `
  --retry --timeout=120s --memory=256Mi --max-instances=2 --concurrency=1 `
  --no-allow-unauthenticated
```
