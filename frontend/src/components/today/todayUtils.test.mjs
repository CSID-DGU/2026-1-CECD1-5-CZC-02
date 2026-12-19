import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, contactGapText, dayItems, dueLabel, nextMeetings, nextSevenDays, pendingSummary, shortDate } from './todayUtils.js';

test('contact gap says when we last met and never invents a meeting', () => {
  assert.equal(contactGapText({ lastMetOn: '2026-11-12', baseDate: '2026-11-12', daysSince: 37 }), '마지막 미팅 11/12 (목) · 37일 전');
  assert.equal(contactGapText({ lastMetOn: null, baseDate: '2026-11-01', daysSince: 48 }), '미팅 기록 없음 · 11/1 (일) 등록');
});

test('seven days start today so Sunday still shows tomorrow, and cross months', () => {
  assert.deepEqual(nextSevenDays('2026-11-29').slice(0, 3), ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.equal(nextSevenDays('2026-11-29').length, 7);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(shortDate('2026-11-30'), '11/30 (월)');
});

test('due labels distinguish overdue, today, tomorrow, and unknown', () => {
  assert.deepEqual(dueLabel('2026-11-27', '2026-11-29'), { text: '2일 지남', tone: 'red' });
  assert.equal(dueLabel('2026-11-29', '2026-11-29').text, '오늘');
  assert.equal(dueLabel('2026-11-30', '2026-11-29').text, '내일');
  assert.equal(dueLabel(null, '2026-11-29').text, '기한 없음');
});

test('a task already on the calendar is shown once as a schedule', () => {
  const schedules = [
    { scheduleId: 2, title: '늦은 일정', scheduleDateTime: '2026-11-30T16:00:00', status: 'SCHEDULED' },
    { scheduleId: 1, title: '미팅', scheduleDateTime: '2026-11-30T14:00:00', status: 'SCHEDULED' },
    { scheduleId: 3, title: '취소', scheduleDateTime: '2026-11-30T09:00:00', status: 'CANCELED' },
  ];
  const tasks = [
    { taskId: 't_1', content: '미팅', dueDate: '2026-11-30', meeting: true, meetingAt: '2026-11-30T14:00:00' },
    { taskId: 't_2', content: '초안 송부', dueDate: '2026-11-30', meeting: false, meetingAt: null },
  ];
  assert.deepEqual(dayItems('2026-11-30', schedules, tasks).map((item) => item.text),
    ['14:00 미팅', '16:00 늦은 일정', '기한: 초안 송부']);
});

test('tomorrow meetings come first, otherwise the nearest within a week', () => {
  const task = (taskId, dueDate, meeting = true) => ({ taskId, dueDate, meeting, meetingAt: null });
  assert.equal(nextMeetings([task('t_1', '2026-12-04'), task('t_2', '2026-11-30')], '2026-11-29').items[0].taskId, 't_2');
  const later = nextMeetings([task('t_1', '2026-12-04'), task('t_3', '2026-11-28'), task('t_4', '2026-12-20'), task('t_5', '2026-11-30', false)], '2026-11-29');
  assert.equal(later.title, '다음 미팅 준비');
  assert.deepEqual(later.items.map((item) => item.taskId), ['t_1']);
});

test('pending total counts each note once and keeps failed values unknown', () => {
  const notes = [{ noteId: 'mn_1' }];
  const tasks = [{ noteId: 'mn_1', status: 'DRAFT' }, { noteId: null, status: 'DRAFT' }, { noteId: 'mn_1', status: 'CONFIRMED' }];
  assert.deepEqual(pendingSummary(notes, tasks, []), { notes: 1, noteTasks: 1, otherTasks: 1, talents: 0, total: 2 });
  assert.equal(pendingSummary(null, null, null).total, null);
  assert.equal(pendingSummary(notes, null, []).otherTasks, null);
});
