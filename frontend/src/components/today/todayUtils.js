// 오늘 화면의 날짜·묶음 계산. 날짜는 KST 문자열(YYYY-MM-DD)로만 다룬다 (D-007).
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function weekdayOf(date) {
  const [year, month, day] = date.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/** "11/30 (월)" */
export function shortDate(date) {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} (${weekdayOf(date)})`;
}

/** 오늘부터 7일. 달력의 "이번 주"로 자르면 주말에 내일 미팅이 안 보인다. */
export function nextSevenDays(date) {
  return Array.from({ length: 7 }, (_, index) => addDays(date, index));
}

/** 연락이 뜸한 고객 한 줄: 마지막 미팅일, 없으면 등록일 */
export function contactGapText(gap) {
  return gap.lastMetOn
    ? `마지막 미팅 ${shortDate(gap.lastMetOn)} · ${gap.daysSince}일 전`
    : `미팅 기록 없음 · ${shortDate(gap.baseDate)} 등록`;
}

export function dueLabel(dueDate, today) {
  if (!dueDate) return { text: '기한 없음', tone: 'gray' };
  const left = daysBetween(today, dueDate);
  if (left < 0) return { text: `${-left}일 지남`, tone: 'red' };
  if (left === 0) return { text: '오늘', tone: 'amber' };
  if (left === 1) return { text: '내일', tone: 'violet' };
  return { text: `${shortDate(dueDate)}까지`, tone: 'gray' };
}

/** 하루 칸에 보일 것: 일정(시각순) 다음에 기한. 캘린더에 올린 할 일은 일정으로만 보인다. */
export function dayItems(date, schedules, tasks) {
  const events = (schedules || [])
    .filter((schedule) => schedule.status !== 'CANCELED' && schedule.scheduleDateTime?.startsWith(date))
    .sort((left, right) => left.scheduleDateTime.localeCompare(right.scheduleDateTime))
    .map((schedule) => ({ key: `s${schedule.scheduleId}`, kind: 'schedule', text: `${schedule.scheduleDateTime.slice(11, 16)} ${schedule.title || '일정'}` }));
  const dues = (tasks || [])
    .filter((task) => task.dueDate === date && !(task.meetingAt || '').startsWith(date))
    .map((task) => ({ key: task.taskId, kind: task.meeting ? 'meeting' : 'due', text: task.meeting ? task.content : `기한: ${task.content}` }));
  return [...events, ...dues];
}

/** 내일 미팅을 먼저, 없으면 앞으로 7일 안의 가장 가까운 미팅. */
export function nextMeetings(tasks, today) {
  const upcoming = (tasks || [])
    .filter((task) => task.meeting && task.dueDate && task.dueDate >= today)
    .sort((left, right) => (left.meetingAt || left.dueDate).localeCompare(right.meetingAt || right.dueDate));
  const tomorrow = addDays(today, 1);
  const items = upcoming.filter((task) => task.dueDate === tomorrow);
  if (items.length > 0) return { title: '내일 미팅 준비', items };
  return { title: '다음 미팅 준비', items: upcoming.filter((task) => task.dueDate <= addDays(today, 7)).slice(0, 2) };
}

/** 회의록 초안, 그 회의록에 딸리지 않은 할 일 초안, 확인 전 이력서. 불러오지 못한 값은 null. */
export function pendingSummary(notes, tasks, talents) {
  const noteIds = new Set((notes || []).map((note) => note.noteId));
  const drafts = tasks?.filter((task) => task.status === 'DRAFT');
  const others = drafts?.filter((task) => !noteIds.has(task.noteId)).length ?? null;
  const values = [notes?.length ?? null, others, talents?.length ?? null];
  return {
    notes: values[0],
    noteTasks: drafts ? drafts.length - others : null,
    otherTasks: values[1],
    talents: values[2],
    total: values.every((value) => value === null) ? null : values.reduce((sum, value) => sum + (value || 0), 0),
  };
}
