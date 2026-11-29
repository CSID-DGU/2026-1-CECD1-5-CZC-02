import { useState } from 'react';
import { TaskCalendarRegistrationButton } from '../briefing/TaskCalendarRegistrationButton';
import { MEETING_TASK_TYPES, TASK_TYPES, NEXT_STATUSES, STATUS_LABELS, assigneeLabel, counterpartLabel, dueText, editedDocument, errorMessage, kstToday } from './taskUtils';

const STATUS_STYLES = { DRAFT: 'bg-amber-50 text-amber-700', CONFIRMED: 'bg-blue-50 text-blue-700', DONE: 'bg-emerald-50 text-emerald-700', CANCELLED: 'bg-slate-100 text-slate-500' };

function actionLabel(from, to) {
  if (to === 'CONFIRMED') return from === 'DONE' ? '다시 열기' : '확정하기';
  return to === 'DONE' ? '완료하기' : '취소하기';
}

/** 평소에는 읽는 카드. "수정"을 누르면 편집 칸이 열린다. 고친 값은 저장·확정할 때 수정 기록으로 남는다. */
function TaskEditor({ task, readOnly, onSave, onSelectEvidence, selectedEvidence, people, currentUserId, board, slot, onRegistered, askMeeting }) {
  const [changes, setChanges] = useState({});
  const [editing, setEditing] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = editedDocument(task, changes);
  const locked = readOnly || !onSave || task.status === 'CANCELLED';
  const disabled = locked || busy;
  const stored = /^t_\d+$/.test(task.taskId || '');
  const change = (field, value) => setChanges(previous => ({ ...previous, [field]: value }));
  async function save(status, extra = {}) {
    setBusy(true); setError('');
    try {
      await onSave(editedDocument(task, { ...changes, ...extra, status }));
      setChanges({}); setEditing(false);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  const inputClass = 'mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm disabled:bg-slate-50';
  const missing = [!current.counterpartPersonId && '상대방', !current.dueDate && '기한', !current.assignee && task.commitmentKind === 'EXPLICIT' && '담당자'].filter(Boolean);
  const due = dueText(current.dueDate, kstToday(), task.status);
  return (
    <article className={`rounded-xl border bg-white p-4 text-left ${selectedEvidence === task.evidence ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded px-2 py-0.5 font-semibold ${STATUS_STYLES[task.status]}`}>{STATUS_LABELS[task.status]}</span>
        {task.taskType !== 'NONE' && <span className="rounded bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">{TASK_TYPES[task.taskType]}</span>}
        {task.taskTypeSource === 'LLM' && task.taskType !== 'NONE' && <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">AI 추정</span>}
        {task.commitmentKind === 'IMPLICIT' && <span className="text-slate-500">고객 약속 확인</span>}
      </div>
      {editing ? <>
        <label className="block text-xs text-slate-600">할 일
          <textarea aria-label="할 일 내용" value={current.content} disabled={disabled} onChange={e => change('content', e.target.value)} className={inputClass} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-600">담당자
            <select aria-label="담당자" value={current.assignee || ''} disabled={disabled} onChange={e => change('assignee', e.target.value || null)} className={inputClass}>
              <option value="">미정</option>
              {currentUserId && <option value={currentUserId}>나</option>}
              {current.assignee && current.assignee !== currentUserId && <option value={current.assignee}>{assigneeLabel(current.assignee, currentUserId)}</option>}
            </select>
          </label>
          <label className="text-xs text-slate-600">기한 (모르면 비우기)
            <input aria-label="기한" type="date" value={current.dueDate || ''} disabled={disabled} onChange={e => change('dueDate', e.target.value || null)} className={inputClass} />
          </label>
          <label className="text-xs text-slate-600">상대방
            <select aria-label="상대방" value={current.counterpartPersonId || ''} disabled={disabled} onChange={e => change('counterpartPersonId', e.target.value || null)} className={inputClass}>
              <option value="">미정</option>
              {current.counterpartPersonId && !people.some(person => person.personId === current.counterpartPersonId) && <option value={current.counterpartPersonId}>연결된 상대방 · 이름 확인 필요</option>}
              {people.map(person => <option key={person.personId} value={person.personId}>{[person.name, person.company].filter(Boolean).join(' · ')}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-600">종류
            <select aria-label="종류" value={current.taskType} disabled={disabled} onChange={e => change('taskType', e.target.value)} className={inputClass}>
              {Object.entries(TASK_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
      </> : <>
        <p className={`break-words text-sm font-semibold ${task.status === 'CANCELLED' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{task.content}</p>
        <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
          <span className={due.late ? 'font-semibold text-red-600' : ''}>{due.text}</span>
          <span aria-hidden="true">·</span><span>{counterpartLabel(task.counterpartPersonId, people)}</span>
          <span aria-hidden="true">·</span><span>담당 {assigneeLabel(task.assignee, currentUserId)}</span>
        </p>
      </>}
      {['DRAFT', 'CONFIRMED'].includes(task.status) && missing.length > 0 && <p className="mt-2 text-xs text-amber-700">확인 필요: {missing.join(', ')}</p>}
      {askMeeting && !locked && !editing && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800">
        <span>고객과 만나는 일정인가요?</span>
        <button type="button" disabled={disabled} onClick={() => save(task.status, { taskType: 'MEETING_PREP' })} className="font-semibold hover:underline disabled:opacity-40">미팅 준비로 바꾸기</button>
      </div>}
      {current.dueDateIsDefault && <p className="mt-2 text-xs text-amber-700">기한은 기본값이에요. 확인해 주세요.</p>}
      <button type="button" className="mt-3 w-full rounded-lg bg-slate-50 p-3 text-left text-xs leading-5 text-slate-600 hover:bg-slate-100" onClick={() => onSelectEvidence?.(task.evidence)}>
        <span className="font-semibold">원문 근거</span><br />{task.evidence}
      </button>
      {stored && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
        {['PROPOSAL_SUBMISSION', 'SOURCING_START'].includes(task.taskType) && <a href={`/talents/match/${task.taskId}`} className="text-blue-600 hover:underline">후보 추천 보기</a>}
        {board && task.status === 'CONFIRMED' && MEETING_TASK_TYPES.includes(task.taskType) && <a href={`/briefing/preparation/${task.taskId}`} className="text-blue-600 hover:underline">미팅 준비 보기</a>}
        {board && slot?.meetingAt && <span className={slot.onCalendar ? 'text-emerald-700' : 'text-amber-700'}>{slot.onCalendar ? '캘린더' : '앱 일정'} {slot.meetingAt.slice(5, 16).replace('-', '/').replace('T', ' ')}</span>}
        {board && task.status === 'CONFIRMED' && !slot?.onCalendar && <button type="button" aria-expanded={registering} onClick={() => setRegistering(value => !value)} className="text-blue-600 hover:underline">{slot?.meetingAt ? '캘린더에 다시 등록' : '캘린더에 등록'}</button>}
      </div>}
      {registering && <TaskCalendarRegistrationButton taskId={task.taskId} dueDate={task.dueDate} onRegistered={onRegistered} />}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {!locked && <div className="mt-3 flex flex-wrap gap-2">
        {NEXT_STATUSES[task.status].filter(status => status !== 'CANCELLED').map(status => <button type="button" key={status} disabled={disabled || !current.content.trim()} onClick={() => save(status)} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? '저장 중…' : actionLabel(task.status, status)}</button>)}
        {editing ? <>
          <button type="button" disabled={disabled || !current.content.trim()} onClick={() => save(task.status)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">수정만 저장</button>
          <button type="button" disabled={busy} onClick={() => { setChanges({}); setEditing(false); setError(''); }} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">닫기</button>
        </> : <button type="button" disabled={disabled} onClick={() => setEditing(true)} className="rounded-lg border px-3 py-2 text-sm">수정</button>}
        {!editing && NEXT_STATUSES[task.status].includes('CANCELLED') && <button type="button" disabled={disabled} onClick={() => save('CANCELLED')} className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 disabled:opacity-40">취소하기</button>}
      </div>}
    </article>
  );
}

/** onSave는 영구 저장+revision 기록이 성공했을 때만 resolve해야 한다. board: 할 일 보드(캘린더·미팅 준비 버튼을 보인다). */
export function TaskReviewPanel({ tasks = [], readOnly = false, onSave, onSelectEvidence, selectedEvidence, people = [], currentUserId = null, board = false, slots = {}, onRegistered, meetingQuestionIds = [] }) {
  return <div className="space-y-3">
    {!tasks.length && <p className="rounded-xl bg-white p-4 text-sm text-slate-500">할 일이 없어요.</p>}
    {tasks.map(task => <TaskEditor key={`${task.taskId}:${JSON.stringify(task)}`} task={task} readOnly={readOnly} onSave={onSave} onSelectEvidence={onSelectEvidence} selectedEvidence={selectedEvidence} people={people} currentUserId={currentUserId} board={board} slot={slots[task.taskId]} onRegistered={onRegistered} askMeeting={meetingQuestionIds.includes(task.taskId)} />)}
    {!onSave && !readOnly && <p className="text-xs text-slate-500">저장 연결을 기다리는 중이에요. 현재는 조회만 가능해요.</p>}
  </div>;
}
