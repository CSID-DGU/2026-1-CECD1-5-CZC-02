import { getApiErrorMessage } from '../../api/errors.js';
export const TASK_TYPES = {
  MEETING_PREP: '미팅 준비', VISIT_PREP: '방문·출장 준비', CONTRACT_PREP: '계약 준비',
  RENEWAL_INTERVIEW: '만료 대응 면담', PROPOSAL_SUBMISSION: '제안서·인력 제출',
  REJECTION_NOTICE: '미채택 통보', DOC_COLLECTION: '서류 회수', END_EVALUATION: '종료 평가',
  PROFITABILITY_REVIEW: '수익성 검토', SOURCING_START: '인력 소싱 착수', NONE: '해당 없음',
};
export const MEETING_TASK_TYPES = ['MEETING_PREP', 'VISIT_PREP', 'RENEWAL_INTERVIEW'];
export const STATUS_LABELS = { DRAFT: '확인 전', CONFIRMED: '할 일', DONE: '완료', CANCELLED: '취소' };
export const NEXT_STATUSES = {
  DRAFT: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['DONE', 'CANCELLED'], DONE: ['CONFIRMED'], CANCELLED: [],
};
export function kstToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function filterTasks(tasks, filters, today = kstToday()) {
  return tasks.filter(task => {
    if (filters.mine && (!filters.currentUserId || task.assignee !== filters.currentUserId)) return false;
    if (filters.person && task.counterpartPersonId !== filters.person) return false;
    if (filters.type && task.taskType !== filters.type) return false;
    if (filters.due === 'unknown' && task.dueDate !== null) return false;
    if (filters.due === 'today' && task.dueDate !== today) return false;
    if (filters.due === 'overdue' && (!task.dueDate || task.dueDate >= today || ['DONE', 'CANCELLED'].includes(task.status))) return false;
    return true;
  });
}
export function editedDocument(task, changes) {
  const next = { ...task, ...changes };
  if (next.dueDate !== task.dueDate) next.dueDateIsDefault = false;
  return next;
}
export function errorMessage(error) {
  return getApiErrorMessage(error || {});
}

export function assigneeLabel(assignee, currentUserId) {
  if (!assignee) return '미정';
  if (assignee === currentUserId) return '나';
  return assignee.startsWith('user_') ? '다른 담당자' : assignee;
}
export function counterpartLabel(personId, people) {
  if (!personId) return '상대방 미정';
  return people.find(person => person.personId === personId)?.name || '이름 확인 필요';
}
export function dueText(dueDate, today, status) {
  if (!dueDate) return { text: '기한 없음', late: false };
  const late = dueDate < today && ['DRAFT', 'CONFIRMED'].includes(status);
  return { text: `${Number(dueDate.slice(5, 7))}/${Number(dueDate.slice(8, 10))}까지${late ? ' · 지남' : ''}`, late };
}
/** 다음에 만날 미팅: 확정했고 아직 지나지 않은 미팅성 할 일 중 가장 가까운 것. */
export function nextMeetingTask(tasks, today) {
  return tasks.filter(task => task.status === 'CONFIRMED' && MEETING_TASK_TYPES.includes(task.taskType) && task.dueDate && task.dueDate >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] || null;
}
/** 열린 일 먼저(기한순), 그다음 확인 전, 완료. 취소는 뺀다. */
export function sortForPerson(tasks) {
  const order = { CONFIRMED: 0, DRAFT: 1, DONE: 2 };
  return tasks.filter(task => task.status in order)
    .sort((a, b) => order[a.status] - order[b.status] || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
}

/** 할 일 칸의 순서: 기한이 이른 것 먼저, 기한을 모르는 것은 뒤. 끝난 일은 최근 것 먼저(받은 순서 그대로). */
export function sortForColumn(tasks, status) {
  if (['DONE', 'CANCELLED'].includes(status)) return tasks;
  return [...tasks].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
}
