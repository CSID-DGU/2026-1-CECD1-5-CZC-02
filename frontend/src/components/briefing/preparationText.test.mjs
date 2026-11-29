import test from 'node:test';
import assert from 'node:assert/strict';
import { contactText, groupPreparation, sourceLabel } from './preparationText.js';

test('source label names the date and kind without guessing an unknown date', () => {
  assert.equal(sourceLabel({ occurredAt: '2026-11-20T10:00:00', mail: false }), '11/20 회의록');
  assert.equal(sourceLabel({ occurredAt: '2026-11-05T10:00:00', mail: true }), '11/5 메일 회의록');
  assert.equal(sourceLabel({ occurredAt: null, mail: false }), '날짜 미기록 회의록');
});

test('contact text shows no record instead of zero meetings', () => {
  assert.equal(contactText({ meetings: 0, mails: 0, lastAt: null }), '확정된 지난 기록이 없어요');
  assert.equal(contactText({ meetings: 2, mails: 1, lastAt: '2026-11-20T10:00:00' }), '지난 기록 3건 (미팅 2, 메일 1) · 마지막 11/20');
  assert.equal(contactText({ meetings: 1, mails: 0, lastAt: null }), '지난 기록 1건 (미팅 1, 메일 0)');
});

test('preparation list keeps future meetings in order and only near non-meeting tasks', () => {
  const task = (taskId, dueDate, meeting) => ({ taskId, dueDate, meeting, meetingAt: null });
  const groups = groupPreparation([task('late', '2026-12-04', true), task('past', '2026-11-28', true), task('tomorrow', '2026-11-30', true),
    task('overdue', '2026-11-27', false), task('far', '2026-12-20', false), task('undated', null, true)], '2026-11-29', '2026-11-30');
  assert.deepEqual(groups.meetings.map(([title, items]) => [title, items.map((item) => item.taskId)]), [['내일', ['tomorrow']], ['그 뒤', ['late']]]);
  assert.deepEqual(groups.others.map((item) => item.taskId), ['overdue']);
});
