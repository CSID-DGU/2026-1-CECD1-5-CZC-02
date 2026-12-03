import './tasks.css';
import { peopleApi } from '../identity/peopleApi';
import { getMeetingNotes } from '../../api/meetingNotes';
import { noteTitle, formatMeetingDateTime } from '../minutes/meetingNoteUtils';
import { getMe } from '../../api/auth';
import { getConfirmedTasks } from '../../api/briefings';
import { useCallback, useEffect, useState } from 'react';
import { TaskBoard } from './TaskBoard';
import { TaskStatusSuggestions } from './TaskStatusSuggestions';
import { createTask, importTasks, listTasks, saveUnchanged } from './taskApi';
import { errorMessage, kstToday } from './taskUtils';
import { ChevronDown } from 'lucide-react';

const FIELD = 'block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100';

/** 통합 시 로그인 보호 경로 아래 배치한다. 현재 페이지도 JWT API만 사용한다. */
export function TasksPage({ currentUserId = null, people: suppliedPeople }) {
  const [people, setPeople] = useState(suppliedPeople || []);
  const [tasks, setTasks] = useState([]);
  const [actorId, setActorId] = useState(currentUserId);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [noteId, setNoteId] = useState('');
  const [notes, setNotes] = useState([]);
  const [notesError, setNotesError] = useState('');
  const [content, setContent] = useState('');
  const [evidence, setEvidence] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [selectedEvidence, setSelectedEvidence] = useState('');
  const [slots, setSlots] = useState({});
  // 일정 시각은 덧붙이는 정보라 못 불러와도 보드를 막지 않는다
  const loadSlots = useCallback(() => getConfirmedTasks(kstToday())
    .then(response => setSlots(Object.fromEntries(response.items.map(item => [item.taskId, item]))))
    .catch(() => setSlots({})), []);
  useEffect(() => { loadSlots(); }, [loadSlots]);
  const reload = useCallback(async () => {
    setTasks(await listTasks());
  }, []);
  useEffect(() => {
    let active = true;
    Promise.all([listTasks(), currentUserId ? Promise.resolve(currentUserId) : getMe().then(user => user?.id == null ? null : `user_${user.id}`)]).then(([items, userId]) => {
      if (!active) return;
      setTasks(items);
      setActorId(userId);
    }).catch(e => { if (active) setError(errorMessage(e)); });
    return () => { active = false; };
  }, [currentUserId]);
  useEffect(() => {
    let active = true;
    getMeetingNotes().then(items => { if (active) setNotes(items); })
      .catch(e => { if (active) setNotesError(errorMessage(e)); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (suppliedPeople) { setPeople(suppliedPeople); return; }
    let active = true;
    const controller = new AbortController();
    async function loadPeople() {
      const all = [];
      for (let page = 0; ; page += 1) {
        const batch = await peopleApi.list('', page, controller.signal, 100);
        all.push(...batch);
        if (batch.length < 100) break;
      }
      if (active) setPeople(all);
    }
    loadPeople().catch(e => { if (active) setError(errorMessage(e)); });
    return () => { active = false; controller.abort(); };
  }, [suppliedPeople]);
  async function run(action) {
    setBusy(true); setError(''); setMessage('');
    try { await action(); await reload(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function save(task) {
    await saveUnchanged(task, tasks.find(item => item.taskId === task.taskId));
    await reload();
    setMessage('수정 기록과 함께 저장했어요.');
  }
  return <main className="task-workspace p-6 text-left text-slate-800">
    <header className="mb-6 flex items-center justify-between"><div><h1 className="text-2xl font-bold">할 일</h1><p className="mt-1 text-sm text-slate-500">약속을 확인하고, 다음 행동을 준비하세요.</p></div><button type="button" disabled={busy} onClick={() => run(async () => {})} className="rounded-lg border bg-white px-3 py-2 text-sm">새로고침</button></header>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-xl bg-blue-50 p-3 text-blue-700">{message}</p>}
    <details className="group mb-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-blue-300 [&::-webkit-details-marker]:hidden">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold text-slate-900">할 일 가져오기 · 직접 추가</span>
          <span className="text-xs text-slate-500">회의록에서 할 일을 만들거나, 회의록 없이 직접 적어요</span>
        </span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 border-t border-slate-100 px-5 py-4 md:grid-cols-2">
        <form onSubmit={e => { e.preventDefault(); run(() => importTasks(noteId)); }} className="flex flex-col rounded-xl bg-slate-50 p-4">
          <h2 className="text-sm font-semibold text-slate-900">회의록에서 가져오기</h2>
          <p className="mt-1 text-xs text-slate-500">회의록의 약속과 다음 일정에서 할 일을 만들어요.</p>
          <label className="mt-3 block text-xs font-medium text-slate-600">회의록
            <select aria-label="회의록 선택" required value={noteId} onChange={e => setNoteId(e.target.value)} className={`mt-1 ${FIELD}`}>
              <option value="">회의록을 선택하세요</option>
              {notes.map(note => <option key={note.noteId} value={note.noteId}>{noteTitle(note)} · {formatMeetingDateTime(note.occurredAt)}</option>)}
            </select>
          </label>
          {notesError && <p className="mt-2 text-xs text-amber-700">회의록 목록을 불러오지 못했어요. {notesError}</p>}
          <button disabled={busy} className="mt-auto w-fit rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 max-md:mt-3 md:mt-4">회의록에서 가져오기</button>
        </form>
        <form onSubmit={e => { e.preventDefault(); run(async () => {
          await createTask({ taskId: 't_manual', noteId: null, content, evidence, dueDate: dueDate || null, dueDateIsDefault: false,
            assignee: actorId, counterpartPersonId: null, commitmentKind: 'EXPLICIT', taskType: 'NONE',
            taskTypeConfidence: 1, taskTypeSource: 'HUMAN', status: 'DRAFT' });
          setContent(''); setEvidence(''); setDueDate('');
        }); }} className="flex flex-col gap-3 rounded-xl bg-slate-50 p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">직접 추가</h2>
            <p className="mt-1 text-xs text-slate-500">회의록에 없는 할 일을 적어요. "확인 전" 칸에 들어가요.</p>
          </div>
          <label className="block text-xs font-medium text-slate-600">할 일 내용
            <input aria-label="새 할 일 내용" required value={content} onChange={e => setContent(e.target.value)} placeholder="예: 견적서 수정본 보내기" className={`mt-1 ${FIELD}`} />
          </label>
          <label className="block text-xs font-medium text-slate-600">원문 근거
            <input aria-label="새 할 일 근거" required value={evidence} onChange={e => setEvidence(e.target.value)} placeholder="이 할 일이 나온 문장 (메모·메일·통화 내용)" className={`mt-1 ${FIELD}`} />
          </label>
          <label className="block text-xs font-medium text-slate-600">기한 <span className="font-normal text-slate-400">모르면 비워 두기</span>
            <input aria-label="새 할 일 기한" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className={`mt-1 ${FIELD} sm:w-48`} />
          </label>
          <button disabled={busy} className="w-fit rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">확인 전으로 추가</button>
        </form>
      </div>
    </details>
    <TaskStatusSuggestions refreshKey={tasks.map(task => `${task.taskId}:${task.status}:${task.counterpartPersonId}`).join('|')} onDecided={reload} />
    <TaskBoard tasks={tasks} currentUserId={actorId} onSave={save} onSelectEvidence={setSelectedEvidence} people={people} slots={slots} onRegistered={loadSlots} />
    {selectedEvidence && <aside className="mt-5 rounded-xl border border-blue-200 bg-white p-4"><h2 className="font-semibold">선택한 원문 근거</h2><p className="mt-2 whitespace-pre-wrap">{selectedEvidence}</p></aside>}
    <p className="mt-5 text-xs text-slate-500">고친 내용은 수정 기록으로 남아요. 확정한 할 일은 오늘 화면과 미팅 준비에 나와요.</p>
  </main>;
}
