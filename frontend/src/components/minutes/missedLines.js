// 메모에는 있는데 회의록 어느 항목의 근거로도 쓰이지 않은 줄을 규칙으로 찾는다 (LLM을 쓰지 않는다).
// 모든 줄을 알리면 인사말까지 떠서, 구역 제목 아래의 줄과 약속 표현이 있는 줄만 본다.

/** 회의록에 넣을 자리. 고객이 하기로 한 일은 "(고객 측)"을 붙여야 우리 할 일로 배정되지 않는다 (D-023). */
export const TARGETS = [
  { key: 'ours', label: '우리 약속', field: 'commitments' },
  { key: 'customer', label: '고객 약속', field: 'commitments', suffix: ' (고객 측)' },
  { key: 'nextContact', label: '다음 접촉', field: 'nextContact' },
  { key: 'customerRequests', label: '고객 요청', field: 'customerRequests' },
  { key: 'concerns', label: '우려·이슈', field: 'concerns' },
  { key: 'discussion', label: '논의 내용', field: 'discussion' },
];

// 구역 제목 → 넣을 자리. 앞에서부터 맞춰 보므로 "고객이 할 일"이 "고객 요청"보다 먼저 온다.
const SECTIONS = [
  [/^(내가|우리(가|\s*쪽)?|제가|담당자가?)\s*할\s*일$|^우리\s*(약속|할\s*일)$/, 'ours'],
  [/^(상대(방)?(이|가)?|고객(사|이|\s*측)?)\s*할\s*일$|^고객\s*약속$/, 'customer'],
  [/^다음\s*(일정|접촉|미팅|약속)$/, 'nextContact'],
  [/^(고객\s*)?(요청|요구)(\s*사항)?$/, 'customerRequests'],
  [/^(고객\s*)?(우려|걱정|이슈)(\s*사항)?(\s*[·/,]\s*이슈)?$/, 'concerns'],
  [/^논의(\s*내용)?$/, 'discussion'],
];
const PROMISE = /기로(?=\s*(?:함|했|하|[.,)]|$))|(?:주신|준|드린|보낸|보내신)다고|겠다고|까지\s.*(?:보내|전달|송부|제출|회신|공유|드리|알려)/;
const NOTHING = /^(없음|없다|해당\s*없음|특이\s*사항\s*없음|미정|-+)[.]?$/;

const compact = (text) => text.replace(/\s+/g, '');
const withoutBullet = (line) => line.replace(/^\s*(?:[-*•·▪◦→]|\d{1,2}[.)](?!\d)|\(\d{1,2}\))\s*/, '').trim();

/** "[내가 할 일] 내용", "고객 요청: 내용", "[다음 일정]"을 제목과 내용으로 나눈다. 제목이 아니면 null. */
function heading(line) {
  const bracket = /^\s*[[【<(]\s*([^\]】>)]{1,14}?)\s*[\]】>)]\s*[:：]?\s*(.*)$/.exec(line);
  const colon = /^\s*([^:：]{1,12}?)\s*[:：]\s*(.*)$/.exec(line);
  const match = bracket || colon;
  const name = (match ? match[1] : line).trim();
  const target = SECTIONS.find(([pattern]) => pattern.test(name))?.[1] ?? null;
  if (!target && !bracket) return null;
  return { target, rest: match ? match[2].trim() : '' };
}

function sentencesOf(line) {
  return line.split(/(?<=[.!?。])\s+/).map((piece) => piece.trim()).filter((piece) => compact(piece).length >= 4 && !NOTHING.test(piece));
}

/** @returns {{ text: string, target: string|null }[]} target이 null이면 어디에 넣을지 사람이 골라야 한다. */
export function findMissedLines(content, fields) {
  const evidences = Object.values(fields || {}).flat().map((item) => compact(item?.evidence || '')).filter(Boolean);
  const covered = (piece) => {
    const text = compact(piece);
    return evidences.some((evidence) => evidence.includes(text) || (evidence.length >= 6 && text.includes(evidence)));
  };
  const result = [];
  let section = null;
  for (const raw of (content || '').split(/\r?\n/)) {
    const line = withoutBullet(raw);
    if (!line) continue;
    const title = heading(line);
    let body = line;
    if (title) {
      section = title.target;
      body = title.rest;
    }
    for (const piece of sentencesOf(body)) {
      if (!covered(piece) && (section || PROMISE.test(piece)) && !result.some((item) => item.text === piece)) {
        result.push({ text: piece, target: section });
      }
    }
  }
  return result;
}

/** 고른 자리에 넣을 회의록 항목. 내용은 원문 그대로, 근거도 그 줄이다. */
export function toItem(text, targetKey) {
  const target = TARGETS.find((item) => item.key === targetKey);
  return { field: target.field, item: { text: `${text}${target.suffix || ''}`, evidence: text } };
}

/** 할 일이 하나도 만들어지지 않은 약속·다음 접촉. 사람이 항목을 직접 추가하면 생긴다. */
export function itemsWithoutTask(fields, tasks) {
  const evidences = new Set((tasks || []).map((task) => task.evidence));
  return [...(fields?.commitments || []), ...(fields?.nextContact || [])].filter((item) => !evidences.has(item.evidence));
}

// "넣지 않기"로 고른 줄은 이 브라우저에만 기억한다 (데이터가 아니라 화면 안내라서).
const dismissKey = (noteId) => `missedLines:${noteId}`;

export function loadDismissed(noteId) {
  try {
    const saved = JSON.parse(localStorage.getItem(dismissKey(noteId)));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function saveDismissed(noteId, lines) {
  try {
    localStorage.setItem(dismissKey(noteId), JSON.stringify(lines));
  } catch {
    // 저장하지 못해도 이번 화면에서는 숨긴다
  }
}
