# 현장 기록 운영·Codex 후기 작성

## 화면과 데이터

- 진입: 기존 관리 메뉴의 **현장 기록**, `/p9-field.html`.
- 기존 계정·인증을 그대로 사용하며 별도 계정이나 역할을 추가하지 않는다.
- 최초 저장 완료 시각을 서버에서 기록하고 한국 시간으로 표시한다. 날짜 입력란은 없다.
- 사진 1~20장, 업체, 짧은 메모를 저장한다. JPG·PNG·WebP, 장당 10MB 이하를 지원한다. HEIC는 JPG로 변환해야 한다.
- 사진은 원본 화질로 저장한다. 자동 압축·HEIC 변환·완전한 오프라인 복구는 아직 제공하지 않는다.
- 기존 거래처를 검색·선택하거나 임시 업체명을 직접 입력한다. 현장 등록으로 정식 거래처를 생성하지 않는다.
- 목록은 최신 30건씩 불러오며 검색·필터는 불러온 목록에 적용된다. 이전 자료는 더 불러오기로 조회한다.
- 휴지통은 기록의 비공개 보관 상태만 바꾼다. 사진 파일·후기 이력은 영구 삭제하지 않는다.
- 보관 이력 보존을 위해 제거한 기존 사진도 사진 문서로 남긴다. 기록당 최대 20개 사진 문서를 보관하므로 추가 작업은 새 기록으로 남긴다.

저장 위치:

| 위치 | 내용 |
| --- | --- |
| Firestore `field_records/{recordId}` | UUID, 업체, 메모, 최초·수정 시각, revision, saveToken, 휴지통, 후기 연결, 작성 작업 ID |
| `field_records/{recordId}/photos/{photoId}` | 사진 UUID, 저장소 경로, 형식·크기·SHA-256, 활성 여부, 반영 상태·후기 이력 |
| `field_review_jobs/{jobId}` | 선택한 기록·사진 ID, 작성·완료·중단 상태, 후기 연결 |
| `field_photo_usage/{sha256}` | 동일 파일의 중복 사용을 막기 위한 작성 잠금·반영 이력 |
| Storage `field-records/{recordId}/{photoId}` | 변경 불가 사진 원본 |

기록 상태는 사진 상태와 작성 작업 ID로 계산한다. `pending` 미반영, `writing` 작성 중, `partial` 일부 반영, `used` 반영 완료. 사용한 기록에 새 사진을 추가해도 기존 사진·후기 이력은 유지한다.

## 서버 적용

2026-12-18 운영 프로젝트에 `trading-dashboard-480711.firebasestorage.app` 버킷을 서울 `ASIA-NORTHEAST3` 리전에 생성하고, 현장 기록 DB·사진 저장 규칙과 운영·개발 origin의 사진 조회 CORS를 적용했다. 적용 전 규칙과 결과는 Git에서 제외한 `backups/firebase/field-backend-*/`에 보관한다.

`node scripts/deploy-field-backend.mjs`는 운영 규칙과 로컬 기준 비교·백업·컴파일 검증을 수행한다. `--apply`는 승인된 운영 배포에만 사용한다. 기존 설정과 다른 규칙이 발견되거나 동시 배포로 규칙이 바뀌면 덮어쓰지 않고 중단한다.

1. 사이트 파일은 기존 사이트 배포 절차로 반영한다. `npm run package:preview`로 배포 파일 포함 여부를 확인할 수 있다.
2. `npm run verify:field-rules`는 Google Rules API로 두 규칙 파일을 컴파일 검사한다. 배포는 하지 않는다.
3. 기존 규칙을 백업·검토한 뒤 `firestore.rules`와 `storage.rules`를 함께 적용해야 한다. `firebase.json`에 두 규칙을 연결했다.
4. `firebase-client.js`에 지정된 Firebase Storage 버킷이 준비되어 있어야 한다. 새 Storage 규칙은 현장 사진 경로 외에는 접근을 허용하지 않으므로 기존 버킷 규칙과 다른 앱의 이용 여부를 먼저 확인한다.
5. 사진 조회는 공개 다운로드 URL 대신 인증된 `getBlob`을 사용한다. 버킷 CORS에는 실제 운영 사이트 origin과 개발 origin의 GET을 허용해야 한다. 원래 설정을 확인하고 필요한 origin을 합쳐 적용한다.

CORS 예시(기존 설정을 일괄 교체하지 말 것):

```json
[{"origin":["https://www.wonnaecare.co.kr","https://wonnaecare.co.kr","http://127.0.0.1:5173"],"method":["GET"],"maxAgeSeconds":3600}]
```

운영 버킷·규칙·사이트 배포는 로컬 구현과 별개다. 컴파일 통과는 실제 휴대폰 업로드나 운영 권한 검증을 대체하지 않는다.

## Codex 작업 절차

기존 gcloud 로그인 권한과 Firestore REST API를 사용한다. 서비스 계정 키를 만들거나 브라우저에 넣지 않는다. 별도 서버 SDK 설치나 Application Default Credentials 설정은 필요하지 않다.

### 1. 미반영 자료 조회·사진 확인

```powershell
node scripts/field-records.mjs list --search "업체명"
node scripts/field-records.mjs export --record "기록UUID"
```

기본 목록에는 일부 반영 기록의 남은 미반영 사진도 포함한다. CLI 검색은 최신 100건을 대상으로 하며 필요하면 `--limit 1000` 또는 정확한 기록 ID로 export한다. export는 기본적으로 미반영 활성 사진만 내려받는다. `--all`은 기존 반영 사진도 확인하는 용도이며 재사용 허가가 아니다.

내려받은 자료는 Git에서 제외한 `exports/field/{recordId}/`에 둔다. `manifest.json`에 사진 경로와 기록 정보, 선택용 `records` 배열이 있다. 실제 사용할 사진 ID만 남기고, 여러 기록을 묶을 경우 `records` 배열에 추가한다. 사진 내용을 직접 확인한 후 작성한다.

### 2. 작성 자료 잠금

```powershell
node scripts/field-records.mjs claim --manifest "exports/field/기록UUID/manifest.json"
```

출력된 작업 UUID를 보관한다. 재시도 시 `--job "같은작업UUID"`를 사용한다. 다른 작업이 작성 중인 기록, 반영한 사진, 다른 기록에 다시 올린 동일 파일은 기본 차단한다. 이번 버전 CLI는 이미 반영한 사진의 재사용을 제공하지 않는다.

잠금은 자동으로 만료시키지 않는다. 작업이 중단되었다면 같은 작업을 재개하거나 공개 여부를 확인한 후 명시적으로 해제한다.

### 3. 기존 작업사례 방식으로 후기 작성·배포

`pages/work/`의 기존 후기 형식과 `data/work-cases.json`을 따른다. 사진·메모에 없는 작업이나 효과를 만들어내지 않는다. 사진 속 얼굴·문서 등 공개하면 안 되는 내용을 확인한다. 공개용 사진은 검토한 뒤 기존 작업사례 이미지 경로로 반영한다. 비공개 저장소에 공개 토큰을 만들지 않는다.

해당 작업사례 항목에 출처를 추가한다.

```json
"fieldSource": {
  "jobId": "작업UUID",
  "records": [{ "id": "기록UUID", "photoIds": ["사용한사진UUID"] }]
}
```

후기 원본 HTML의 `<head>`에 다음 표식을 넣는다.

```html
<meta name="field-review-job" content="작업UUID">
```

작업사례의 안정적인 식별자는 기존 `path`다. 별도 `id`가 있는 항목은 해당 ID를 사용한다. 출처와 HTML 표식을 보관한 뒤 빌드·기존 배포 절차를 진행한다.

### 4. 공개 확인 후 반영 완료

```powershell
node scripts/field-records.mjs complete --job "작업UUID" --review-id "work/후기파일명.html"
```

도구가 작업사례의 출처와 선택 자료를 대조하고, 실제 운영 URL에서 정상 응답과 작업 ID 표식을 확인한 뒤 상태를 원자적으로 변경한다. 로컬 초안만으로 완료 처리하지 않는다. 이미 완료된 동일 작업은 다시 실행해도 이력이 중복되지 않는다.

배포는 됐지만 완료 처리가 실패했다면 새 후기를 만들지 말고 같은 작업으로 `complete`를 다시 실행한다.

### 5. 중단·복구

```powershell
node scripts/field-records.mjs job --job "작업UUID"
node scripts/field-records.mjs release --job "작업UUID" --reason "공개되지 않은 초안 작업을 취소함"
```

작업사례 출처에 연결된 작업은 해제를 차단한다. 먼저 기존 후기와 배포 여부를 확인한다. 공개된 후기라면 해제 대신 완료 처리로 복구한다. 해제는 미공개를 확인한 작업에만 실행한다.

## 검증과 범위

- `npm run check`, `npm run check:field`, `npm test`, `npm run build`.
- 추가 테스트는 상태 계산, 작성 잠금·중복 해시, 일부 사진 반영, 실패 후 재시도, 공개 확인 전 완료 차단, 잠금 해제, 수정 충돌, 업로드 실패 시 입력 유지, 중복 터치와 로그아웃 정리를 검증한다.
- 브라우저에서는 수정 요청으로 사진의 반영 상태나 후기 연결을 바꿀 수 없다. 이 변경은 인증된 Codex CLI가 수행한다.
- 사진 내용 해시는 완전히 같은 파일만 감지한다. 재압축·편집·재촬영한 비슷한 사진의 자동 판별은 제공하지 않는다.
- 업로드 후 저장을 취소한 파일은 비공개 저장소에 남을 수 있다. 운영 정리 시 기록에 연결되지 않은 오래된 파일만 따로 확인해야 한다.
