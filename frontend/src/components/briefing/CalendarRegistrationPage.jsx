import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getConfirmedTasks } from '../../api/briefings';
import { getApiErrorMessage } from '../../api/errors';
import { kstDate } from '../morningBundle';
import { shortDate } from '../today/todayUtils';
import { TaskCalendarRegistrationButton } from './TaskCalendarRegistrationButton';
import { taskTypeLabel } from './taskTypeLabel';

function scheduleText(task) {
  if (!task.meetingAt) return null;
  const when = `${shortDate(task.meetingAt.slice(0, 10))} ${task.meetingAt.slice(11, 16)}`;
  return task.onCalendar ? `캘린더에 등록됨 · ${when}` : `앱 일정만 저장됨 · ${when}`;
}

/** 확정한 할 일을 사람이 고른 시간으로 캘린더에 올린다. 기한이 먼 할 일도 여기서 등록한다. */
export function CalendarRegistrationPage() {
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => getConfirmedTasks(kstDate(new Date()))
    .then((response) => {
      setTasks([...response.items].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999')));
      setError('');
    })
    .catch((failure) => setError(getApiErrorMessage(failure))), []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="h-full overflow-y-auto p-6 text-left">
      <div className="mx-auto max-w-4xl space-y-4">
        <Link to="/today" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline"><ArrowLeft className="h-4 w-4" />오늘</Link>
        <p className="text-sm text-slate-500">확정한 할 일만 보여요. 시간은 직접 골라야 하고, 자동으로 등록하지 않아요.</p>
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">할 일을 불러오지 못했어요. {error}</p>}
        {!tasks && !error && <p className="flex items-center text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" />불러오는 중이에요.</p>}
        {tasks?.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">등록할 확정 할 일이 없어요.</p>}
        <ul className="space-y-3">
          {tasks?.map((task) => (
            <li key={task.taskId} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="break-words text-sm font-semibold text-slate-800">{task.content}</p>
              <p className="mt-1 text-xs text-slate-500">
                {[task.taskType !== 'NONE' && taskTypeLabel(task.taskType), task.counterpartName || '상대방 미정',
                  task.dueDate ? `기한 ${shortDate(task.dueDate)}` : '기한 없음'].filter(Boolean).join(' · ')}
              </p>
              {scheduleText(task) && <p className={`mt-1 text-xs font-semibold ${task.onCalendar ? 'text-emerald-700' : 'text-amber-700'}`}>{scheduleText(task)}</p>}
              {!task.onCalendar && <TaskCalendarRegistrationButton taskId={task.taskId} dueDate={task.dueDate} onRegistered={load} />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
