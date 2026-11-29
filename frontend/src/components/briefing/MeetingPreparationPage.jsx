import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getMeetingPreparation } from '../../api/briefings';
import { getApiErrorMessage } from '../../api/errors';
import { kstDate } from '../morningBundle';
import { SubmissionBriefingSlot } from '../talent/SubmissionBriefingSlot';
import { dueLabel, shortDate } from '../today/todayUtils';
import { TaskCalendarRegistrationButton } from './TaskCalendarRegistrationButton';
import { QUESTION_PREFIX, SUMMARY_LABELS, contactText, sourceLabel } from './preparationText';
import { taskTypeLabel } from './taskTypeLabel';

const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const TONES = { red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-700', violet: 'bg-violet-50 text-violet-700', gray: 'bg-slate-100 text-slate-600' };

function Badge({ tone = 'gray', children }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONES[tone]}`}>{children}</span>;
}

/** 문장 하나와 출처. 출처를 누르면 원문이 펼쳐진다. */
function Sourced({ children, source }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-t border-slate-100 py-2.5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-800">
        {children}
        {source?.evidence && (
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} title="원문 보기"
            className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200">{sourceLabel(source)}</button>
        )}
        {source && !source.evidence && <Badge>{sourceLabel(source)}</Badge>}
      </div>
      {open && (
        <blockquote className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
          {source.evidence}
          <Link to={`/meeting-notes/${source.noteId}`} className="ml-2 whitespace-nowrap font-semibold text-blue-600 hover:underline">회의록 열기</Link>
        </blockquote>
      )}
    </li>
  );
}

function Section({ title, empty, children }) {
  const filled = Array.isArray(children) ? children.some(Boolean) && children.length > 0 : Boolean(children);
  return (
    <section className={CARD}>
      <h2 className="mb-3 text-base font-bold text-slate-900">{title}</h2>
      {filled ? <ul>{children}</ul> : <p className="text-sm text-amber-700">{empty}</p>}
    </section>
  );
}

export function MeetingPreparationPage() {
  const { taskId } = useParams();
  const [state, setState] = useState({ taskId: null, data: null, error: '' });
  const today = kstDate(new Date());

  useEffect(() => {
    let ignore = false;
    getMeetingPreparation(taskId)
      .then((data) => { if (!ignore) setState({ taskId, data, error: '' }); })
      .catch((error) => { if (!ignore) setState({ taskId, data: null, error: getApiErrorMessage(error) }); });
    return () => { ignore = true; };
  }, [taskId]);

  const back = <Link to="/briefing/preparation" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline"><ArrowLeft className="h-4 w-4" />미팅 준비 목록</Link>;
  if (state.taskId !== taskId) {
    return <div className="flex h-full min-h-64 items-center justify-center text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" />지난 기록을 모으는 중이에요.</div>;
  }
  if (!state.data) {
    return <div className="h-full overflow-y-auto p-6 text-left"><div className="mx-auto max-w-5xl space-y-4">{back}<p role="alert" className={`${CARD} text-sm text-red-700`}>미팅 준비를 불러오지 못했어요. {state.error}</p></div></div>;
  }

  const { data } = state;
  const names = data.counterparts.map((person) => [person.name, person.title].filter(Boolean).join(' ')).join(', ');
  const company = [...new Set(data.counterparts.map((person) => person.company).filter(Boolean))].join(', ');
  const when = data.meetingAt ? `${shortDate(data.meetingAt.slice(0, 10))} ${data.meetingAt.slice(11, 16)}`
    : data.dueDate ? `${shortDate(data.dueDate)} · 시간 등록 전` : '날짜 미정';

  return (
    <div className="h-full overflow-y-auto p-6 text-left">
      <div className="mx-auto max-w-5xl space-y-5">
        {back}
        <section className={CARD}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="violet">{taskTypeLabel(data.taskType)}</Badge>
                {data.dueDate && data.status === 'CONFIRMED' && <Badge tone={dueLabel(data.dueDate, today).tone}>{dueLabel(data.dueDate, today).text}</Badge>}
                {data.status === 'DONE' && <Badge>완료한 할 일</Badge>}
                {data.status === 'DRAFT' && <Badge tone="amber">확인 전 할 일</Badge>}
                {data.status === 'CANCELLED' && <Badge>취소한 할 일</Badge>}
              </div>
              <h1 className="mt-2 break-words text-xl font-bold text-slate-900">{when}{names ? ` · ${[company, names].filter(Boolean).join(' ')}` : ''}</h1>
              <p className="mt-1 break-words text-sm text-slate-600">{data.content}</p>
              <p className="mt-1 text-xs text-slate-500">{contactText(data.contacts)}</p>
              {data.counterparts.length === 0 && (
                <p className="mt-2 text-sm text-amber-700">상대방이 연결되지 않았어요. <Link to="/tasks" className="font-semibold underline">할 일에서 상대방을 고르면</Link> 그 사람과의 기록이 모여요.</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {data.counterparts.map((person) => (
                <Link key={person.personId} to={`/people?personId=${person.personId}`} className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">{person.name} 이력 전체</Link>
              ))}
            </div>
          </div>
          {data.meetingAt && !data.onCalendar && <p className="mt-3 text-xs text-amber-700">앱 일정에만 저장돼 있어요. 구글 캘린더에는 아직 올라가지 않았어요.</p>}
          {data.status === 'CONFIRMED' && !data.onCalendar && <TaskCalendarRegistrationButton taskId={data.taskId} dueDate={data.dueDate} onRegistered={(schedule) => setState((old) => ({ ...old, data: { ...old.data, meetingAt: schedule.scheduleDateTime, onCalendar: Boolean(schedule.googleCalendarEventId) } }))} />}
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <Section title="지난 미팅 요지" empty="확정된 회의록이 없어요. 기록 없음 · 확인 필요">
              {data.summary.map((line, index) => (
                <Sourced key={index} source={line.source}><Badge>{SUMMARY_LABELS[line.kind]}</Badge><span className="break-words">{line.text}</span></Sourced>
              ))}
            </Section>
            <Section title="아직 안 지킨 약속" empty={data.summary.length ? '남아 있는 약속 기록이 없어요.' : '기록 없음 · 확인 필요'}>
              {data.openPromises.map((promise, index) => (
                <Sourced key={index} source={promise.source}>
                  <span className="break-words"><b className="font-semibold">({promise.side === 'CUSTOMER' ? '고객' : '우리'})</b> {promise.text}</span>
                  {promise.state === 'UNKNOWN' ? <Badge tone="amber">이행 여부 확인 필요</Badge>
                    : promise.dueDate ? <Badge tone={dueLabel(promise.dueDate, today).tone}>{dueLabel(promise.dueDate, today).text}</Badge>
                      : <Badge>기한 없음</Badge>}
                </Sourced>
              ))}
            </Section>
            <Section title="이번에 꼭 물어볼 것" empty="기록에서 찾은 확인 사항이 없어요.">
              {data.questions.map((question, index) => (
                <Sourced key={index} source={question.source}>
                  {question.kind === 'MISSING'
                    ? <span className="text-amber-700">{question.text} — 기록 없음 · 확인 필요</span>
                    : <span className="break-words">{QUESTION_PREFIX[question.kind]} {question.text}</span>}
                </Sourced>
              ))}
            </Section>
          </div>
          <div className="space-y-5">
            <section className={CARD}>
              <h2 className="mb-3 text-base font-bold text-slate-900">준비할 것</h2>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{data.preparationItems.map((item) => <li key={item}>{item}</li>)}</ul>
              <p className="mt-3 text-xs text-slate-500">이 미팅의 근거: {data.evidence}</p>
            </section>
            <section className={CARD}>
              <h2 className="mb-2 text-base font-bold text-slate-900">이 상대와 남은 할 일</h2>
              <p className="text-sm text-slate-700">열린 할 일 <b>{data.openTaskCount}건</b></p>
              <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">모든 문장은 확정한 회의록과 할 일에서 그대로 가져와요. 기록에 없는 내용은 지어내지 않고 "확인 필요"로 표시해요.</p>
            </section>
            <SubmissionBriefingSlot taskId={data.taskId} />
          </div>
        </div>
      </div>
    </div>
  );
}
