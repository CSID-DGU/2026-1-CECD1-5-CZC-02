import { useEffect, useState } from 'react';
import { getContactAlertSettings, sendTestMail, updateContactAlertSettings } from '../../api/admin';
import { getApiErrorMessage } from '../../api/errors';

const INPUT = 'rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-400';

function toForm(settings) {
  return {
    mailEnabled: settings.mailEnabled,
    firstMonths: String(settings.firstMonths),
    secondMonths: String(settings.secondMonths),
    sendTime: settings.sendTime,
    recipients: settings.secondRecipients.join('\n'),
  };
}

/** 미팅 기록이 끊긴 고객을 사내 메일로 알리는 설정. 고객에게 나가는 메일이 아니다. */
export function ContactAlertPanel() {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    getContactAlertSettings()
      .then((loaded) => { if (!ignore) { setSettings(loaded); setForm(toForm(loaded)); } })
      .catch((failure) => { if (!ignore) setError(getApiErrorMessage(failure)); });
    return () => { ignore = true; };
  }, []);

  const run = async (action, done) => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await action();
      setMessage(done);
    } catch (failure) {
      setError(getApiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const save = (event) => {
    event.preventDefault();
    run(async () => {
      const saved = await updateContactAlertSettings({
        mailEnabled: form.mailEnabled,
        firstMonths: Number(form.firstMonths),
        secondMonths: Number(form.secondMonths),
        sendTime: form.sendTime,
        secondRecipients: form.recipients.split('\n'),
      });
      setSettings(saved);
      setForm(toForm(saved));
    }, '저장했어요.');
  };

  const change = (name) => (event) => {
    setMessage('');
    setForm({ ...form, [name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm" aria-label="미접촉 알림">
      <h2 className="text-lg font-bold text-slate-900">미접촉 알림</h2>
      <p className="mb-4 mt-1 text-sm text-slate-500">
        확정한 회의록 기준으로 한동안 만난 기록이 없는 고객을 찾아 알려요. 담당자의 &quot;오늘&quot; 화면에는 항상 보이고, 메일은 여기서 켰을 때만 사내 주소로 나가요.
      </p>

      {settings && !settings.mailConfigured && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          메일 서버 설정이 없어 지금은 메일이 나가지 않아요. 서버의 <code>.env</code> 파일에 <code>MAIL_HOST</code> 등을 채우고 다시 시작하면 돼요.
        </p>
      )}

      {form && (
        <form onSubmit={save} className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input type="checkbox" checked={form.mailEnabled} onChange={change('mailEnabled')} />메일로도 알리기
          </label>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-700">
            <label>첫 번째 알림 <input type="number" min="1" max="24" required value={form.firstMonths} onChange={change('firstMonths')} className={`${INPUT} mx-1 w-18`} />개월 → 담당자</label>
            <label>두 번째 알림 <input type="number" min="2" max="24" required value={form.secondMonths} onChange={change('secondMonths')} className={`${INPUT} mx-1 w-18`} />개월 → 담당자 + 아래 주소</label>
            <label>보내는 시각 <input type="time" required value={form.sendTime} onChange={change('sendTime')} className={`${INPUT} ml-1`} /></label>
          </div>
          <label className="block text-sm text-slate-700">두 번째 알림을 함께 받을 메일 주소 (한 줄에 하나, 예: 대표·본부장)
            <textarea rows={3} value={form.recipients} onChange={change('recipients')} className={`${INPUT} mt-1 block w-full max-w-md`} />
          </label>
          <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
            <li>하루 한 번, 받는 사람마다 한 통으로 묶어 보내요. 주말과 공휴일에는 보내지 않고 다음 영업일에 보내요.</li>
            <li>같은 고객은 단계마다 한 번만 알려요. 새 회의록을 확정하면 처음부터 다시 세요.</li>
            <li>메일에는 고객 이름·회사와 담당자 이름이 들어가요. 사내 주소만 등록해 주세요.</li>
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">저장</button>
            <button type="button" disabled={busy || !settings.mailConfigured} onClick={() => run(sendTestMail, '내 로그인 주소로 시험 메일을 보냈어요.')} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">시험 메일 보내기</button>
            {settings.lastRunAt && <span className="text-xs text-slate-500">마지막 발송 {settings.lastRunAt.slice(0, 16).replace('T', ' ')} · {settings.lastRunResult}</span>}
          </div>
        </form>
      )}
      {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </section>
  );
}
