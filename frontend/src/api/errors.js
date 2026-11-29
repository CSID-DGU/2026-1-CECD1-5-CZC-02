// 사용자에게 뜻이 없는 내부 ID·형식 설명을 뺀다
function withoutInternals(message) {
  if (/<DB PK>|ID 형식이 아닙니다/.test(message)) {
    return '주소가 올바르지 않아요.';
  }
  return String(message).replace(/\s*[:：]\s*(?:t|mn|p|ir|rp|rv|src)_[0-9a-z_]+$/, '');
}

export function getApiErrorMessage(error) {
  const status = error.response?.status;
  const responseBody = error.response?.data;
  const backendMessage = responseBody?.message;
  const backendData = responseBody?.data;
  // 검사에 걸린 칸의 안내가 있으면 그것을 보여 준다
  if (backendMessage === 'Validation failed') {
    const fields = Object.values(backendData || {}).filter((value) => typeof value === 'string');
    return fields.length ? fields.join(' ') : '입력한 값을 확인해 주세요.';
  }
  if (/^(JSON parse error|For input string|Parse attempt failed)/.test(backendMessage || '')) {
    return '입력한 값을 확인해 주세요.';
  }
  if (/^AI Module/.test(backendMessage || '')) {
    return 'AI 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
  }
  const detail = backendData?.message || backendData?.detail || backendData?.errorCode;

  if (backendMessage || detail) {
    return [backendMessage, detail && detail !== backendMessage ? detail : null].filter(Boolean).map(withoutInternals).join(' - ');
  }

  if (status === 400) {
    return '입력한 값을 확인해 주세요.';
  }

  if (status === 401) {
    return '로그인이 만료됐어요. 다시 로그인해 주세요.';
  }

  if (status === 403) {
    return '볼 수 있는 권한이 없어요.';
  }

  if (status === 404) {
    return '찾을 수 없어요.';
  }

  if (status === 500) {
    return '서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.';
  }

  if (status === 502) {
    return 'AI나 외부 서비스에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
  }

  if (error.code === 'ERR_NETWORK') {
    return '서버에 연결하지 못했어요. 서버가 켜져 있는지 확인해 주세요.';
  }

  return error.message || '요청을 처리하지 못했어요.';
}
