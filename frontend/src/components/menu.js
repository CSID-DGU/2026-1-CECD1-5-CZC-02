// 왼쪽 메뉴와 화면 제목. 메뉴에 없는 화면은 어느 메뉴에 속하는지 여기서만 정한다.
export const MENU = [
  { key: 'today', path: '/today', label: '오늘' },
  { key: 'notes', path: '/meeting-notes', label: '미팅 기록' },
  { key: 'mail', path: '/messages/gmail', label: '메일함' },
  { key: 'tasks', path: '/tasks', label: '할 일' },
  { key: 'people', path: '/people', label: '사람' },
  { key: 'talents', path: '/talents', label: '인력' },
  { key: 'pipeline', path: '/pipeline', label: '딜 파이프라인' },
  { key: 'inbox', path: '/meeting-notes/inbox', label: '확인 대기함' },
  { key: 'settings', path: '/settings', label: '설정' },
];

// 관리자에게만 보이는 메뉴
export const ADMIN_MENU = { key: 'admin', path: '/admin', label: '관리자' };

const SECTIONS = [
  [/^\/(today|briefing)(\/|$)/, 'today'],
  [/^\/(meeting-notes\/inbox|history)(\/|$)/, 'inbox'],
  [/^\/meeting-notes(\/|$)/, 'notes'],
  [/^\/messages(\/|$)/, 'mail'],
  [/^\/tasks(\/|$)/, 'tasks'],
  [/^\/(people|customers)(\/|$)/, 'people'],
  [/^\/talents(\/|$)/, 'talents'],
  [/^\/pipeline(\/|$)/, 'pipeline'],
  [/^\/settings(\/|$)/, 'settings'],
  [/^\/admin(\/|$)/, 'admin'],
];

const TITLES = [
  [/^\/meeting-notes\/mn_/, '회의록 확인'],
  [/^\/talents\/match/, '후보 추천'],
  [/^\/talents\/rp_/, '이력서 확인'],
  [/^\/briefing\/calendar-registration/, '할 일 캘린더 등록'],
  [/^\/briefing\/preparation/, '미팅 준비'],
  [/^\/customers/, '고객 타임라인'],
  [/^\/settings\/gmail\/callback/, 'Gmail 연동'],
  [/^\/messages\/(?!gmail$)./, '메일 상세 및 AI 분석'],
];

export function activeMenu(pathname) {
  return SECTIONS.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;
}

export function pageTitle(pathname) {
  const special = TITLES.find(([pattern]) => pattern.test(pathname))?.[1];
  return special || [...MENU, ADMIN_MENU].find((item) => item.key === activeMenu(pathname))?.label || 'SalesBreeze';
}
