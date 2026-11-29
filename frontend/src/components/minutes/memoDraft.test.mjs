import assert from 'node:assert/strict';
import test from 'node:test';
import { accountKey, clearMemoDraft, loadMemoDraft, memoDraftKey, saveMemoDraft } from './memoDraft.js';

function fakeStorage() {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), size: () => map.size };
}
const tokenFor = (sub) => `h.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.s`;
const draft = { occurredAt: '', location: '', attendees: [], attendeeInput: '', companyInput: '', text: '계약서 초안을 보내기로 함', mode: '' };

test('쓰던 메모는 같은 계정에만 다시 나온다', () => {
  globalThis.localStorage = fakeStorage();
  globalThis.sessionStorage = fakeStorage();
  localStorage.setItem('accessToken', tokenFor('a@example.test'));
  saveMemoDraft(draft);
  assert.equal(loadMemoDraft().text, draft.text);

  localStorage.setItem('accessToken', tokenFor('b@example.test'));
  assert.equal(loadMemoDraft(), null);

  localStorage.setItem('accessToken', tokenFor('a@example.test'));
  clearMemoDraft();
  assert.equal(loadMemoDraft(), null);
});

test('빈 메모는 남기지 않는다', () => {
  globalThis.localStorage = fakeStorage();
  globalThis.sessionStorage = fakeStorage();
  localStorage.setItem('accessToken', tokenFor('a@example.test'));
  saveMemoDraft(draft);
  saveMemoDraft({ ...draft, text: '  ' });
  assert.equal(sessionStorage.size(), 0);
});

test('토큰을 읽을 수 없으면 저장하지 않는다', () => {
  globalThis.localStorage = fakeStorage();
  globalThis.sessionStorage = fakeStorage();
  assert.equal(accountKey('broken'), null);
  saveMemoDraft(draft);
  assert.equal(sessionStorage.size(), 0);
});

test('보내는 중에 로그인이 만료돼도 메모를 되살린다', () => {
  globalThis.localStorage = fakeStorage();
  globalThis.sessionStorage = fakeStorage();
  localStorage.setItem('accessToken', tokenFor('a@example.test'));
  const key = memoDraftKey();
  localStorage.removeItem('accessToken');
  saveMemoDraft(draft, key);
  localStorage.setItem('accessToken', tokenFor('a@example.test'));
  assert.equal(loadMemoDraft().text, draft.text);
});
