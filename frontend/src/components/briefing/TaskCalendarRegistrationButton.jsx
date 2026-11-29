import { useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';
import { registerTaskOnCalendar } from '../../api/briefings';
import { kstDate } from '../morningBundle';
import { calendarRegistrationResult } from './calendarRegistrationResult';

/** onRegistered: 저장된 일정({scheduleDateTime, googleCalendarEventId})을 받는다. 구글에 못 올라가도 앱 일정은 저장된다. */
export function TaskCalendarRegistrationButton({ taskId, dueDate, onRegistered }) {
  // 기한이 지나지 않았으면 날짜만 채워 둔다. 시간은 추측하지 않고 사람이 고른다
  const [date, setDate] = useState(() => (dueDate && dueDate >= kstDate(new Date()) ? dueDate : ''));
  const [time, setTime] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const register = async () => {
    if (!date || !time) {
      setMessage(date ? '시간을 골라 주세요.' : '날짜와 시간을 골라 주세요.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const schedule = await registerTaskOnCalendar(taskId, `${date}T${time}:00`);
      setMessage(calendarRegistrationResult(schedule).message);
      onRegistered?.(schedule);
    } catch (error) {
      setMessage(error.response?.data?.message || '캘린더 등록에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
      <input aria-label="캘린더 등록 날짜" type="date" value={date}
        onChange={(event) => { setDate(event.target.value); setMessage(''); }}
        disabled={saving} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700" />
      <input aria-label="캘린더 등록 시간" type="time" value={time}
        onChange={(event) => { setTime(event.target.value); setMessage(''); }}
        disabled={saving} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700" />
      <button type="button" onClick={register} disabled={saving}
        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:bg-slate-300">
        <CalendarCheck2 className="h-3.5 w-3.5" />{saving ? '등록 중...' : '캘린더에 등록'}
      </button>
      {message && <span className="text-xs text-slate-500">{message}</span>}
    </div>
  );
}
