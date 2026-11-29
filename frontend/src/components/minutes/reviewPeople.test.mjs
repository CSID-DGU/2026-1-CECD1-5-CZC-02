import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewPeople, suggestCounterparts, unlinkedParticipants } from './meetingNoteUtils.js';

const item = (resolutionId, decision, personId) => ({ resolution: { resolutionId, decision, personId } });

test('확정 전에도 저장된 인물 선택을 상대방 목록에 넣는다', () => {
  const participants = [{ displayName: '이가상', personId: null, resolutionId: 'ir_1' }];
  assert.deepEqual(reviewPeople(participants, [item('ir_1', 'CONFIRMED', 'p_1')]), [{ personId: 'p_1', name: '이가상' }]);
});

test('아직 사람이 정해지지 않은 참석자는 넣지 않는다', () => {
  const participants = [{ displayName: '이가상', personId: null, resolutionId: 'ir_1' }, { displayName: '박샘플', personId: null, resolutionId: 'ir_2' }];
  assert.deepEqual(reviewPeople(participants, [item('ir_1', 'CANDIDATES', null), item('ir_2', 'NEW', null)]), []);
});

test('확정된 참석자는 그대로 쓰고 같은 사람은 한 번만 넣는다', () => {
  const participants = [
    { displayName: '이가상', personId: 'p_1', resolutionId: 'ir_1' },
    { displayName: '이 부장', personId: null, resolutionId: 'ir_2' },
  ];
  assert.deepEqual(reviewPeople(participants, [item('ir_2', 'CONFIRMED', 'p_1')]), [{ personId: 'p_1', name: '이가상' }]);
});

test('확정 전에 연결되지 않은 참석자를 찾는다', () => {
  const participants = [
    { displayName: '이가상', personId: 'p_1', resolutionId: 'ir_1' },
    { displayName: '박샘플', personId: null, resolutionId: 'ir_2' },
    { displayName: '최예시', personId: null, resolutionId: 'ir_3' },
    { displayName: '정가상', personId: null, resolutionId: 'ir_4' },
    { displayName: '한예시', personId: null, resolutionId: null },
  ];
  const items = [item('ir_2', 'CONFIRMED', 'p_2'), item('ir_3', 'CANDIDATES', null), item('ir_4', 'NEW', null)];
  assert.deepEqual(unlinkedParticipants(participants, items).map((person) => person.displayName), ['최예시', '정가상', '한예시']);
  assert.deepEqual(unlinkedParticipants(), []);
});

const draft = (taskId, evidence, counterpartPersonId = null, status = 'DRAFT') => ({ taskId, evidence, counterpartPersonId, status });

test('한 명만 만난 회의록은 상대방이 빈 확인 전 할 일에만 그 사람을 제안한다', () => {
  const note = { mode: 'FULL', participants: [{ displayName: '이가상', personId: null, resolutionId: 'ir_1' }] };
  const tasks = [draft('t_1', '가'), draft('t_2', '나', 'p_9'), draft('t_3', '다', null, 'CONFIRMED')];
  assert.deepEqual(suggestCounterparts(note, [item('ir_1', 'CONFIRMED', 'p_1')], tasks).map(({ task, personId }) => [task.taskId, personId]), [['t_1', 'p_1']]);
  assert.deepEqual(suggestCounterparts(note, [item('ir_1', 'CANDIDATES', null)], tasks), []);
});

test('여러 명을 만난 회의록은 누구의 할 일인지 추측하지 않는다', () => {
  const note = { mode: 'FULL', participants: [{ displayName: '이가상', personId: 'p_1', resolutionId: 'ir_1' }, { displayName: '박예시', personId: 'p_2', resolutionId: 'ir_2' }] };
  assert.deepEqual(suggestCounterparts(note, [], [draft('t_1', '가')]), []);
});

test('사람별 양식은 그 사람 칸의 근거와 같은 할 일만 제안한다', () => {
  const note = { mode: 'LIGHT', participants: [{ displayName: '이가상', personId: null, resolutionId: 'ir_1' }, { displayName: '박예시', personId: null, resolutionId: 'ir_2' }],
    perPerson: [{ displayName: '이가상', followUp: { text: '자료', evidence: '자료를 보내기로 함' } }, { displayName: '박예시', followUp: null }] };
  const items = [item('ir_1', 'CONFIRMED', 'p_1'), item('ir_2', 'CONFIRMED', 'p_2')];
  assert.deepEqual(suggestCounterparts(note, items, [draft('t_1', '자료를 보내기로 함'), draft('t_2', '다른 근거')]).map(({ task, name }) => [task.taskId, name]), [['t_1', '이가상']]);
  const same = { ...note, perPerson: note.perPerson.map((person) => ({ ...person, followUp: { text: '자료', evidence: '자료를 보내기로 함' } })) };
  assert.deepEqual(suggestCounterparts(same, items, [draft('t_1', '자료를 보내기로 함')]), []);
  assert.deepEqual(suggestCounterparts(note, [item('ir_2', 'CONFIRMED', 'p_2')], [draft('t_1', '자료를 보내기로 함')]), []);
});
