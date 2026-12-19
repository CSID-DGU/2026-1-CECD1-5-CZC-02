# API

백엔드(기본 8080)가 화면에 주는 API 목록이다. 요청·응답 칸까지 보려면 `.env`에 `API_DOCS_ENABLED=true`를 넣고 다시 켠 뒤 `/swagger-ui.html`을 연다. 확인이 끝나면 다시 끈다.

## 공통

- 로그인: `Authorization: Bearer <accessToken>`. 아래 "로그인 없이" 표시가 없는 것은 모두 필요하다.
- 응답 봉투: `{"success": true, "message": "…", "data": …}`. 실패하면 `success=false`와 사용자에게 보여 줄 `message`.
- 상태 코드: 400 입력 오류, 401 로그인 필요·만료, 403 권한 없음, 404 없음(다른 사용자의 데이터도 404), 409 이미 바뀐 데이터.
- 데이터는 로그인한 사용자 본인 것만 나온다. `/api/admin/**`만 관리자 권한이 필요하다.
- 임시 비밀번호로 로그인한 사용자는 비밀번호를 바꾸기 전까지 `/api/auth/**`만 쓸 수 있다.
- 시각은 시간대 표기 없는 한국 시각, 회의록·할 일·인물·수정 기록의 모양은 `contracts/*.schema.json`을 따른다.

## 로그인·관리

| 메서드·경로 | 하는 일 |
| --- | --- |
| `GET /api/health` | 서버 상태 (로그인 없이) |
| `GET /api/auth/options` | 첫 관리자 등록이 필요한지, 가입이 열려 있는지 (로그인 없이) |
| `POST /api/auth/signup` | 가입. 첫 사용자는 관리자가 된다 (로그인 없이) |
| `POST /api/auth/login` | 로그인 (로그인 없이) |
| `GET /api/auth/me` · `PUT /api/auth/password` | 내 정보 · 비밀번호 바꾸기 |
| `GET /api/users/{id}` | 본인 정보 |
| `GET·POST /api/admin/users` | 사용자 목록 · 만들기(임시 비밀번호를 한 번만 돌려준다) |
| `PUT /api/admin/users/{id}/access` | 권한·사용 여부 바꾸기 |
| `POST /api/admin/users/{id}/password-reset` | 임시 비밀번호 다시 만들기 |
| `GET·PUT /api/admin/contact-alerts` | 미접촉 알림 설정 |
| `POST /api/admin/contact-alerts/test-mail` | 관리자 본인 주소로 시험 메일 |

## 회의록·할 일

| 메서드·경로 | 하는 일 |
| --- | --- |
| `POST /api/meeting-notes` | 메모로 회의록 초안 만들기 (AI를 기다리므로 몇 분 걸릴 수 있다) |
| `POST /api/meeting-notes/from-source/{sourceId}` | 메일로 회의록 초안 만들기 |
| `GET /api/meeting-notes` · `GET·PATCH /api/meeting-notes/{noteId}` | 목록 · 보기·고치기 |
| `POST /api/meeting-notes/{noteId}/confirm` | 확정. 확인 안 한 할 일이 남아 있으면 거절한다 |
| `POST /api/meeting-notes/{noteId}/archive` · `/unarchive` | 보관 · 보관 해제 |
| `POST /api/meeting-notes/{noteId}/review-time` | 확인 화면에 머문 시간 |
| `GET /api/person-identities/for-note/{noteId}` | 회의록 참석자의 인물 후보 |
| `POST /api/person-identities/for-note/{noteId}/{resolutionId}/selection` | 후보 선택 또는 새 사람 등록 (`If-Match` 필수) |
| `POST /api/tasks/from-note/{noteId}` · `/items` | 회의록에서 할 일 초안 만들기 · 사람이 추가한 항목만 |
| `GET·POST /api/tasks` · `GET·PUT /api/tasks/{id}` | 목록·직접 추가 · 보기·수정·확정 (`PUT`은 `If-Match` 필수) |
| `GET /api/tasks/revisions/pending` | 아직 수정 기록으로 옮기지 못한 것 |
| `GET /api/task-status-suggestions` · `POST /{taskId}/accept` · `/dismiss` | 보낸 메일로 끝난 듯한 할 일 제안 · 받기 · 무시 |
| `POST·GET /api/revisions` · `GET /api/revisions/metrics` | 사람이 고친 기록 · 항목별 수정률 |

## 오늘·준비·알림

| 메서드·경로 | 하는 일 |
| --- | --- |
| `GET /api/briefings/today` · `/morning` | 오늘 화면 묶음 · 아침 브리핑 (`?date=YYYY-MM-DD`) |
| `GET /api/briefings/preparation` · `/preparation/{taskId}` | 내일 준비할 일 · 미팅 한 건의 준비 자료 |
| `GET /api/briefings/confirmed-tasks` · `POST /calendar-registration` | 캘린더에 올릴 할 일 · 시각을 정해 등록 |
| `GET /api/contact-gaps` | 연락이 뜸한 내 고객 |
| `GET·PUT /api/notifications/settings` | 아침 묶음 알림 시각 |
| `POST /api/notifications/morning-bundle/claim` · `/immediate/claim` | 하루 한 번만 뜨게 하는 표시 |
| `POST·GET /api/schedules` · `PATCH·DELETE /api/schedules/{id}` · `PATCH /{id}/outcome` | 일정과 미팅 결과 |

## 사람·고객·인력

| 메서드·경로 | 하는 일 |
| --- | --- |
| `POST·GET /api/persons` · `GET /api/persons/{id}` | 사람 등록·검색(`?q=&page=&size=`) · 보기 |
| `GET /api/persons/{id}/meetings` | 확정한 미팅 이력 |
| `GET·POST /api/persons/{id}/merges` · `POST /{mergeId}/undo` | 병합 기록·병합 · 되돌리기 |
| `GET /api/customers` · `/pipeline` · `/{id}/timeline` | 메일로 만난 고객 · 진행 현황 · 타임라인 |
| `POST /api/talents/resumes` | 이력서(.docx) 올리기 |
| `GET /api/talents` · `GET·PATCH·DELETE /api/talents/{profileId}` · `POST /{profileId}/confirm` | 인력 목록 · 보기·고치기·삭제 · 확정 |
| `GET /api/talents/export.csv` | 확정한 인력을 엑셀용 CSV로 |
| `GET /api/talents/match/tasks` · `GET·POST /api/talents/match` | 후보가 필요한 할 일 · 조건에 맞는 후보 |
| `GET·PUT /api/talents/submissions/{taskId}` · `GET …/related` | 제출 리스트 · 같은 고객에게 냈던 리스트 |

## 메일 (Gmail을 연결했을 때)

| 메서드·경로 | 하는 일 |
| --- | --- |
| `GET /api/integrations` · `/{provider}` | 연결 상태 |
| `GET /api/integrations/gmail/authorize` · `/callback` | Google 로그인 시작 · 돌아오는 주소 |
| `POST /api/integrations/gmail/collect` · `DELETE /api/integrations/gmail` | 지금 가져오기 · 연결 끊기 |
| `GET /api/auto-pipeline/status` · `POST /enable` · `/disable` | 자동 수집·분석 |
| `POST·GET /api/sources` · `GET /unanswered` · `GET·DELETE /{id}` | 원본(메일·메모) · 답장이 필요한 메일 |
| `POST /api/analysis` · `/group` · `POST /api/analysis-jobs/bulk` · `GET /activity` | 분석 (한 통 · 묶음 · 여러 통) · 진행 상황 |
| `GET·PATCH /api/analysis/{id}` · `GET /source/{sourceId}` · `POST /{id}/reject` · `GET /{id}/revisions` | 분석 결과 보기·고치기·반려·수정 기록 |
| `POST /api/analysis/{id}/reply-draft` · `/send-reply` | 답장 초안 · **사람이 누른** 답장 보내기 |
| `POST /api/salesmap/register` · `GET /analysis/{analysisId}` | 분석 승인 → 일정 등록(Google 캘린더 포함) · 등록 기록 |

`DEMO_MODE=true`일 때만 `GET /api/dev/demo/status`, `POST /enable`·`/disable`·`/reset`이 생긴다.

## AI 모듈 (기본 8000, 같은 PC에서만 접속)

로그인 검사가 없는 내부 서버라 밖으로 열지 않는다. 켠 뒤 `http://localhost:8000/docs`에서 형식을 볼 수 있다.

| 메서드·경로 | 하는 일 |
| --- | --- |
| `POST /minutes` | 메모·메일 → 회의록 초안 |
| `POST /tasks/extract` | 회의록 → 할 일 초안 |
| `POST /identity/resolve` | 참석자 → 인물 후보 |
| `POST /resumes/extract` | 이력서 → 정리 결과 (사내 모델만 사용) |
| `POST /analyze` · `/analyze/schedule` · `/reply-draft` | 메일 분석 · 일정만 · 답장 초안 |
| `GET /health` · `/settings` | 상태 · 지금 쓰는 모델 |
