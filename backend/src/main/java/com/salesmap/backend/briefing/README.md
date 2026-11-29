# Briefing API

## `GET /api/briefings/preparation`

Returns the next day's preparation briefing. Only `CONFIRMED` tasks due exactly
tomorrow are included. Preparation items use deterministic task-type rules; this
endpoint does not send email or messages.

```text
GET /api/briefings/preparation?date=2026-10-20
```

## `GET /api/briefings/today`

Returns the data bundle for the D-owned home screen: tasks due today, overdue
confirmed tasks, draft tasks waiting for confirmation, and confirmed tasks due
tomorrow. The result is read-only and bundled in one response.

```text
GET /api/briefings/today?date=2026-10-20
```

## `POST /api/briefings/calendar-registration`

Registers a human-selected time for one `CONFIRMED` task. The endpoint does not
invent a time from a date-only task and is idempotent for the same task. When
Google Calendar is enabled, the existing calendar service receives the event.

```json
{
  "taskId": "t_001",
  "scheduleDateTime": "2026-10-20T10:00:00"
}
```

## `GET /api/briefings/morning`

`CONFIRMED` 상태이고 요청한 날짜 또는 다음 날이 기한인 task를 한 번에 묶어 반환한다. 날짜를 생략하면 KST 오늘을 사용한다.

```text
GET /api/briefings/morning?date=2026-10-20
```

## `GET /api/briefings/preparation/{taskId}` (S-01 미팅 준비)

미팅 할 일 하나에 대해 같은 상대의 확정 회의록과 할 일에서 **지난 미팅 요지 · 아직 안 지킨 약속 · 이번에 물어볼 것**을 모은다.
LLM을 쓰지 않고 회의록 문항을 그대로 돌려주며, 문장마다 출처(회의록 ID·시각·원문)를 붙인다. 기록이 없으면 빈 목록이다.

- 상대: 할 일의 `counterpartPersonId`. 없으면 그 할 일이 나온 확정 회의록의 연결된 참석자. 병합한 인물의 기록도 같이 본다.
- 요지: 가장 최근 확정 회의록 한 건의 논의·요청·우려 (LIGHT는 그 사람의 칸만).
- 약속: 회의록 약속과 할 일을 원문 근거로 잇는다. 완료·취소는 빼고, 이어진 할 일이 없으면 `UNKNOWN`.
- 물어볼 것: 회신을 기다리는 고객 약속, 최근 우려, 최근 회의록의 빈 문항.
- 시각: 일정을 만든 할 일만 안다. 없으면 `null`. 구글에 올라갔는지는 `onCalendar`로 따로 준다.

이 API는 조회와 브리핑 데이터 생성만 수행하며 메일·메시지를 발송하지 않는다. 준비 항목은 task의 `prerequisites`를 우선 사용하고, 없을 때 taskType별 기본 안내를 제공한다.
