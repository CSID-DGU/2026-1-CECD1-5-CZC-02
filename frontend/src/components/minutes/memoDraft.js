// 쓰던 미팅 메모를 이 탭에만 임시로 둔다. 다른 메뉴에 다녀오거나 로그인이 만료돼도 다시 나온다.
// 계정마다 따로 두고, 탭을 닫거나 회의록을 만들면 지워진다.
const PREFIX = 'memoDraft:';

export function accountKey(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).sub || null;
  } catch {
    return null;
  }
}

export function memoDraftKey() {
  const account = accountKey(localStorage.getItem('accessToken') || '');
  return account ? `${PREFIX}${account}` : null;
}

export function loadMemoDraft() {
  try {
    const key = memoDraftKey();
    return key ? JSON.parse(sessionStorage.getItem(key)) : null;
  } catch {
    return null;
  }
}

/** key: 로그인이 만료돼 토큰이 지워진 뒤에도 되살릴 수 있게 미리 받아 둔 칸 이름 */
export function saveMemoDraft(draft, key = memoDraftKey()) {
  if (!key) return;
  const empty = !draft.text.trim() && !draft.location.trim() && draft.attendees.length === 0 && !draft.attendeeInput.trim();
  if (empty) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, JSON.stringify(draft));
}

export function clearMemoDraft() {
  const key = memoDraftKey();
  if (key) sessionStorage.removeItem(key);
}
