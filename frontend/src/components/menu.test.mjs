import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_MENU, MENU, activeMenu, pageTitle } from './menu.js';

test('every menu item highlights itself', () => {
  for (const item of [...MENU, ADMIN_MENU]) assert.equal(activeMenu(item.path), item.key);
});

test('pages outside the menu belong to exactly one menu', () => {
  const cases = { '/briefing/preparation/t_1': 'today', '/briefing/calendar-registration': 'today', '/history': 'inbox',
    '/meeting-notes/mn_3': 'notes', '/customers': 'people', '/talents/match/t_1': 'talents', '/messages/source-3': 'mail' };
  for (const [path, key] of Object.entries(cases)) assert.equal(activeMenu(path), key, path);
  assert.equal(activeMenu('/todayish'), null);
});

test('titles follow the page, not only the menu', () => {
  assert.equal(pageTitle('/today'), '오늘');
  assert.equal(pageTitle('/meeting-notes/inbox'), '확인 대기함');
  assert.equal(pageTitle('/history'), '확인 대기함');
  assert.equal(pageTitle('/meeting-notes/mn_3'), '회의록 확인');
  assert.equal(pageTitle('/briefing/preparation/t_1'), '미팅 준비');
  assert.equal(pageTitle('/messages/gmail'), '메일함');
  assert.equal(pageTitle('/messages/source-3'), '메일 상세 및 AI 분석');
  assert.equal(pageTitle('/customers'), '고객 타임라인');
  assert.equal(pageTitle('/admin'), '관리자');
});
