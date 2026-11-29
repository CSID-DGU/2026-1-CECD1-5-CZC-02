import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { findMissedLines, itemsWithoutTask, toItem } from './missedLines.js';

const EMPTY = { discussion: [], customerRequests: [], concerns: [], commitments: [], nextContact: [] };
const fields = (evidences) => ({ ...EMPTY, commitments: evidences.map((evidence) => ({ text: evidence, evidence })) });
const MEMO = `가상전자 이가상 부장과 미팅
[고객 요청]
후보 프로필을 먼저 받아 보고 싶다고 함
[내가 할 일]
- 계약서 초안은 12월 1일까지 보내기로 함
[상대가 할 일]
투입 시기는 내부 검토 후 다시 알려 주기로 함
[다음 일정]
12월 2일 오후 2시에 다시 미팅하기로 함`;

test('구역 아래에서 빠진 줄만 넣을 자리와 함께 찾는다', () => {
  const found = findMissedLines(MEMO, fields(['후보 프로필을 먼저 받아 보고 싶다고 함', '계약서 초안은 12월 1일까지 보내기로 함', '12월 2일 오후 2시에 다시 미팅하기로 함']));
  assert.deepEqual(found, [{ text: '투입 시기는 내부 검토 후 다시 알려 주기로 함', target: 'customer' }]);
});

test('인사말 같은 구역 밖의 줄은 알리지 않는다', () => {
  assert.equal(findMissedLines(MEMO, EMPTY).some((line) => line.text.includes('부장과 미팅')), false);
  assert.deepEqual(findMissedLines(MEMO, EMPTY).map((line) => line.target), ['customerRequests', 'ours', 'customer', 'nextContact']);
});

test('모든 줄이 쓰였으면 알리지 않는다. 공백·줄바꿈 차이는 같은 문장으로 본다', () => {
  assert.deepEqual(findMissedLines('[내가 할 일]\n견적서를  12/3까지 보내기로 함', fields(['견적서를 12/3까지 보내기로 함'])), []);
});

test('제목 줄에 내용을 이어 쓴 메모와 콜론 제목도 읽는다', () => {
  assert.deepEqual(findMissedLines('[내가 할 일] 다음 주 금요일까지 견적서 전달\n고객 요청: 견적서를 보내 달라고 함', EMPTY), [
    { text: '다음 주 금요일까지 견적서 전달', target: 'ours' },
    { text: '견적서를 보내 달라고 함', target: 'customerRequests' },
  ]);
});

test('구역이 없는 메모는 약속 표현만 찾고, 넣을 자리는 추측하지 않는다', () => {
  assert.deepEqual(findMissedLines('예시물산 통화. 단가가 부담된다고 함. 자료는 내일 보내드리기로', EMPTY), [{ text: '자료는 내일 보내드리기로', target: null }]);
  assert.deepEqual(findMissedLines('견적서 보내기로 한 건 이제 필요 없다고 하심', EMPTY), []);
});

test('모르는 제목이 나오면 앞 구역을 이어 가지 않는다', () => {
  assert.deepEqual(findMissedLines('[내가 할 일]\n견적서 송부\n[참고]\n주차는 지하 2층', EMPTY), [{ text: '견적서 송부', target: 'ours' }]);
});

test('"없음"과 빈 원문은 알리지 않는다', () => {
  assert.deepEqual(findMissedLines('[우려]\n없음\n[다음 일정]\n-', EMPTY), []);
  assert.deepEqual(findMissedLines('', EMPTY), []);
  assert.deepEqual(findMissedLines(null, null), []);
});

test('고객 약속은 우리 할 일로 배정되지 않게 (고객 측)을 붙이고 근거는 원문 그대로 둔다', () => {
  assert.deepEqual(toItem('다시 알려 주기로 함', 'customer'), { field: 'commitments', item: { text: '다시 알려 주기로 함 (고객 측)', evidence: '다시 알려 주기로 함' } });
  assert.deepEqual(toItem('견적서 송부', 'ours').item.text, '견적서 송부');
});

test('찾은 줄은 항상 원문의 부분 문자열이다 (근거로 쓸 수 있어야 한다)', () => {
  for (const line of findMissedLines('  1. [내가 할 일]\n • 자료는 12/3(목)까지 보내기로 함\n  - 2안은 다음 주에 공유하기로 함', EMPTY)) {
    assert.ok('  1. [내가 할 일]\n • 자료는 12/3(목)까지 보내기로 함\n  - 2안은 다음 주에 공유하기로 함'.includes(line.text));
  }
});

test('할 일이 없는 약속·다음 접촉만 고른다', () => {
  const note = { ...EMPTY, commitments: [{ text: 'a', evidence: 'A' }, { text: 'b', evidence: 'B' }], nextContact: [{ text: 'c', evidence: 'C' }], concerns: [{ text: 'd', evidence: 'D' }] };
  assert.deepEqual(itemsWithoutTask(note, [{ evidence: 'A' }, { evidence: 'C', status: 'CANCELLED' }]).map((item) => item.text), ['b']);
});

test('정답 회의록이 있는 가짜 메모에서는 잘못 울리지 않는다', () => {
  const root = new URL('../../../../ai-module/eval/minutes/', import.meta.url);
  for (const dir of ['', 'dev_memo/']) {
    for (const file of readdirSync(new URL(`${dir}memos/`, root)).filter((name) => /^d?m\d+\.txt$/.test(name))) {
      const gold = JSON.parse(readFileSync(new URL(`${dir}gold/${file.replace('.txt', '.json')}`, root), 'utf8'));
      if (gold.mode === 'LIGHT') continue;
      assert.deepEqual(findMissedLines(readFileSync(new URL(`${dir}memos/${file}`, root), 'utf8'), gold.fields), [], file);
    }
  }
});
