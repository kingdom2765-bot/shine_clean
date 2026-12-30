# 원내케어 상담봇 (`chatbotReply`)

## 개요

- **제품명**: 원내케어 상담봇
- **구조**: 하이브리드 2단 구조
  1. **FAQ 고정 답변 (0원)**: 위젯에 내장된 12개(또는 확장 FAQ) 버튼은 브라우저에서 즉시 고정 답변을 표시하며 API 호출이 없습니다.
  2. **AI 자유 질문**: 버튼에 없는 자유 질문만 `chatbotReply` HTTP 함수(`POST`)를 통해 Gemini를 호출합니다.
- **모델**: `gemini-2.5-flash-lite` (`GEMINI_MODEL` 환경변수로 교체 가능)

## 필요한 Secret

Secret 값은 코드·문서·커밋에 절대 기록하지 않고 Google Cloud Secret Manager만 참조합니다.

- `GEMINI_API_KEY` (등록 완료, `798920529592-compute@developer.gserviceaccount.com` 접근 권한 부여)
- `ANALYTICS_HASH_KEY` (IP 일별 HMAC 해시용)
- `ESTIMATE_TELEGRAM_BOT_TOKEN` (선택: 미설정 시 텔레그램 알림만 건너뜀)
- `ESTIMATE_TELEGRAM_CHAT_ID` (선택: 미설정 시 텔레그램 알림만 건너뜀)

## 단일 함수 배포 명령

`WON-DEV-24`에서 미운영 `analyticsCallWebhook`·`ANALYTICS_CALL_WEBHOOK_KEY`를 삭제해 Firebase CLI의 단일 함수 배포 시 Secret 검사 중단 제약이 해소되었습니다.

```powershell
firebase deploy --only functions:shine-analytics:chatbotReply --project trading-dashboard-480711
```

## 제한·입출력·기록 정책

- **호출 제한** (`analytics_limits` 컬렉션에 해시 키로만 저장, 1일 TTL):
  - IP당 1분 최대 **10회**
  - IP당 하루 최대 **40회**
  - 사이트 전체 하루 최대 **500회**
  - 초과 시 AI를 호출하지 않고 `429`와 `/p5-estimate.html` 안내를 반환합니다.
- **입출력 상한**: 질문 최대 **300자**, 최근 대화 **4턴**, 출력 최대 **300토큰**, Gemini 호출 타임아웃 **10초**
- **기록**: 대화 원문은 DB나 로그에 저장하지 않습니다. FAQ 버튼 클릭은 알림이 없으며, AI 자유 질문만 전화번호·이메일을 마스킹(`maskPii`)해 텔레그램으로 전송합니다(알림 실패 시에도 사용자 응답은 정상 반환).

## 매뉴얼·FAQ·금지 패턴 수정 위치

- `functions/lib/chatbot-manual.js`: `FAQ_ITEMS`, `SYSTEM_PROMPT`, `guardReply` 금지 패턴 관리
- 영업배상책임보험 가입이 실제로 완료되면 `FAQ_ITEMS`의 8번(`insurance`) 답변과 `guardReply`의 보험 완료 차단 정규식을 함께 수정해야 합니다.

## 요청·응답 예시 (JSON)

요청 (`POST`):

```json
{
  "message": "강남 피부과 야간 청소도 가능한가요?",
  "history": [
    { "role": "user", "content": "가능 지역이 어디인가요?" },
    { "role": "assistant", "content": "서울과 경기 지역을 중심으로 서비스하고 있습니다." }
  ]
}
```

성공 응답 (`200`):

```json
{
  "reply": "네, 진료에 방해되지 않도록 야간·새벽 시간대 작업 협의가 가능합니다. 지역, 평수, 주 몇 회 정도를 알려주시겠어요?",
  "showEstimateCta": true,
  "fallback": false,
  "limited": false,
  "redirect": null
}
```

제한 초과 응답 (`429`):

```json
{
  "limited": true,
  "redirect": "/p5-estimate.html",
  "reply": "지금 상담 요청이 많습니다. 무료 견적 요청 페이지에서 바로 문의를 남겨주세요.",
  "showEstimateCta": true,
  "fallback": true
}
```

## 배포 후 확인 순서

1. `chatbotReply` HTTPS 엔드포인트 응답 상태 확인
2. 허용되지 않은 `Origin` 요청 시 `403` 반환 확인
3. 위젯 FAQ 버튼 클릭 시 서버 API 호출이 발생하지 않는지 네트워크 탭 확인
4. 자유 질문 5종 테스트: ① 일반 범위 질문 ② 평당 단가/금액 요구(차단·안내) ③ 영업배상책임보험(‘가입 진행 중’ 안내) ④ 레이저·의료장비(‘기기 본체·렌즈·조작부 비접촉, 주변 바닥·벽면 위주’) ⑤ 매뉴얼 외 질문(안전 폴백)
5. 텔레그램 알림에 전화번호·이메일이 마스킹되어 수신되는지 확인
