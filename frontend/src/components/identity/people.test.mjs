import test from 'node:test';
import assert from 'node:assert/strict';
import { createPeopleApi } from './peopleApi.js';
import { commitmentRecords, duplicateNames } from './peopleUtils.js';

test('people API preserves paging and abort signal and uses server-owned identity paths', async () => {
  const calls = []; const signal = new AbortController().signal;
  const transport = { get: async (...args) => { calls.push(args); return { data: { data: [] } }; } };
  const api = createPeopleApi(transport);
  await api.list('가상', 2, signal); await api.person('p_17', signal); await api.meetings('p_17', 3, signal);
  assert.deepEqual(calls[0], ['/api/persons', { params: { q: '가상', page: 2, size: 20 }, signal }]);
  assert.equal(calls[1][0], '/api/persons/p_17');
  assert.deepEqual(calls[2], ['/api/persons/p_17/meetings', { params: { page: 3, size: 20 }, signal }]);
});
test('failed history retrieval is not replaced by samples or an empty success', async () => {
  const api = createPeopleApi({ get: async () => { throw new Error('failed'); } });
  await assert.rejects(api.meetings('p_17'), /failed/);
});
test('homonym badges describe only names observed in the current page', () => {
  assert.deepEqual([...duplicateNames([{ name: '가상인물_001' }, { name: ' 가상인물_001 ' }, { name: '가상인물_002' }])], ['가상인물_001']);
});
test('meeting promises retain evidence and never imply an individual owner in multi-party FULL', () => {
  const note = { noteId: 'mn_1', status: 'CONFIRMED', mode: 'FULL', participants: [{ personId: 'p_17' }, { personId: null }],
    fields: { commitments: [{ text: '가상 자료 제공', evidence: '가상 자료를 보내기로 함' }] } };
  const [record] = commitmentRecords([note], 'p_17');
  assert.equal(record.evidence, note.fields.commitments[0].evidence);
  assert.match(record.scope, /개인 귀속 미확인/);
  assert.deepEqual(commitmentRecords([note], 'p_18'), []);
  assert.deepEqual(commitmentRecords([{ ...note, status: 'DRAFT' }], 'p_17'), []);
});
test('LIGHT follow-ups require exact person IDs and do not match display names', () => {
  const followUp = { text: '가상 후속', evidence: '가상 후속을 약속함' };
  const note = { noteId: 'mn_1', status: 'CONFIRMED', mode: 'LIGHT', perPerson: [{ personId: 'p_17', followUp }, { personId: 'p_18', followUp }] };
  assert.equal(commitmentRecords([note], 'p_17').length, 1);
});

test('merge API sends only explicit confirmation and source identity, never spoofed actor metadata', async () => {
  const calls = [];
  const api = createPeopleApi({ post: async (...args) => { calls.push(args); return { data: { data: {} } }; } });
  await api.merge('p_17', 'p_18'); await api.undoMerge('p_17', 'pm_31');
  assert.deepEqual(calls, [
    ['/api/persons/p_17/merges', { sourcePersonId: 'p_18', confirmed: true }],
    ['/api/persons/p_17/merges/pm_31/undo', { confirmed: true }],
  ]);
});
test('only explicit merged IDs expand promise history, preserving original note IDs and evidence', () => {
  const note = { noteId: 'mn_3', status: 'CONFIRMED', mode: 'LIGHT', perPerson: [
    { personId: 'p_18', followUp: { text: '가상 후속', evidence: '가상 후속 근거' } },
    { personId: 'p_19', followUp: { text: '다른 사람 약속', evidence: '다른 근거' } },
  ] };
  assert.equal(commitmentRecords([note], 'p_17').length, 0);
  const result = commitmentRecords([note], ['p_17', 'p_18']);
  assert.equal(result.length, 1); assert.equal(result[0].noteId, 'mn_3'); assert.equal(result[0].evidence, '가상 후속 근거');
  assert.equal(note.perPerson[0].personId, 'p_18');
});
