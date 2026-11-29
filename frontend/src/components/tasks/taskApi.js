import { api } from '../../api/client.js';

export const TASK_CONFLICT_MESSAGE = '다른 화면에서 이 할 일이 바뀌었어요. 새로고침해서 최신 내용을 본 뒤 다시 저장해 주세요.';

export async function listTasks() { return (await api.get('/api/tasks')).data.data; }
export async function importTasks(noteId) {
  return (await api.post(`/api/tasks/from-note/${encodeURIComponent(noteId)}`)).data.data;
}
/** 사람이 추가한 항목(근거로 지정)만 할 일로 만든다. 이미 만든 할 일은 다시 뽑지 않는다. */
export async function importTaskItems(noteId, evidences) {
  return (await api.post(`/api/tasks/from-note/${encodeURIComponent(noteId)}/items`, { evidences })).data.data;
}
export async function loadTask(id) {
  const response = await api.get(`/api/tasks/${encodeURIComponent(id)}`);
  const etag = response.headers.etag;
  if (!etag) throw new Error('수정 버전을 확인하지 못했어요. 서버 연결을 확인해 주세요.');
  return { task: response.data.data, etag };
}
export async function saveTask(task, etag) {
  return (await api.put(`/api/tasks/${encodeURIComponent(task.taskId)}`, task, { headers: { 'If-Match': etag } })).data.data;
}
export async function createTask(task) { return (await api.post('/api/tasks', task)).data.data; }
/**
 * 화면에서 본 내용(base)이 서버의 지금 내용과 같을 때만 저장한다. 목록을 불러올 때 할 일마다 버전을 따로 받지 않아도 되고,
 * 비교한 뒤에 바뀌는 경우는 서버가 ETag로 막는다(409).
 */
export async function saveUnchanged(next, base, { load = loadTask, save = saveTask } = {}) {
  const { task: current, etag } = await load(next.taskId);
  if (JSON.stringify(current) !== JSON.stringify(base)) throw new Error(TASK_CONFLICT_MESSAGE);
  try {
    return await save(next, etag);
  } catch (error) {
    if (error.response?.status === 409) throw new Error(TASK_CONFLICT_MESSAGE, { cause: error });
    throw error;
  }
}
