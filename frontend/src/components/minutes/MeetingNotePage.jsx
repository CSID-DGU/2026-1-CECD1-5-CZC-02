import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Mic, X } from 'lucide-react';
import {
  archiveMeetingNote,
  createMeetingNoteDraft,
  getMeetingNotes,
  unarchiveMeetingNote,
} from '../../api/meetingNotes';
import { getApiErrorMessage } from '../../api/errors';
import {
  ARCHIVE_CONFIRM_MESSAGE,
  MODE_HINTS,
  MODE_OPTIONS,
  formatMeetingDateTime,
  noteTitle,
  nowForDateTimeInput,
} from './meetingNoteUtils';
import { clearMemoDraft, loadMemoDraft, memoDraftKey, saveMemoDraft } from './memoDraft';

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 '
  + 'focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100';

export function StatusBadge({ status }) {
  return status === 'CONFIRMED' ? (
    <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
      확정
    </span>
  ) : (
    <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
      확인 대기
    </span>
  );
}

export function ArchivedBadge() {
  return (
    <span className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
      보관됨
    </span>
  );
}

// actionLabel·onAction을 주면 오른쪽에 작은 버튼(보관·보관 해제)을 함께 둔다. footer는 제목 아래 한 줄(확인 대기함의 남은 항목)
export function MeetingNoteListItem({ note, onClick, actionLabel, onAction, actionDisabled = false, footer = null }) {
  const archived = Boolean(note.archivedAt);
  const tone = archived || note.status === 'CONFIRMED'
    ? 'border-slate-200 bg-white hover:border-blue-300'
    : 'border-amber-200 bg-amber-50/60 hover:border-amber-300';
  return (
    <div className={`flex items-stretch rounded-xl border transition-colors ${tone}`}>
      <button type="button" onClick={onClick} className="min-w-0 flex-1 p-3 text-left">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-semibold text-slate-800">{noteTitle(note)}</p>
          <div className="flex shrink-0 gap-1">
            {archived && <ArchivedBadge />}
            <StatusBadge status={note.status} />
          </div>
        </div>
        <p className="mt-1 truncate text-xs text-slate-500">
          {formatMeetingDateTime(note.occurredAt)}
          {note.location ? ` · ${note.location}` : ''}
          {note.mode === 'LIGHT' ? ' · 사람별 간단 양식' : ''}
          {!archived && note.status !== 'CONFIRMED' && note.missingFieldCount > 0 ? ` · 확인 필요 ${note.missingFieldCount}칸` : ''}
        </p>
        {footer && <span className="mt-2 flex flex-wrap gap-1.5">{footer}</span>}
      </button>
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          disabled={actionDisabled}
          className="shrink-0 border-l border-slate-200 px-3 text-xs font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** ② 미팅 기록: 메모 입력 → "AI로 정리하기" → ③ 확인 화면. 오른쪽은 최근 회의록. */
export function MeetingNotePage() {
  const navigate = useNavigate();
  const [saved] = useState(loadMemoDraft);
  const [occurredAt, setOccurredAt] = useState(() => saved?.occurredAt || nowForDateTimeInput());
  const [location, setLocation] = useState(saved?.location || '');
  // { name, company } — 소속은 사용자가 아는 경우만 적는다 (메모·장소에서 추측하지 않음)
  const [attendees, setAttendees] = useState(saved?.attendees || []);
  const [attendeeInput, setAttendeeInput] = useState(saved?.attendeeInput || '');
  const [companyInput, setCompanyInput] = useState(saved?.companyInput || '');
  const [text, setText] = useState(saved?.text || '');
  const [mode, setMode] = useState(saved?.mode || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [recentNotes, setRecentNotes] = useState([]);
  const [recentMessage, setRecentMessage] = useState('');
  // 'recent' = 최근 회의록(보관 안 한 것), 'archived' = 보관함
  const [listView, setListView] = useState('recent');
  const [reloadKey, setReloadKey] = useState(0);
  const [busyNoteId, setBusyNoteId] = useState(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    saveMemoDraft({ occurredAt, location, attendees, attendeeInput, companyInput, text, mode });
  }, [occurredAt, location, attendees, attendeeInput, companyInput, text, mode]);

  useEffect(() => {
    let ignore = false;
    getMeetingNotes(listView === 'archived' ? 'ARCHIVED' : undefined)
      .then((notes) => {
        if (!ignore) {
          setRecentMessage('');
          setRecentNotes(listView === 'archived' ? notes : notes.slice(0, 8));
        }
      })
      .catch((error) => {
        if (!ignore) {
          setRecentMessage(getApiErrorMessage(error));
        }
      });
    return () => {
      ignore = true;
    };
  }, [listView, reloadKey]);

  const handleListAction = async (note) => {
    const archiving = listView !== 'archived';
    if (archiving && !window.confirm(ARCHIVE_CONFIRM_MESSAGE)) {
      return;
    }
    setBusyNoteId(note.noteId);
    try {
      if (archiving) {
        await archiveMeetingNote(note.noteId);
      } else {
        await unarchiveMeetingNote(note.noteId);
      }
      window.dispatchEvent(new Event('meeting-notes:changed'));
      setReloadKey((key) => key + 1);
    } catch (error) {
      setRecentMessage(getApiErrorMessage(error));
    } finally {
      setBusyNoteId(null);
    }
  };

  const addAttendee = () => {
    const name = attendeeInput.trim().replace(/,$/, '').trim();
    const company = companyInput.trim();
    if (name && !attendees.some((person) => person.name === name)) {
      setAttendees((prev) => [...prev, { name, company }]);
    }
    setAttendeeInput('');
    setCompanyInput('');
  };

  const handleAttendeeKeyDown = (event) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addAttendee();
    } else if (event.key === 'Backspace' && !attendeeInput && attendees.length > 0) {
      setAttendees((prev) => prev.slice(0, -1));
    }
  };

  // 소속 칸: Enter로 사람을 추가한다. Backspace로 앞 사람을 지우지 않는다
  const handleCompanyKeyDown = (event) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      addAttendee();
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!text.trim() || isSubmitting) {
      return;
    }
    // 입력칸에 남은 이름(과 소속)도 만난 사람으로 넣는다
    const pending = attendeeInput.trim();
    const people = pending && !attendees.some((person) => person.name === pending)
      ? [...attendees, { name: pending, company: companyInput.trim() }]
      : attendees;
    const companies = Object.fromEntries(people.filter((person) => person.company).map((person) => [person.name, person.company]));

    setIsSubmitting(true);
    setErrorMessage('');
    // 보낸 메모는 비워 둔다 (기다리다 다시 들어와도 같은 메모를 두 번 보내지 않게). 실패하면 되살린다.
    const draftKey = memoDraftKey();
    clearMemoDraft();
    try {
      const draft = await createMeetingNoteDraft({
        occurredAt: occurredAt ? `${occurredAt}:00` : null,
        location: location.trim() || null,
        attendees: people.map((person) => person.name),
        attendeeCompanies: Object.keys(companies).length ? companies : null,
        text,
        mode: mode || null,
        title: null,
      });
      window.dispatchEvent(new Event('meeting-notes:changed'));
      // 기다리는 동안 다른 화면으로 옮겼으면 끌고 오지 않는다. 확인 대기함에 남아 있다.
      if (!mounted.current) return;
      // A 식별·C 할 일 결과는 확인 화면의 A·C 영역이 쓴다 (새로고침해도 history state에 남음)
      navigate(`/meeting-notes/${draft.note.meetingNote.noteId}`, {
        state: {
          identityResolutions: draft.identityResolutions,
          tasks: draft.tasks,
          droppedItems: draft.droppedItems,
        },
      });
    } catch (error) {
      saveMemoDraft({ occurredAt, location, attendees, attendeeInput, companyInput, text, mode }, draftKey);
      setErrorMessage(getApiErrorMessage(error));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-auto p-6">
      <div className="mb-4 flex flex-wrap items-baseline gap-3 text-left">
        <h2 className="text-[22px] font-bold tracking-tight text-slate-900" style={{ fontFamily: 'var(--display)' }}>
          미팅 기록
        </h2>
        <p className="text-sm text-slate-500">미팅이 끝나면 메모를 남기세요. 정리는 AI가 하고, 확정은 직접 합니다.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(300px,2fr)]">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm">
          <h3 className="text-base font-bold text-slate-800" style={{ fontFamily: 'var(--display)' }}>새 미팅 기록</h3>

          <div className="flex gap-2">
            <span className="rounded-xl border border-blue-400 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700">
              메모로 입력
            </span>
            <button
              type="button"
              onClick={() => navigate('/messages/gmail')}
              title="메일함에서 메일을 열고 '회의록 만들기'를 누르면 같은 대화의 메일들로 회의록을 만들어요."
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:border-blue-300 hover:text-blue-700"
            >
              메일함에서 가져오기 →
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">언제</span>
              <input
                type="datetime-local"
                value={occurredAt}
                onChange={(event) => setOccurredAt(event.target.value)}
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">어디서</span>
              <input
                type="text"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="예: 가상전자 본사"
                maxLength={255}
                className={inputClass}
              />
            </label>
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              만난 사람 <span className="font-normal text-slate-400">(이름을 쓰고 Enter · 소속은 아는 경우만 · 여러 명이면 하나씩)</span>
            </span>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1.5 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                {attendees.map(({ name, company }) => (
                  <span key={name} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-0.5 text-sm text-blue-700">
                    {name}
                    {company && <span className="text-blue-500">· {company}</span>}
                    <button
                      type="button"
                      aria-label={`${name} 빼기`}
                      onClick={() => setAttendees((prev) => prev.filter((person) => person.name !== name))}
                      className="text-blue-400 hover:text-blue-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  aria-label="만난 사람 이름"
                  value={attendeeInput}
                  onChange={(event) => setAttendeeInput(event.target.value)}
                  onKeyDown={handleAttendeeKeyDown}
                  placeholder={attendees.length === 0 ? '예: 홍 부장' : ''}
                  className="min-w-[8rem] flex-1 border-none bg-transparent px-1 py-0.5 text-sm text-slate-800 focus:outline-none"
                />
              </div>
              <input
                type="text"
                aria-label="소속 (선택)"
                value={companyInput}
                onChange={(event) => setCompanyInput(event.target.value)}
                onKeyDown={handleCompanyKeyDown}
                placeholder="소속 (선택) 예: 가상전자"
                maxLength={100}
                className={`${inputClass} sm:w-56 sm:self-start`}
              />
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">메모</span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={9}
              placeholder={'예)\n홍 부장님이 내년 상반기에 개발자 두 명 정도 더 필요하다고 하심.\n계약서 초안은 이번 주 금요일까지 보내드리기로 함.'}
              className={`${inputClass} resize-y leading-relaxed`}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">양식</span>
            <select value={mode} onChange={(event) => setMode(event.target.value)} className={inputClass}>
              {MODE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] leading-5 text-slate-500">{MODE_HINTS[mode] || MODE_HINTS['']}</span>
          </label>

          {errorMessage && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorMessage}</p>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-400">
              <Mic className="h-3.5 w-3.5" /> 녹음 파일 첨부 · 추가 검토 중
            </span>
            <button
              type="submit"
              disabled={!text.trim() || isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> AI가 정리하는 중…
                </>
              ) : (
                <>
                  AI로 정리하기 <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
          {isSubmitting && (
            <p className="text-right text-xs text-slate-400">로컬 AI는 몇 분 걸릴 수 있어요. 메모는 이미 저장됐어요.</p>
          )}
        </form>

        <div className="h-fit rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5" role="tablist">
              {[
                { value: 'recent', label: '최근 회의록' },
                { value: 'archived', label: '보관함' },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={listView === tab.value}
                  onClick={() => setListView(tab.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    listView === tab.value ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate('/meeting-notes/inbox')}
              className="text-xs text-blue-600 hover:underline"
            >
              확인 대기함 →
            </button>
          </div>
          {listView === 'archived' && (
            <p className="mb-2 text-xs text-slate-500">보관한 회의록은 목록·확인 대기함에서 숨겨질 뿐 지워지지 않아요.</p>
          )}
          {recentMessage && <p className="text-sm text-red-600">{recentMessage}</p>}
          {!recentMessage && recentNotes.length === 0 && (
            <p className="text-sm text-slate-400">
              {listView === 'archived' ? '보관한 회의록이 없어요.' : '아직 회의록이 없어요.'}
            </p>
          )}
          <div className="space-y-2">
            {recentNotes.map((note) => (
              <MeetingNoteListItem
                key={note.noteId}
                note={note}
                onClick={() => navigate(`/meeting-notes/${note.noteId}`)}
                actionLabel={listView === 'archived' ? '보관 해제' : '보관'}
                onAction={() => handleListAction(note)}
                actionDisabled={busyNoteId === note.noteId}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
