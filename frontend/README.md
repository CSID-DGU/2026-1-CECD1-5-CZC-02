# SALESMAP Frontend

React · Vite · Tailwind. 패키지 관리자는 **npm** (`package-lock.json`).

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # PR 자동 검사에서도 실행
```

백엔드 주소는 `VITE_API_BASE_URL`이고 비우면 `http://localhost:8080`이며 (`src/api/client.js`), 로그인 토큰은 `localStorage.accessToken`으로 붙습니다. API 형식은 [docs/api-spec.md](../docs/api-spec.md), 2학기 화면 시안은 [docs/project/screens.md](../docs/project/screens.md).

> 2026-10 정리. 1학기 `docs/frontend-api-guide.md`는 이 파일과 api-spec으로 대체했습니다.

## 화면과 API 파일 (현재 코드 기준)

| 경로 | 화면 (`src/components/`) | 쓰는 API (`src/api/`) |
| --- | --- | --- |
| `/login` | `LoginPage` | `client` |
| `/today` (`/dashboard`, `/briefing/today`는 여기로) | `today/TodayPage` — 아침 브리핑, 오늘 할 일, 다음 미팅, 확인 대기, 앞으로 7일 (월 달력은 `Dashboard embedded`) | `briefings`, `schedules`, `meetingNotes`, `talents`, `sources` |
| `/briefing/preparation`, `/briefing/preparation/:taskId` | `briefing/PreparationBriefingPage` 목록, `briefing/MeetingPreparationPage` 한 건 (S-01) | `briefings` |
| `/briefing/calendar-registration` | `briefing/CalendarRegistrationPage` — 확정한 할 일 캘린더 등록 | `briefings` |
| `/meeting-notes`, `/meeting-notes/:noteId`, `/meeting-notes/inbox` | `minutes/*` — 미팅 기록, 확인 화면, 확인 대기함 | `meetingNotes` |
| `/tasks` · `/people` · `/talents/*` | `tasks/*` · `identity/*` · `talent/*` | 각 폴더의 API 파일, `talents` |
| `/messages/:source` | `MessageView` — 메일 목록·상세, AI 분석 확인·수정·승인, 답장 | `analyses`, `analysisJobs`, `autoPipeline`, `integrations`, `salesmapRecords`, `sources` |
| `/messages/jandi` | `JandiComingSoon` | - |
| `/history` | `ProcessingHistoryPage` — 메일 처리 이력 (확인 대기함의 탭) | `analyses`, `salesmapRecords`, `sources` |
| `/customers` | `CustomerTimelinePage` — 고객 타임라인 (사람 화면에서 연다) | `customers` |
| `/pipeline` | `PipelinePage` — 고객별 진행 현황 | `customers` |
| `/settings` | `SettingsPage` — Gmail 연결, 자동 수집·분석, 데모 모드 | `integrations`, `autoPipeline`, `demo` |
| `/settings/gmail/callback` | `GmailOAuthCallbackPage` | `integrations` |

공통 틀은 `DashboardLayout`(사이드바, 알림), 메뉴·제목은 `components/menu.js` 한 곳에서 정한다. 로그인 만료(401)는 `api/client.js`가 로그인 화면으로 보낸다, 오류 메시지 변환은 `api/errors.js`.
