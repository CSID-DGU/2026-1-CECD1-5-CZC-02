import test from 'node:test';
import assert from 'node:assert/strict';
import { getApiErrorMessage } from './errors.js';

const failed = (status, message, data = null) => ({ response: { status, data: { message, data } } });

test('messages keep the reason but drop status numbers and internal ids', () => {
  assert.equal(getApiErrorMessage(failed(404, '할 일이 없습니다.')), '할 일이 없습니다.');
  assert.equal(getApiErrorMessage(failed(404, '할 일을 찾을 수 없습니다: t_99999')), '할 일을 찾을 수 없습니다');
  assert.equal(getApiErrorMessage(failed(400, 't_<DB PK> ID가 필요합니다.')), '주소가 올바르지 않아요.');
  assert.equal(getApiErrorMessage(failed(502, 'AI 분석 실패', { message: '시간 초과' })), 'AI 분석 실패 - 시간 초과');
});

test('empty responses get a plain sentence', () => {
  assert.equal(getApiErrorMessage({ response: { status: 500 } }), '서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.');
  assert.match(getApiErrorMessage({ code: 'ERR_NETWORK', message: 'Network Error' }), /서버에 연결하지 못했어요/);
});
