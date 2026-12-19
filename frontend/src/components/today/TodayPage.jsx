import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Check, ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react';
import { getConfirmedTasks, getTodayBriefing } from '../../api/briefings';
import { getContactGaps } from '../../api/contactGaps';
import { getApiErrorMessage } from '../../api/errors';
import { getMeetingNotes } from '../../api/meetingNotes';
import { getNotificationSettings } from '../../api/notifications';
import { getSchedules } from '../../api/schedules';
import { getUnansweredSources } from '../../api/sources';
import { listTalents } from '../../api/talents';
import { Dashboard } from '../Dashboard';
import { kstDate } from '../morningBundle';
import { TaskCalendarRegistrationButton } from '../briefing/TaskCalendarRegistrationButton';
import { taskTypeLabel } from '../briefing/taskTypeLabel';
import { listTasks, loadTask, saveTask } from '../tasks/taskApi';
import { contactGapText, dayItems, dueLabel, nextMeetings, pendingSummary, nextSevenDays, shortDate } from './todayUtils';

const TONES = {
  red: 'bg-red-50 text-red-700',
  amber: 'bg-amber-50 text-amber-700',
  violet: 'bg-violet-50 text-violet-700',
  blue: 'bg-blue-50 text-blue-700',
  gray: 'bg-slate-100 text-slate-600',
};
const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const TASKS_SHOWN = 6;
const GAPS_SHOWN = 5;

function Metric({ label, value, tone, onClick }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-xl px-4 py-3 text-left transition hover:brightness-95 ${TONES[tone]}`}>
      <span className="block text-xs font-medium">{label}</span>
      <span className="mt-1 block text-2xl font-bold">{value ?? '—'}</span>
    </button>
  );
}

function TaskRow({ task, today, onComplete, completing, onRegistered }) {
  const [registering, setRegistering] = useState(false);
  const due = dueLabel(task.dueDate, today);
  return (
    <li className={`rounded-xl border p-3 ${due.tone === 'red' ? 'border-red-200 bg-red-50/40' : 'border-slate-200'}`}>
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => onComplete(task)} disabled={completing} aria-label={`완료: ${task.content}`} title="완료로 표시"
          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-transparent hover:border-blue-500 hover:text-blue-500 disabled:opacity-50">
          <Check className="h-3.5 w-3.5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold text-slate-800">{task.content}</p>
          <p className="mt-0.5 break-words text-xs text-slate-500">{task.counterpartName || '상대방 미정'} · 근거: {task.evidence}</p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
            {task.meeting && <Link to={`/briefing/preparation/${task.taskId}`} className="text-blue-600 hover:underline">준비 브리핑</Link>}
            {['PROPOSAL_SUBMISSION', 'SOURCING_START'].includes(task.taskType)
              && <Link to={`/talents/match/${task.taskId}`} className="text-blue-600 hover:underline">후보 추천</Link>}
            {task.meetingAt && <span className={task.onCalendar ? 'text-emerald-700' : 'text-slate-600'}>{task.onCalendar ? '캘린더' : '앱 일정'} {shortDate(task.meetingAt.slice(0, 10))} {task.meetingAt.slice(11, 16)}</span>}
            {!task.onCalendar && <button type="button" onClick={() => setRegistering((value) => !value)} aria-expanded={registering} className="text-blue-600 hover:underline">{task.meetingAt ? '캘린더에 다시 등록' : '캘린더에 등록'}</button>}
          </div>
          {registering && !task.onCalendar && <TaskCalendarRegistrationButton taskId={task.taskId} dueDate={task.dueDate} onRegistered={onRegistered} />}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] font-semibold sm:flex-row">
          {task.taskType !== 'NONE' && <span className={`whitespace-nowrap rounded-full px-2 py-0.5 ${TONES.blue}`}>{taskTypeLabel(task.taskType)}</span>}
          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 ${TONES[due.tone]}`}>{due.text}</span>
        </div>
      </div>
    </li>
  );
}

/** 값을 하나씩 따로 불러온다. 하나가 실패해도 나머지는 보이고, 실패한 값은 0이 아니라 "—"로 남는다. */
async function loadAll(today) {
  const entries = await Promise.all(Object.entries({
    briefing: getTodayBriefing(today),
    confirmed: getConfirmedTasks(today).then((response) => response.items),
    schedules: getSchedules({ size: 100 }),
    notes: getMeetingNotes('DRAFT'),
    tasks: listTasks(),
    talents: listTalents({ status: 'DRAFT' }),
    unanswered: getUnansweredSources(),
    settings: getNotificationSettings(),
    contactGaps: getContactGaps(),
  }).map(async ([key, promise]) => {
    try {
      return [key, await promise, null];
    } catch (error) {
      return [key, null, getApiErrorMessage(error)];
    }
  }));
  return {
    ...Object.fromEntries(entries.map(([key, value]) => [key, value])),
    errors: Object.fromEntries(entries.filter(([, , error]) => error).map(([key, , error]) => [key, error])),
  };
}

/** ① 오늘: 아침 브리핑 · 오늘 할 일 · 다음 미팅 준비 · 확인 대기 · 이번 주 일정. */
export function TodayPage() {
  const navigate = useNavigate();
  const [today, setToday] = useState(() => kstDate(new Date()));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);
  const [notice, setNotice] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [showAllGaps, setShowAllGaps] = useState(false);
  const [showMonth, setShowMonth] = useState(false);

  const reload = useCallback(async () => {
    const date = kstDate(new Date());
    const next = await loadAll(date);
    setToday(date);
    setData(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    let ignore = false;
    const date = kstDate(new Date());
    loadAll(date).then((next) => {
      if (ignore) return;
      setData(next);
      setLoading(false);
    });
    return () => { ignore = true; };
  }, []);

  const changeStatus = async (taskId, status) => {
    const { task, etag } = await loadTask(taskId);
    await saveTask({ ...task, status }, etag);
  };

  const complete = async (task) => {
    setCompleting(true);
    try {
      await changeStatus(task.taskId, 'DONE');
      await reload();
      setNotice({ text: `"${task.content}"을(를) 완료로 표시했어요.`, undo: task.taskId });
    } catch (error) {
      setNotice({ text: getApiErrorMessage(error), error: true });
    } finally {
      setCompleting(false);
    }
  };

  const undo = async (taskId) => {
    setCompleting(true);
    try {
      await changeStatus(taskId, 'CONFIRMED');
      await reload();
      setNotice(null);
    } catch (error) {
      setNotice({ text: getApiErrorMessage(error), error: true });
    } finally {
      setCompleting(false);
    }
  };

  const briefing = data?.briefing;
  const todo = useMemo(() => [...(briefing?.overdue || [])].sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
    .concat(briefing?.dueToday || []), [briefing]);
  const pending = pendingSummary(data?.notes, data?.tasks, data?.talents);
  const meetings = nextMeetings(data?.confirmed, today);
  const tomorrowMeetings = briefing ? briefing.tomorrowPreparation.filter((task) => task.meeting).length : null;
  const days = nextSevenDays(today);
  const gaps = data?.contactGaps?.items || [];

  if (loading) {
    return <div className="flex h-full min-h-64 items-center justify-center text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" />오늘 할 일을 불러오는 중이에요.</div>;
  }

  return (
    <div className="h-full overflow-y-auto p-6 text-left">
      <div className="mx-auto max-w-6xl space-y-5">
        {notice && (
          // 목록 아래쪽에서 완료를 눌러도 "되돌리기"가 보이도록 화면 위에 붙여 둔다.
          <p role="status" className={`sticky top-0 z-10 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-md ${notice.error ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>
            <span>{notice.text}</span>
            <span className="flex shrink-0 gap-3 font-semibold">
              {notice.undo && <button type="button" disabled={completing} onClick={() => undo(notice.undo)} className="hover:underline">되돌리기</button>}
              <button type="button" onClick={() => setNotice(null)} className="hover:underline">닫기</button>
            </span>
          </p>
        )}

        {data.tasks?.length === 0 && data.notes?.length === 0 && data.schedules?.length === 0 && (
          <section className={`${CARD} flex flex-wrap items-center justify-between gap-3`} aria-label="시작하기">
            <div>
              <h2 className="text-lg font-bold text-slate-900">처음이시네요</h2>
              <p className="mt-1 text-sm text-slate-600">미팅 메모를 남기면 AI가 회의록과 할 일을 정리하고, 확인한 것만 여기에 모여요.</p>
            </div>
            <button type="button" onClick={() => navigate('/meeting-notes')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">첫 미팅 기록하기</button>
          </section>
        )}

        <section className={CARD} aria-label="아침 브리핑">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h2 className="text-lg font-bold text-slate-900">{shortDate(today)} 브리핑</h2>
              <span className="text-xs text-slate-500">
                {data.settings?.morningTime ? `매일 ${data.settings.morningTime}에 한 번 묶어서 알려 드려요` : '하루 한 번 묶어서 알려 드려요'}
              </span>
            </div>
            <button type="button" onClick={reload} aria-label="새로고침" title="새로고침" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Metric label="오늘 기한" value={briefing?.dueToday.length} tone="blue" onClick={() => document.getElementById('today-tasks')?.scrollIntoView({ behavior: 'smooth' })} />
            <Metric label="기한 지남" value={briefing?.overdue.length} tone="red" onClick={() => document.getElementById('today-tasks')?.scrollIntoView({ behavior: 'smooth' })} />
            <Metric label="확인 대기" value={pending.total} tone="amber" onClick={() => navigate('/meeting-notes/inbox')} />
            <Metric label="내일 미팅" value={tomorrowMeetings} tone="violet" onClick={() => navigate('/briefing/preparation')} />
          </div>
          {data.errors.briefing && <p role="alert" className="mt-3 text-sm text-red-600">브리핑을 불러오지 못했어요. {data.errors.briefing}</p>}
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section id="today-tasks" className={CARD} aria-label="오늘 할 일">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">오늘 할 일</h2>
              <Link to="/tasks" className="text-sm font-semibold text-blue-600 hover:underline">전체 보기</Link>
            </div>
            {briefing && todo.length === 0 && <p className="py-6 text-center text-sm text-slate-500">오늘까지 처리할 일이 없어요.</p>}
            <ul className="space-y-2">
              {(showAll ? todo : todo.slice(0, TASKS_SHOWN)).map((task) => (
                <TaskRow key={task.taskId} task={task} today={today} onComplete={complete} completing={completing} onRegistered={reload} />
              ))}
            </ul>
            {todo.length > TASKS_SHOWN && (
              <button type="button" onClick={() => setShowAll((value) => !value)} className="mt-3 w-full rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                {showAll ? '접기' : `${todo.length - TASKS_SHOWN}건 더 보기`}
              </button>
            )}
          </section>

          <div className="space-y-5">
            <section className={CARD} aria-label={meetings.title}>
              <h2 className="mb-2 text-lg font-bold text-slate-900">{meetings.title}</h2>
              {data.confirmed === null && <p className="text-sm text-red-600">미팅을 불러오지 못했어요.</p>}
              {data.confirmed !== null && meetings.items.length === 0 && <p className="text-sm text-slate-500">7일 안에 확정된 미팅이 없어요.</p>}
              <ul className="space-y-3">
                {meetings.items.map((task) => (
                  <li key={task.taskId}>
                    <p className="text-xs font-semibold text-violet-700">{shortDate(task.dueDate)}{task.meetingAt ? ` ${task.meetingAt.slice(11, 16)}` : ' · 시간 등록 전'}</p>
                    <p className="mt-0.5 break-words text-sm font-semibold text-slate-800">{task.counterpartName ? `${task.counterpartName} · ` : ''}{task.content}</p>
                    <button type="button" onClick={() => navigate(`/briefing/preparation/${task.taskId}`)}
                      className="mt-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700">준비 브리핑 열기</button>
                  </li>
                ))}
              </ul>
            </section>

            <section className={CARD} aria-label="확인 대기">
              <h2 className="mb-2 text-lg font-bold text-slate-900">확인 대기 {pending.total ?? '—'}건</h2>
              <ul className="space-y-1 text-sm text-slate-600">
                <li>회의록 {pending.notes ?? '—'}건{pending.noteTasks > 0 && <span className="text-slate-400"> (할 일 {pending.noteTasks}건 포함)</span>}</li>
                <li>따로 남은 할 일 {pending.otherTasks ?? '—'}건</li>
                <li>이력서 {pending.talents ?? '—'}건</li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
                <Link to="/meeting-notes/inbox" className="text-blue-600 hover:underline">확인하러 가기 →</Link>
                {data.unanswered?.length > 0 && <Link to="/history?filter=unanswered" className="text-blue-600 hover:underline">답장 안 한 메일 {data.unanswered.length}건</Link>}
              </div>
            </section>

            {data.errors.contactGaps && <section className={CARD}><p role="alert" className="text-sm text-red-600">연락이 뜸한 고객을 불러오지 못했어요. {data.errors.contactGaps}</p></section>}
            {gaps.length > 0 && (
              <section className={CARD} aria-label="연락이 뜸한 고객">
                <h2 className="text-lg font-bold text-slate-900">연락이 뜸한 고객 {gaps.length}명</h2>
                <p className="mb-3 mt-0.5 text-xs text-slate-500">확정한 회의록 기준으로 {data.contactGaps.firstMonths}개월 넘게 만난 기록이 없어요.</p>
                <ul className="space-y-2">
                  {(showAllGaps ? gaps : gaps.slice(0, GAPS_SHOWN)).map((gap) => (
                    <li key={gap.personId} className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link to={`/people?personId=${gap.personId}`} className="break-words text-sm font-semibold text-slate-800 hover:underline">{gap.name}{gap.company ? ` · ${gap.company}` : ''}</Link>
                        <p className="text-xs text-slate-500">{contactGapText(gap)}</p>
                      </div>
                      <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${gap.stage === 'SECOND' ? TONES.red : TONES.amber}`}>
                        {gap.stage === 'SECOND' ? data.contactGaps.secondMonths : data.contactGaps.firstMonths}개월 이상
                      </span>
                    </li>
                  ))}
                </ul>
                {gaps.length > GAPS_SHOWN && (
                  <button type="button" onClick={() => setShowAllGaps((value) => !value)} className="mt-3 w-full rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                    {showAllGaps ? '접기' : `${gaps.length - GAPS_SHOWN}명 더 보기`}
                  </button>
                )}
              </section>
            )}
          </div>
        </div>

        <section className={CARD} aria-label="앞으로 7일 일정">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">앞으로 7일</h2>
            <div className="flex items-center gap-4 text-sm font-semibold">
              <Link to="/briefing/calendar-registration" className="inline-flex items-center gap-1 text-blue-600 hover:underline"><CalendarDays className="h-4 w-4" />할 일 캘린더 등록</Link>
              <button type="button" onClick={() => setShowMonth((value) => !value)} aria-expanded={showMonth} className="inline-flex items-center gap-1 text-slate-600 hover:underline">
                {showMonth ? <>월 달력 접기<ChevronUp className="h-4 w-4" /></> : <>월 달력 펼치기<ChevronDown className="h-4 w-4" /></>}
              </button>
            </div>
          </div>
          {data.schedules === null && <p className="mb-2 text-sm text-red-600">일정을 불러오지 못했어요. {data.errors.schedules}</p>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
            {days.map((date) => {
              const items = dayItems(date, data.schedules, data.confirmed);
              return (
                <div key={date} className={`min-h-20 rounded-xl border p-2 ${date === today ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200'}`}>
                  <p className={`break-keep text-xs font-semibold ${date === today ? 'text-blue-700' : 'text-slate-500'}`}>{shortDate(date)}{date === today && ' 오늘'}</p>
                  {items.slice(0, 3).map((item) => (
                    <p key={item.key} title={item.text}
                      className={`mt-1 truncate rounded px-1.5 py-0.5 text-[11px] ${item.kind === 'due' ? TONES.amber : item.kind === 'meeting' ? TONES.violet : TONES.blue}`}>{item.text}</p>
                  ))}
                  {items.length > 3 && <p className="mt-1 text-[11px] text-slate-500">외 {items.length - 3}건</p>}
                </div>
              );
            })}
          </div>
          {showMonth && <div className="mt-5 border-t border-slate-100 pt-5"><Dashboard embedded /></div>}
        </section>
      </div>
    </div>
  );
}
