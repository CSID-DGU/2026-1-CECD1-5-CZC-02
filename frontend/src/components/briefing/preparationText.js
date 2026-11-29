export const SUMMARY_LABELS = { DISCUSSION: '논의', REQUEST: '고객 요청', CONCERN: '우려', STATUS: '현황' };
export const QUESTION_PREFIX = { NO_REPLY: '답을 들었는지:', CONCERN: '우려가 풀렸는지:' };

function monthDay(dateTime) {
  return `${Number(dateTime.slice(5, 7))}/${Number(dateTime.slice(8, 10))}`;
}

/** "11/20 회의록". 시각을 모르면 추측하지 않고 "날짜 미기록"으로 둔다. */
export function sourceLabel(source) {
  return `${source.occurredAt ? monthDay(source.occurredAt) : '날짜 미기록'} ${source.mail ? '메일 회의록' : '회의록'}`;
}

export function contactText(contacts) {
  const total = contacts.meetings + contacts.mails;
  if (total === 0) return '확정된 지난 기록이 없어요';
  const last = contacts.lastAt ? ` · 마지막 ${monthDay(contacts.lastAt)}` : '';
  return `지난 기록 ${total}건 (미팅 ${contacts.meetings}, 메일 ${contacts.mails})${last}`;
}

/** 앞으로의 미팅을 오늘 / 내일 / 그 뒤로 나누고, 미팅이 아닌 일은 내일까지인 것만 준비 목록에 둔다. */
export function groupPreparation(items, today, tomorrow) {
  const meetings = items.filter((task) => task.meeting && task.dueDate && task.dueDate >= today)
    .sort((a, b) => (a.meetingAt || a.dueDate).localeCompare(b.meetingAt || b.dueDate));
  return {
    meetings: [
      ['오늘', meetings.filter((task) => task.dueDate === today)],
      ['내일', meetings.filter((task) => task.dueDate === tomorrow)],
      ['그 뒤', meetings.filter((task) => task.dueDate > tomorrow)],
    ].filter(([, tasks]) => tasks.length > 0),
    others: items.filter((task) => !task.meeting && task.dueDate && task.dueDate <= tomorrow)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  };
}
