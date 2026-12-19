# DB

MySQL 8. 테이블 26개는 처음 켤 때 자동으로 만들어지고, 새 버전에서 늘어난 칸도 켤 때 추가된다(`ddl-auto=update`). 칸을 지우거나 형식을 바꾸는 일은 자동으로 되지 않으므로, 그런 변경을 넣을 때는 SQL을 따로 준비한다. **새 버전으로 올리기 전에는 `backup.cmd`로 백업한다.**

- 키는 `BIGINT AUTO_INCREMENT`, 시각은 시간대 없는 한국 시각, 상태 값은 영어 대문자.
- 거의 모든 테이블에 `user_id`(또는 `owner_id`)가 있고 본인 데이터만 조회한다.
- 회의록·할 일·인물·인력의 내용은 `contracts/` 형식의 JSON을 글자로 저장한다(`document`, `fields_json` 등).

## 사용자·설정

| 테이블 | 내용 | 알아 둘 칸 |
| --- | --- | --- |
| `users` | 계정 | `role` USER·ADMIN, `status` ACTIVE·INACTIVE(사용 중지)·DELETED, `must_change_password`, `tokens_valid_from`(이 시각 전에 받은 로그인은 무효) |
| `integrations` | Google 연결 | `access_token`·`refresh_token`은 `TOKEN_ENCRYPTION_KEY`로 암호화. 사용자·종류마다 하나 |
| `notification_preferences` | 아침 묶음 알림 시각 | `last_bundle_date` 오늘 이미 띄웠는지 |
| `immediate_notification_claims` | 바로 알림을 한 번만 띄우기 위한 표시 | |
| `contact_alert_settings` | 미접촉 알림 설정 (한 줄) | `first_months`·`second_months`·`send_time`·`second_recipients`·`last_run_result` |
| `contact_alert_deliveries` | 보낸 알림 | `(person_id, stage, base_date, recipient)`가 겹치지 않아 같은 알림은 한 번만 |
| `demo_workspaces` | 데모 모드의 가짜 계정 연결 | `DEMO_MODE=true`일 때만 사용 |

## 회의록·할 일

| 테이블 | 내용 | 알아 둘 칸 |
| --- | --- | --- |
| `sources` | 원본 (메일·메모) | `source_type` EMAIL·MEETING_NOTE·MANUAL_INPUT, `status` CREATED·COLLECTED → ANALYSIS_REQUESTED → ANALYZED·FAILED, 삭제는 DELETED(숨김), `direction` SENT·RECEIVED·UNKNOWN |
| `source_groups` | 메일 대화 묶음 | Gmail 스레드 ID |
| `meeting_notes` | 회의록 | `status` DRAFT → CONFIRMED, `mode` FULL(5칸)·LIGHT(여러 명 3칸), `ai_snapshot` AI가 처음 낸 값, `archived_at` 보관, `llm_provider`·`llm_model`·`llm_fallback_reason` 어떤 모델이 썼고 왜 실패했는지 |
| `person_identity_resolutions` | 참석자가 누구인지 | `proposal` AI 제안 원본, `document` 사람이 고른 결과 |
| `task_entries` | 할 일 | JSON 안의 `status` DRAFT → CONFIRMED → DONE, CANCELLED. `proposed` AI 제안 원본 |
| `task_revision_outbox` | 수정 기록으로 옮기기 전 대기줄 | 10초마다 `analysis_revisions`로 옮긴다 |
| `task_status_dismissals` | 무시한 완료 제안 | |
| `analysis_revisions` | 사람이 고친 기록 (모든 화면) | `screen`·`field_name`·`proposed_value`·`final_value`·`action` |

## 사람·고객·인력

| 테이블 | 내용 | 알아 둘 칸 |
| --- | --- | --- |
| `person_entries` | 인물 대장 | `merged_into_id` 병합된 사람 |
| `person_merge_entries` | 병합 기록 | 병합 전 내용, `undone_at` 되돌린 시각 |
| `customer_contacts` · `customer_activities` | 메일로 만난 고객과 활동 타임라인 | |
| `talent_profiles` | 이력서 정리 결과 | `status` PROCESSING → DRAFT → CONFIRMED, FAILED. 원본 파일은 저장하지 않고 글자(`source_text`)만 저장 |
| `talent_submissions` | 할 일별 제출 리스트 | |

## 메일 분석·일정

| 테이블 | 내용 | 알아 둘 칸 |
| --- | --- | --- |
| `analyses` | 메일 분석 결과 | `status` ANALYZED → APPROVED·REJECTED, 연결된 일정을 지우면 DELETED. `action_type` CREATE·UPDATE·CANCEL 등 |
| `reply_drafts` | 답장 초안과 실제 보낸 내용 | `sent_at` |
| `salesmap_records` | 승인해 등록한 기록 | 이름은 처음 설계에서 왔다. Salesmap을 직접 부르지 않고 캘린더로 등록한다 |
| `schedules` | 일정 | `status` SCHEDULED·COMPLETED·CANCELED, `outcome` SUCCESS·LOST·ON_HOLD, `google_calendar_event_id` |
| `schedule_deletion_audits` | 지운 일정 | 누가·언제 |
