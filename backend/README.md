# 백엔드

Spring Boot · JPA · MySQL · JWT. 빌드한 화면(`frontend/dist`)도 같은 주소에서 내보낸다. 설치·설정은 [매뉴얼](../docs/user-manual.md), API는 [docs/api-spec.md](../docs/api-spec.md), 테이블은 [docs/db-design.md](../docs/db-design.md).

## 패키지 (`com.salesmap.backend`)

| 패키지 | 내용 |
| --- | --- |
| `auth` · `user` · `admin` | 로그인, 첫 관리자, 사용자 관리, 비밀번호 초기화, 로그인 시도 제한 |
| `minutes` | 회의록 저장·확정·보관, AI 모듈 호출 |
| `task` · `taskstatus` | 할 일, 보낸 메일로 완료 제안 |
| `person` | 인물 대장, 후보 선택, 병합·되돌리기, 이력 |
| `briefing` · `notification` | 오늘·미팅 준비, 하루 한 번 묶음 알림 |
| `contactgap` | 연락이 뜸한 고객과 미접촉 알림 메일 |
| `talent` | 이력서·후보 추천·제출 리스트 |
| `gmail` · `integration` · `autopipeline` | Google 연결, 메일 수집, 자동 수집·분석 |
| `source` · `ai` · `analysis` · `analysisjob` | 원본, 메일 분석과 답장 |
| `schedule` · `calendar` · `salesmap` · `customer` | 일정, Google 캘린더, 승인 기록, 고객 타임라인 |
| `revision` | 사람이 고친 기록 |
| `demo` | 데모 모드 (`DEMO_MODE=true`일 때만) |
| `global` | 공통 응답·예외·보안·설정·암호화, 화면 파일 제공 |

## 지켜야 할 것

- **본인 데이터만:** 소유자는 요청에서 받지 않고 로그인 정보에서만 얻는다. 다른 사람의 데이터는 없는 것과 같은 404로 답한다.
- **AI를 기다리는 동안 DB 트랜잭션을 잡지 않는다.** 원본을 먼저 저장하고, AI 호출 뒤 결과를 저장한다 (D-020).
- **덮어쓰기 방지:** 할 일 수정과 인물 선택은 `If-Match`(ETag)를 받고, 그사이 바뀌었으면 409로 거절한다.
- **수정 기록:** AI 제안을 사람이 정한 것만 `revision`에 남긴다. 할 일은 `task_revision_outbox`에 함께 저장한 뒤 10초마다 옮긴다. 병합·보관·일정 삭제는 감사 기록으로 남긴다 (D-026).
- **로그에 개인정보를 남기지 않는다:** 로그인 요청·응답 record의 `toString()`은 `REDACTED`이고, `logback-spring.xml`의 필터가 `/api/auth` 처리 중의 웹 진단 로그와 입력값이 담긴 DB 오류 줄을 막는다. 비밀번호·토큰·메일 본문·고객 이름을 로그에 넣는 코드를 추가하지 않는다.
- **자동 발송은 `contactgap`의 사내 알림뿐이다** (D-036). 답장은 화면에서 사람이 눌러야 나간다.
- **공휴일:** `BusinessDayCalculator`의 공휴일 표는 2027년까지다. 해마다 더해야 한다.

## 테스트

```bash
./gradlew test --tests "*Test"
```

이름이 `...Test`로 끝나는 단위 테스트는 MySQL 없이 돈다. `...Tests`로 끝나는 것(`PersonMysqlIntegrationTests`)은 실제 MySQL이 필요해 빠진다.
