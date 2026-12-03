// 회의록 화면(② 미팅 기록, ③ 확인 화면) 공통 값과 작은 규칙.

// contracts/meeting_note.schema.json의 fields 5문항 (D-009)
export const FIELD_DEFS = [
  { key: 'discussion', label: '논의 내용' },
  { key: 'customerRequests', label: '고객 요청' },
  { key: 'concerns', label: '우려·이슈' },
  { key: 'commitments', label: '약속' },
  { key: 'nextContact', label: '다음 접촉' },
];

// LIGHT 모드 사람별 3칸
export const PER_PERSON_SLOTS = [
  { key: 'status', label: '근황' },
  { key: 'request', label: '요청 사항' },
  { key: 'followUp', label: '후속 조치' },
];

// 양식을 고르면 아래에 한 줄로 알려 준다
export const MODE_HINTS = {
  '': '보통은 그대로 두세요. 여러 명의 이름으로 줄을 시작해 쓰면 사람별 양식, 아니면 일반 회의록으로 정리해요.',
  FULL: '한 고객과의 미팅을 논의 · 고객 요청 · 우려 · 약속 · 다음 접촉 5칸으로 정리해요.',
  LIGHT: '여러 명을 짧게 만났을 때 사람마다 근황 · 요청 사항 · 후속 조치로 정리해요. 후속 조치는 할 일이 돼요.',
};

export const MODE_OPTIONS = [
  { value: '', label: '자동 (메모 모양으로 판단)' },
  { value: 'FULL', label: '일반 회의록 (5문항)' },
  { value: 'LIGHT', label: '여러 명 방문 · 간단 양식 (사람별 3칸)' },
];

export function noteTitle(summaryOrNote) {
  const names = summaryOrNote.participantNames
    || (summaryOrNote.participants || []).map((participant) => participant.displayName);
  if (names && names.length > 0) {
    return names.join(', ');
  }
  return summaryOrNote.location || summaryOrNote.sourceTitle || '미팅 메모';
}

// "2026-10-14T15:00:00" → "10/14 15:00". 시각은 KST, 시간대 표기 없음 (D-007)
export function formatMeetingDateTime(value) {
  if (!value) {
    return '시각 모름';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) {
    return value;
  }
  return `${Number(match[2])}/${Number(match[3])} ${match[4]}:${match[5]}`;
}

// <input type="datetime-local">에 넣는 현재 시각 (분 단위)
export function nowForDateTimeInput() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/**
 * 원문을 줄·문장 단위로 나눈다. 근거(evidence)는 원문 글자 그대로여야 하므로
 * 나눈 조각은 모두 원문의 부분 문자열이다 (앞뒤 공백만 뺌).
 */
export function splitSentences(content) {
  if (!content) {
    return [];
  }
  const sentences = [];
  content.split(/\r?\n/).forEach((line) => {
    line.split(/(?<=[.!?。])\s+/).forEach((piece) => {
      const sentence = piece.trim();
      if (sentence.length >= 2 && !sentences.includes(sentence)) {
        sentences.push(sentence);
      }
    });
  });
  return sentences;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 원문에서 근거 위치를 찾는다. 공백·줄바꿈 차이만 허용한다 (AI 모듈 검증과 같은 기준). */
export function findEvidenceRange(content, evidence) {
  if (!content || !evidence) {
    return null;
  }
  const exact = content.indexOf(evidence);
  if (exact >= 0) {
    return { start: exact, end: exact + evidence.length };
  }
  const words = evidence.trim().split(/\s+/).map(escapeRegExp);
  if (words.length === 0 || !words[0]) {
    return null;
  }
  const match = new RegExp(words.join('\\s+')).exec(content);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

export function cloneFields(fields) {
  return FIELD_DEFS.reduce((result, { key }) => ({ ...result, [key]: [...(fields?.[key] || [])] }), {});
}

// 보관 전에 한 번 묻는 문구 (D-025: 사용자가 결정, 지우지 않고 숨김)
export const ARCHIVE_CONFIRM_MESSAGE = '이 회의록을 보관할까요?\n'
  + '목록·확인 대기함에서 숨겨지고, 미팅 기록의 "보관함"에서 언제든 다시 꺼낼 수 있어요.\n'
  + '지워지지 않고, 이 회의록의 할 일은 그대로 남아요.';

export function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function decidedPersonIds(identityItems) {
  return new Map(identityItems
    .filter(({ resolution }) => resolution?.decision === 'CONFIRMED' && resolution.personId)
    .map(({ resolution }) => [resolution.resolutionId, resolution.personId]));
}

/** 이대로 확정하면 사람 이력에 남지 않는 참석자. 서버가 확정 때 연결하는 기준과 같다. */
export function unlinkedParticipants(participants = [], identityItems = []) {
  const decided = decidedPersonIds(identityItems);
  return participants.filter((participant) => !participant.personId && !decided.has(participant.resolutionId));
}

/**
 * 할 일 카드의 상대방 목록. 회의록 확정 전에는 참석자 personId가 비어 있으므로 저장된 인물 선택도 함께 본다.
 * 목록만 만들고 할 일에 값을 자동으로 넣지는 않는다.
 */
export function reviewPeople(participants = [], identityItems = []) {
  const decided = decidedPersonIds(identityItems);
  const seen = new Set();
  return participants.flatMap((participant) => {
    const personId = participant.personId || decided.get(participant.resolutionId);
    if (!personId || seen.has(personId)) {
      return [];
    }
    seen.add(personId);
    return [{ personId, name: participant.displayName }];
  });
}

/**
 * 상대방이 빈 확인 전 할 일 가운데 누구인지 분명한 것만 고른다.
 * FULL은 참석자 전원이 정해졌고 한 명뿐일 때, LIGHT는 그 사람 칸의 원문 근거와 같은 할 일일 때. 애매하면 비워 둔다.
 */
export function suggestCounterparts(meetingNote, identityItems = [], tasks = []) {
  if (!meetingNote) return [];
  const empty = tasks.filter((task) => task.status === 'DRAFT' && !task.counterpartPersonId);
  const people = reviewPeople(meetingNote.participants, identityItems);
  if (meetingNote.mode !== 'LIGHT') {
    const only = people.length === 1 && unlinkedParticipants(meetingNote.participants, identityItems).length === 0 ? people[0] : null;
    return only ? empty.map((task) => ({ task, personId: only.personId, name: only.name })) : [];
  }
  return empty.flatMap((task) => {
    const cells = (meetingNote.perPerson || []).filter((person) => person.followUp?.evidence === task.evidence);
    if (cells.length !== 1) return [];
    const matches = people.filter((person) => person.name === cells[0].displayName);
    return matches.length === 1 ? [{ task, personId: matches[0].personId, name: matches[0].name }] : [];
  });
}

/**
 * "다음 접촉" 문항에서 나왔고 만나는 일정처럼 보이지만 종류가 정해지지 않은 확인 전 할 일.
 * 종류를 추측해 바꾸지 않고(D-024) 사람에게 물어볼 대상만 고른다.
 */
export function meetingQuestions(meetingNote, tasks = []) {
  const contacts = meetingNote?.fields?.nextContact || [];
  return tasks.filter((task) => task.status === 'DRAFT' && task.taskType === 'NONE'
    && contacts.some((item) => item.evidence === task.evidence && task.content.startsWith(item.text))
    && /회의|미팅|면담|만나|만남|뵙|방문|화상/.test(task.content)
    && !/내부|사내|우리\s*팀|팀\s*회의/.test(task.content)).map((task) => task.taskId);
}
