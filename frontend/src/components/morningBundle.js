// 아침 묶음 브리핑의 내용 만들기. 시간·날짜는 KST로 판단한다 (D-007).
const MAX_ITEMS = 6;

function kstParts(now) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

export function kstDate(now) {
  const { year, month, day } = kstParts(now);
  return `${year}-${month}-${day}`;
}

export function isPastMorningTime(now, morningTime) {
  const { hour, minute } = kstParts(now);
  return `${hour}:${minute}` >= morningTime;
}

// 항목 종류마다 색을 다르게 보여 준다. 색은 오늘 화면의 숫자 칸과 같게 맞춘다.
export const BUNDLE_TONES = {
  overdue: 'red',
  schedule: 'emerald',
  dueToday: 'blue',
  tomorrow: 'violet',
  pending: 'amber',
};

function taskItems(tasks, label, group) {
  return (tasks || []).map((task) => ({
    id: `${label}:${task.taskId}`,
    dateTime: '',
    title: task.content,
    meta: task.dueDate ? `${label} · ${task.dueDate}` : label,
    group,
    tag: label,
  }));
}

/** 알릴 것이 없으면 null. 할 일 ID·종류 코드 같은 내부 값은 넣지 않는다. */
export function buildMorningBundle(briefing, schedules, today) {
  const overdue = briefing?.overdue || [];
  const dueToday = briefing?.dueToday || [];
  const tomorrow = briefing?.tomorrowPreparation || [];
  const pending = briefing?.pendingConfirmation || [];
  const todaySchedules = (schedules || [])
    .filter((schedule) => schedule.status !== 'CANCELED' && schedule.scheduleDateTime?.startsWith(today))
    .sort((left, right) => left.scheduleDateTime.localeCompare(right.scheduleDateTime))
    .map((schedule) => ({
      id: `schedule:${schedule.scheduleId}`,
      dateTime: schedule.scheduleDateTime,
      title: schedule.title || '일정',
      meta: `오늘 일정 · ${schedule.scheduleDateTime.slice(11, 16)}`,
      group: 'schedule',
      tag: '오늘 일정',
    }));
  const all = [
    ...taskItems(overdue, '기한 지남', 'overdue'),
    ...todaySchedules,
    ...taskItems(dueToday, '오늘 기한', 'dueToday'),
    ...taskItems(tomorrow, '내일 준비', 'tomorrow'),
    ...taskItems(pending, '확인 전', 'pending'),
  ];
  if (all.length === 0) {
    return null;
  }
  const items = all.slice(0, MAX_ITEMS);
  if (all.length > MAX_ITEMS) {
    items.push({ id: 'more', dateTime: '', title: `외 ${all.length - MAX_ITEMS}건`, meta: '오늘 화면에서 전체 보기' });
  }
  const counts = [
    ['overdue', '기한 지남', overdue.length],
    ['schedule', '오늘 일정', todaySchedules.length],
    ['dueToday', '오늘 기한', dueToday.length],
    ['tomorrow', '내일 준비', tomorrow.length],
    ['pending', '확인 전 할 일', pending.length],
  ].filter(([, , count]) => count > 0).map(([group, label, count]) => ({ group, label, count }));
  return {
    heading: '아침 묶음 브리핑',
    label: '오늘 챙길 일',
    title: counts.map(({ label, count }) => `${label} ${count}`).join(' · '),
    counts,
    items,
  };
}
