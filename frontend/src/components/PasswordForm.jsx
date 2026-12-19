import { useState } from 'react';
import { changePassword } from '../api/auth';
import { getApiErrorMessage } from '../api/errors';

const MIN_LENGTH = 8;
const INPUT = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-400';

/** 비밀번호 바꾸기. 설정 화면과, 임시 비밀번호로 처음 로그인했을 때의 화면이 함께 쓴다. */
export function PasswordForm({ currentLabel = '현재 비밀번호', onChanged }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');
    if (next.length < MIN_LENGTH) {
      setError(`새 비밀번호는 ${MIN_LENGTH}자 이상이어야 합니다.`);
      return;
    }
    if (next !== confirm) {
      setError('새 비밀번호가 서로 다릅니다.');
      return;
    }
    try {
      setBusy(true);
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      setMessage('비밀번호를 바꿨어요.');
      onChanged?.();
    } catch (failure) {
      setError(getApiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-sm space-y-3 text-left">
      <label className="block text-sm text-slate-700">
        <span className="mb-1 block">{currentLabel}</span>
        <input type="password" required autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} className={INPUT} />
      </label>
      <label className="block text-sm text-slate-700">
        <span className="mb-1 block">새 비밀번호 ({MIN_LENGTH}자 이상)</span>
        <input type="password" required autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} className={INPUT} />
      </label>
      <label className="block text-sm text-slate-700">
        <span className="mb-1 block">새 비밀번호 확인</span>
        <input type="password" required autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className={INPUT} />
      </label>
      {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
        {busy ? '바꾸는 중...' : '비밀번호 바꾸기'}
      </button>
    </form>
  );
}
