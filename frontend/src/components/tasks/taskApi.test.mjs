import test from 'node:test';
import assert from 'node:assert/strict';
import { TASK_CONFLICT_MESSAGE, saveUnchanged } from './taskApi.js';

const base = { taskId: 't_1', content: '가상 업무', dueDate: null };

test('saves with the current version when nothing changed since it was shown', async () => {
  const saved = [];
  await saveUnchanged({ ...base, content: '고친 내용' }, base, { load: async () => ({ task: { ...base }, etag: '"v1"' }), save: async (...args) => { saved.push(args); } });
  assert.deepEqual(saved, [[{ ...base, content: '고친 내용' }, '"v1"']]);
});

test('refuses to overwrite a change made elsewhere', async () => {
  let called = false;
  await assert.rejects(saveUnchanged({ ...base, content: '고친 내용' }, base,
    { load: async () => ({ task: { ...base, dueDate: '2026-12-09' }, etag: '"v2"' }), save: async () => { called = true; } }), { message: TASK_CONFLICT_MESSAGE });
  assert.equal(called, false);
});

test('a race after the comparison is still refused by the server', async () => {
  const conflict = Object.assign(new Error('409'), { response: { status: 409 } });
  await assert.rejects(saveUnchanged(base, base, { load: async () => ({ task: base, etag: '"v1"' }), save: async () => { throw conflict; } }), { message: TASK_CONFLICT_MESSAGE });
  const other = Object.assign(new Error('500'), { response: { status: 500 } });
  await assert.rejects(saveUnchanged(base, base, { load: async () => ({ task: base, etag: '"v1"' }), save: async () => { throw other; } }), other);
});
