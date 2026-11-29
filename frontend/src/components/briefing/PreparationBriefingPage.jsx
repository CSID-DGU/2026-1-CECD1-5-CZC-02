import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { getConfirmedTasks } from '../../api/briefings';
import { getApiErrorMessage } from '../../api/errors';
import { kstDate } from '../morningBundle';
import { addDays, dueLabel, shortDate } from '../today/todayUtils';
import { groupPreparation } from './preparationText';
import { taskTypeLabel } from './taskTypeLabel';

const TONES = { red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-700', violet: 'bg-violet-50 text-violet-700', gray: 'bg-slate-100 text-slate-600' };

function Badge({ tone, children }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONES[tone]}`}>{children}</span>;
}

function MeetingItem({ task, today }) {
  const due = dueLabel(task.dueDate, today);
  return (
    <li>
      <Link to={`/briefing/preparation/${task.taskId}`} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-violet-700">{shortDate(task.dueDate)}{task.meetingAt ? ` ${task.meetingAt.slice(11, 16)}` : ' · 시간 등록 전'}</p>
          <p className="mt-0.5 break-words text-base font-bold text-slate-800">{task.content}</p>
          <p className="mt-0.5 text-xs text-slate-500">{task.counterpartName || '상대방 미정 · 확인 필요'}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
          <Badge tone="violet">{taskTypeLabel(task.taskType)}</Badge>
          <Badge tone={due.tone}>{due.text}</Badge>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** 다가오는 미팅 목록과, 내일까지 준비할 다른 할 일. */
export function PreparationBriefingPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const today = kstDate(new Date());

  useEffect(() => {
    let ignore = false;
    getConfirmedTasks(today)
      .then((response) => { if (!ignore) setItems(response.items); })
      .catch((failure) => { if (!ignore) setError(getApiErrorMessage(failure)); });
    return () => { ignore = true; };
  }, [today]);

  const groups = items && groupPreparation(items, today, addDays(today, 1));

  return (
    <div className="h-full overflow-y-auto p-6 text-left">
      <div className="mx-auto max-w-4xl space-y-6">
        <p className="text-sm text-slate-500">미팅을 고르면 지난 기록, 안 지킨 약속, 물어볼 것을 출처와 함께 모아 보여 줘요.</p>
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">미팅을 불러오지 못했어요. {error}</p>}
        {!items && !error && <p className="flex items-center text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" />불러오는 중이에요.</p>}
        {groups && groups.meetings.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
            <p>앞으로 예정된 미팅이 없어요.</p>
            <p className="mt-1">회의록을 확정하면 다음 미팅이 여기에 나타나요. <Link to="/meeting-notes" className="font-semibold text-blue-600 hover:underline">미팅 기록하기</Link></p>
          </div>
        )}
        {groups?.meetings.map(([title, tasks]) => (
          <section key={title}>
            <h2 className="mb-2 text-base font-bold text-slate-900">{title}</h2>
            <ul className="space-y-3">{tasks.map((task) => <MeetingItem key={task.taskId} task={task} today={today} />)}</ul>
          </section>
        ))}
        {groups?.others.length > 0 && (
          <section>
            <h2 className="mb-2 text-base font-bold text-slate-900">내일까지 준비할 다른 일</h2>
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
              {groups.others.map((task) => (
                <li key={task.taskId} className="py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 break-words text-sm font-semibold text-slate-800">{task.content}</p>
                    {task.taskType !== 'NONE' && <Badge tone="gray">{taskTypeLabel(task.taskType)}</Badge>}
                    <Badge tone={dueLabel(task.dueDate, today).tone}>{dueLabel(task.dueDate, today).text}</Badge>
                  </div>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">{task.preparationItems.map((line) => <li key={line}>{line}</li>)}</ul>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
