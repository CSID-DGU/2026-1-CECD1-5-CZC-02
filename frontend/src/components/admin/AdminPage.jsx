import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changeUserAccess, createUser, listUsers, resetUserPassword } from '../../api/admin';
import { getMe } from '../../api/auth';
import { getApiErrorMessage } from '../../api/errors';
import { ContactAlertPanel } from './ContactAlertPanel';

const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm';
const INPUT = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-400';
const EMPTY_FORM = { email: '', name: '', admin: false };

function TemporaryPassword({ issued, onClose }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(issued.temporaryPassword);
      setCopied(true);
    } catch {
      // http로 접속하면 브라우저가 복사를 막는다. 글자를 골라 복사하면 된다
      setCopied(false);
    }
  };

  return (
    <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p><b>{issued.user.name}</b> ({issued.user.email})의 임시 비밀번호예요. <b>지금 한 번만 보이니</b> 본인에게 직접 알려 주세요.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="select-all rounded bg-white px-3 py-1.5 text-base font-semibold tracking-wider text-slate-900">{issued.temporaryPassword}</code>
        {window.isSecureContext && <button type="button" onClick={copy} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold">{copied ? '복사했어요' : '복사'}</button>}
        <button type="button" onClick={onClose} className="rounded-lg px-3 py-1.5 text-xs font-semibold hover:underline">닫기</button>
      </div>
      <p className="mt-2 text-xs">처음 로그인하면 새 비밀번호로 바꾸게 돼요.</p>
    </div>
  );
}

function UserPanel() {
  const [users, setUsers] = useState(null);
  const [me, setMe] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [issued, setIssued] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    Promise.all([listUsers(), getMe()])
      .then(([rows, current]) => { if (!ignore) { setUsers(rows); setMe(current); } })
      .catch((failure) => {
        if (ignore) return;
        // 관리자가 아닌 사람이 주소를 직접 열었을 때
        if (failure.response?.status === 403) navigate('/today', { replace: true });
        else setError(getApiErrorMessage(failure));
      });
    return () => { ignore = true; };
  }, [navigate]);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setUsers(await listUsers());
      return true;
    } catch (failure) {
      setError(getApiErrorMessage(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = async (event) => {
    event.preventDefault();
    if (await run(async () => setIssued(await createUser(form)))) setForm(EMPTY_FORM);
  };

  const reset = (user) => {
    if (!window.confirm(`${user.name}의 비밀번호를 임시 비밀번호로 바꿀까요? 지금 쓰는 비밀번호와 로그인은 바로 끊겨요.`)) return;
    run(async () => setIssued(await resetUserPassword(user.id)));
  };

  const change = (user, access) => {
    if (access.active === false && !window.confirm(`${user.name}의 사용을 중지할까요? 바로 로그아웃되고, 기록은 그대로 남아요.`)) return;
    run(() => changeUserAccess(user.id, { admin: user.role === 'ADMIN', active: user.status === 'ACTIVE', ...access }));
  };

  return (
    <section className={CARD} aria-label="계정 관리">
      <h2 className="text-lg font-bold text-slate-900">계정 관리</h2>
      <p className="mb-4 mt-1 text-sm text-slate-500">계정마다 회의록·할 일·사람 기록이 따로 보관돼요. 로그인 이메일은 미접촉 알림을 받는 주소로도 쓰여요.</p>

      {issued && <TemporaryPassword issued={issued} onClose={() => setIssued(null)} />}
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={create} className="mb-5 grid items-end gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-[1.4fr_1fr_auto_auto]">
        <label className="text-xs font-medium text-slate-600">이메일
          <input type="email" required maxLength={255} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={`${INPUT} mt-1`} />
        </label>
        <label className="text-xs font-medium text-slate-600">이름
          <input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={`${INPUT} mt-1`} />
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-sm text-slate-700">
          <input type="checkbox" checked={form.admin} onChange={(event) => setForm({ ...form, admin: event.target.checked })} />관리자
        </label>
        <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">계정 만들기</button>
      </form>

      {!users && !error && <p className="text-sm text-slate-500">불러오는 중이에요.</p>}
      {users && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 pr-3 font-medium">이름</th><th className="py-2 pr-3 font-medium">이메일</th>
                <th className="py-2 pr-3 font-medium">권한</th><th className="py-2 pr-3 font-medium">상태</th><th className="py-2 font-medium">관리</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const active = user.status === 'ACTIVE';
                const admin = user.role === 'ADMIN';
                const self = user.id === me?.id;
                return (
                  <tr key={user.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 pr-3 font-semibold text-slate-800">{user.name}{self && <span className="ml-1 text-xs font-normal text-slate-400">(나)</span>}</td>
                    <td className="break-all py-2.5 pr-3 text-slate-600">{user.email}</td>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-slate-600">{admin ? '관리자' : '일반'}</td>
                    <td className="whitespace-nowrap py-2.5 pr-3">
                      <span className={active ? 'text-emerald-700' : 'text-slate-400'}>{active ? '사용 중' : '중지'}</span>
                      {active && user.mustChangePassword && <span className="ml-1 text-xs text-amber-700">임시 비밀번호</span>}
                    </td>
                    <td className="whitespace-nowrap py-2.5">
                      {self ? <span className="text-xs text-slate-400">내 비밀번호는 설정에서 바꿔요</span> : (
                        <span className="flex gap-3 text-xs font-semibold text-blue-600">
                          <button type="button" disabled={busy} onClick={() => reset(user)} className="hover:underline disabled:opacity-40">비밀번호 재설정</button>
                          <button type="button" disabled={busy} onClick={() => change(user, { admin: !admin })} className="hover:underline disabled:opacity-40">{admin ? '관리자 해제' : '관리자로 지정'}</button>
                          <button type="button" disabled={busy} onClick={() => change(user, { active: !active })} className={`hover:underline disabled:opacity-40 ${active ? 'text-red-600' : ''}`}>{active ? '사용 중지' : '다시 사용'}</button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** 관리자 화면: 계정과 미접촉 알림. 권한 검사는 서버가 한다. */
export function AdminPage() {
  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <UserPanel />
        <ContactAlertPanel />
      </div>
    </div>
  );
}
