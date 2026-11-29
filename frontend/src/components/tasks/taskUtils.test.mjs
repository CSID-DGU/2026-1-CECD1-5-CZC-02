import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortForColumn, filterTasks, kstToday, editedDocument, NEXT_STATUSES } from './taskUtils.js';

const tasks = [
  { taskId: 't_1', assignee: 'user_demo', counterpartPersonId: 'p_demo', taskType: 'NONE', dueDate: '2026-10-19', status: 'CONFIRMED' },
  { taskId: 't_2', assignee: null, counterpartPersonId: null, taskType: 'MEETING_PREP', dueDate: null, status: 'DRAFT' },
  { taskId: 't_3', assignee: 'user_other', counterpartPersonId: 'p_demo', taskType: 'NONE', dueDate: '2026-10-19', status: 'DONE' },
];
test('overdue excludes finished and unknown tasks', () => {
  assert.deepEqual(filterTasks(tasks, { due: 'overdue' }, '2026-10-20').map(t => t.taskId), ['t_1']);
});
test('filters compose and unknown user is never assumed', () => {
  assert.equal(filterTasks(tasks, { mine: true }).length, 0);
  assert.equal(filterTasks(tasks, { mine: true, currentUserId: 'user_demo', person: 'p_demo', type: 'NONE' }).length, 1);
  assert.equal(filterTasks(tasks, { due: 'unknown' })[0].taskId, 't_2');
});
test('KST day changes independently of host timezone', () => {
  assert.equal(kstToday(new Date('2026-10-19T15:01:00Z')), '2026-10-20');
});
test('manual deadline correction clears default marker without mutation', () => {
  const before = { dueDate: '2026-10-20', dueDateIsDefault: true };
  assert.deepEqual(editedDocument(before, { dueDate: null }), { dueDate: null, dueDateIsDefault: false });
  assert.equal(before.dueDateIsDefault, true);
});
test('human confirmation cannot be skipped; unsupported status absent', () => {
  assert.deepEqual(NEXT_STATUSES.DRAFT, ['CONFIRMED', 'CANCELLED']);
  assert.deepEqual(NEXT_STATUSES.CANCELLED, []);
  assert.equal(Object.hasOwn(NEXT_STATUSES, 'IN_PROGRESS'), false);
});

test('card labels never show internal ids and mark only open overdue work as late', async () => {
  const { assigneeLabel, counterpartLabel, dueText } = await import('./taskUtils.js');
  assert.equal(assigneeLabel('user_1', 'user_1'), '나');
  assert.equal(assigneeLabel('user_2', 'user_1'), '다른 담당자');
  assert.equal(assigneeLabel(null, 'user_1'), '미정');
  assert.equal(counterpartLabel('p_9', [{ personId: 'p_1', name: '가상인물' }]), '이름 확인 필요');
  assert.deepEqual(dueText('2026-11-27', '2026-11-29', 'CONFIRMED'), { text: '11/27까지 · 지남', late: true });
  assert.equal(dueText('2026-11-27', '2026-11-29', 'DONE').late, false);
  assert.equal(dueText(null, '2026-11-29', 'DRAFT').text, '기한 없음');
});

test('next meeting ignores drafts, past dates, and non-meeting work', async () => {
  const { nextMeetingTask, sortForPerson } = await import('./taskUtils.js');
  const task = (taskId, status, taskType, dueDate) => ({ taskId, status, taskType, dueDate });
  const tasks = [task('t_1', 'DRAFT', 'MEETING_PREP', '2026-11-30'), task('t_2', 'CONFIRMED', 'MEETING_PREP', '2026-11-28'),
    task('t_3', 'CONFIRMED', 'VISIT_PREP', '2026-12-04'), task('t_4', 'CONFIRMED', 'NONE', '2026-11-30'), task('t_5', 'CANCELLED', 'NONE', null)];
  assert.equal(nextMeetingTask(tasks, '2026-11-29').taskId, 't_3');
  assert.equal(nextMeetingTask([], '2026-11-29'), null);
  assert.deepEqual(sortForPerson(tasks).map(item => item.taskId), ['t_2', 't_4', 't_3', 't_1']);
});
test('열린 할 일은 기한이 이른 순서, 기한 미정은 뒤에 온다', () => {
  const items = [{ taskId: 'a', dueDate: null }, { taskId: 'b', dueDate: '2026-12-05' }, { taskId: 'c', dueDate: '2026-12-01' }];
  assert.deepEqual(sortForColumn(items, 'CONFIRMED').map(t => t.taskId), ['c', 'b', 'a']);
  assert.deepEqual(sortForColumn(items, 'DONE').map(t => t.taskId), ['a', 'b', 'c']);
});
