# 화면

React · Vite · Tailwind. 실제 사용에서는 `npm run build` 결과를 백엔드가 함께 내보내므로 따로 켤 필요가 없다(`start.cmd`가 빌드한다). 화면을 고칠 때만 개발 서버를 쓴다.

```bash
npm ci
npm run dev     # http://localhost:5173 (백엔드는 http://localhost:8080)
npm run lint && npm test && npm run build
```

개발 서버에서 다른 백엔드를 쓰려면 `frontend/.env.local`에 `VITE_API_BASE_URL=http://주소:포트`를 넣고, 그 백엔드의 `CORS_ALLOWED_ORIGINS`에 개발 서버 주소를 넣는다.

## 구조

- 메뉴와 제목은 `src/components/menu.js` 한 곳에서 정한다. 공통 틀은 `DashboardLayout`.
- API 호출은 `src/api/`. 로그인 토큰을 붙이고, 만료(401)면 로그인 화면으로 보낸다(`client.js`). 오류 문구는 `errors.js`.
- 폴더: `today` 오늘, `minutes` 미팅 기록·확인 화면, `tasks` 할 일, `identity` 사람, `talent` 인력, `briefing` 미팅 준비·캘린더 등록, `admin` 사용자·알림 관리. 메일함(`MessageView`)·딜 파이프라인·설정은 `components/` 바로 아래에 있다.

## 주의

- 글꼴은 외부 주소에서 받는다. 인터넷이 막힌 곳에서는 PC 기본 글꼴로 보이고 기능에는 영향이 없다.
