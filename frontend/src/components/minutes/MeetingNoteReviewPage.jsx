import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import {
  archiveMeetingNote,
  confirmMeetingNote,
  getMeetingNote,
  unarchiveMeetingNote,
  updateMeetingNote,
} from '../../api/meetingNotes';
import { getApiErrorMessage } from '../../api/errors';
import { getMe } from '../../api/auth';
import { importTaskItems, importTasks, listTasks, saveUnchanged } from '../tasks/taskApi';
import { MissedLinesPanel } from './MissedLinesPanel';
import { findMissedLines, itemsWithoutTask, loadDismissed, saveDismissed, toItem } from './missedLines';
import {
  ARCHIVE_CONFIRM_MESSAGE,
  FIELD_DEFS,
  PER_PERSON_SLOTS,
  cloneFields,
  findEvidenceRange,
  formatMeetingDateTime,
  meetingQuestions,
  reviewPeople,
  suggestCounterparts,
  sameJson,
  splitSentences,
  unlinkedParticipants,
} from './meetingNoteUtils';
import { FieldSection, PerPersonCard } from './MeetingNoteItemEditor';
import { ParticipantCandidatesPanel } from './ParticipantCandidatesPanel';
import { TaskDraftPanel } from './TaskDraftPanel';
import { ArchivedBadge, StatusBadge } from './MeetingNotePage';
import { useReviewTimer } from './useReviewTimer';

function Card({ title, subtitle, className = '', children }) {
  return (
    <div className={`h-fit rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm ${className}`}>
      <h3 className="mb-3 text-base font-bold text-slate-800" style={{ fontFamily: 'var(--display)' }}>
        {title} {subtitle && <span className="text-xs font-normal text-slate-400">{subtitle}</span>}
      </h3>
      {children}
    </div>
  );
}

/** 원문. 고른 항목의 근거 문장을 강조한다. */
function SourcePanel({ content, evidence }) {
  const markRef = useRef(null);
  const range = findEvidenceRange(content, evidence);

  useEffect(() => {
    markRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [evidence]);

  return (
    <>
      <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">
        {range ? (
          <>
            {content.slice(0, range.start)}
            <mark ref={markRef} className="rounded bg-amber-200/80 px-0.5 text-slate-900 ring-1 ring-amber-400">
              {content.slice(range.start, range.end)}
            </mark>
            {content.slice(range.end)}
          </>
        ) : content}
      </p>
      {evidence && !range && (
        <p className="mt-2 text-xs text-amber-700">고른 항목의 근거를 원문에서 찾지 못했어요.</p>
      )}
      <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-400">원본은 지우지 않고 회의록에 연결해 보관해요.</p>
    </>
  );
}

// 메일은 인용·서명을 포함한 원문 그대로 보여 준다 (AI는 인용·서명을 뺀 본문만 근거로 씀)
function sourceLabel(sourceType, sourceCount) {
  if (sourceType === 'MEETING_NOTE') {
    return '미팅 메모';
  }
  if (sourceType === 'EMAIL') {
    return sourceCount > 1 ? `메일 ${sourceCount}통 · 인용·서명은 근거에서 제외` : '메일 · 인용·서명은 근거에서 제외';
  }
  return sourceType;
}

function hasEmptyText(fields, perPerson) {
  const items = [
    ...FIELD_DEFS.flatMap(({ key }) => fields?.[key] || []),
    ...(perPerson || []).flatMap((person) => PER_PERSON_SLOTS.map(({ key }) => person[key]).filter(Boolean)),
  ];
  return items.some((item) => !item.text.trim());
}

/** ③ 확인 화면 틀: 원문 | 회의록 | 할 일. 확정 전엔 아무것도 등록하지 않는다. */
export function MeetingNoteReviewPage() {
  const { noteId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // 초안 만들기 직후에만 있는 A 식별 결과·검증에서 뺀 항목 (없으면 A 영역이 샘플을 쓴다)
  const draftExtras = location.state || {};

  const [note, setNote] = useState(null);
  const [fields, setFields] = useState(null);
  const [perPerson, setPerPerson] = useState(null);
  const [selectedEvidence, setSelectedEvidence] = useState(null);
  const [loadMessage, setLoadMessage] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // C 할 일: null이면 불러오는 중
  const [tasks, setTasks] = useState(null);
  const [taskMessage, setTaskMessage] = useState('');
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [identityItems, setIdentityItems] = useState([]);
  const [identityLoaded, setIdentityLoaded] = useState(false);
  const [showLinkWarning, setShowLinkWarning] = useState(false);
  const [showMissedWarning, setShowMissedWarning] = useState(false);
  const [dismissed, setDismissed] = useState(() => ({ noteId, lines: loadDismissed(noteId) }));
  const dismissedLines = dismissed.noteId === noteId ? dismissed.lines : loadDismissed(noteId);
  const missedRef = useRef(null);
  const running = useRef(false);
  const participantsRef = useRef(null);

  const handleIdentityItems = useCallback((items, loaded) => {
    setIdentityItems(items);
    setIdentityLoaded(loaded);
  }, []);

  const applyNote = useCallback((response) => {
    setNote(response);
    setFields(cloneFields(response.meetingNote.fields));
    setPerPerson(response.meetingNote.perPerson ? structuredClone(response.meetingNote.perPerson) : null);
  }, []);

  useEffect(() => {
    let ignore = false;
    getMeetingNote(noteId)
      .then((response) => {
        if (!ignore) {
          applyNote(response);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setLoadMessage(getApiErrorMessage(error));
        }
      });
    return () => {
      ignore = true;
    };
  }, [noteId, applyNote]);

  // 이 회의록에서 나온 할 일만 불러온다
  const fetchNoteTasks = useCallback(async () => (await listTasks()).filter((task) => task.noteId === noteId), [noteId]);

  useEffect(() => {
    let ignore = false;
    fetchNoteTasks()
      .then((result) => {
        if (!ignore) {
          setTasks(result);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setTasks([]);
          setTaskMessage(getApiErrorMessage(error));
        }
      });
    getMe()
      .then((user) => {
        if (!ignore && user?.id != null) {
          setCurrentUserId(`user_${user.id}`);
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [fetchNoteTasks]);

  const runTaskAction = async (action) => {
    setIsLoadingTasks(true);
    setTaskMessage('');
    try {
      await action();
      setTasks(await fetchNoteTasks());
    } catch (error) {
      setTaskMessage(getApiErrorMessage(error));
    } finally {
      setIsLoadingTasks(false);
    }
  };

  // C 패널의 onSave: 저장·수정 기록이 끝난 뒤 resolve한다. 거절하면 C 패널이 입력을 유지하고 오류를 보인다
  const saveNoteTask = async (task) => {
    await saveUnchanged(task, tasks.find((item) => item.taskId === task.taskId));
    setTasks(await fetchNoteTasks());
  };

  // 상대방이 분명한 확인 전 할 일에 그 사람을 채운다. 확정은 여전히 하나씩 한다
  const fillCounterparts = (suggestions) => runTaskAction(async () => {
    for (const { task, personId } of suggestions) {
      await saveUnchanged({ ...task, counterpartPersonId: personId }, task);
    }
  });

  const meetingNote = note?.meetingNote;
  const content = note?.source?.content || '';
  const sentences = useMemo(() => splitSentences(content), [content]);
  const isLight = meetingNote?.mode === 'LIGHT';
  // 보관한 회의록은 해제하기 전까지 읽기만 한다 (서버도 수정·확정을 거부함)
  const archived = Boolean(note?.archivedAt);
  const readOnly = meetingNote?.status === 'CONFIRMED' || archived || isSaving;
  const flushReviewTime = useReviewTimer(noteId, meetingNote?.status === 'DRAFT' && !archived);

  const changedFieldKeys = useMemo(() => {
    if (!meetingNote || !fields) {
      return [];
    }
    return FIELD_DEFS.map(({ key }) => key).filter((key) => !sameJson(fields[key], meetingNote.fields[key]));
  }, [meetingNote, fields]);
  const perPersonChanged = Boolean(meetingNote && perPerson && !sameJson(perPerson, meetingNote.perPerson));
  const isDirty = changedFieldKeys.length > 0 || perPersonChanged;

  // 확인 안 한(DRAFT) 할 일이 남아 있으면 회의록을 확정할 수 없다 (D-023 ⑤, 서버도 거부함)
  const draftTaskCount = (tasks || []).filter((task) => task.status === 'DRAFT').length;
  const confirmBlockedReason = tasks === null
    ? '할 일을 불러오는 중이에요.'
    : draftTaskCount > 0
      ? `확인 안 한 할 일 ${draftTaskCount}건이 있어요. 할 일을 하나씩 확정하거나 취소한 뒤 회의록을 확정할 수 있어요.`
      : null;
  // 할 일 상대방 고르기용: 사람이 정해진 참석자만 (확정 전에는 저장된 인물 선택을 본다)
  const people = useMemo(() => reviewPeople(meetingNote?.participants, identityItems), [meetingNote, identityItems]);
  const unlinked = useMemo(() => unlinkedParticipants(meetingNote?.participants, identityItems), [meetingNote, identityItems]);

  const counterpartSuggestions = useMemo(
    () => suggestCounterparts(meetingNote, identityItems, tasks || []),
    [meetingNote, identityItems, tasks],
  );
  const suggestedNames = [...new Set(counterpartSuggestions.map(({ name }) => name))].join(', ');

  // 메모에는 있는데 회의록에 안 들어간 줄 (규칙). 메일은 서명·인용이 섞여 있어 메모에서만 본다.
  const foundLines = useMemo(() => {
    if (!meetingNote || isLight || meetingNote.status !== 'DRAFT' || archived || note?.source?.sourceType !== 'MEETING_NOTE') {
      return [];
    }
    return findMissedLines(content, fields);
  }, [meetingNote, isLight, archived, note, content, fields]);
  const missedLines = foundLines.filter((line) => !dismissedLines.includes(line.text));
  const hiddenCount = foundLines.length - missedLines.length;
  // 사람이 항목을 직접 추가하면 할 일이 없는 약속이 생긴다
  const untasked = tasks && meetingNote && !isLight && meetingNote.status === 'DRAFT' && !archived && tasks.length > 0
    ? itemsWithoutTask(fields, tasks).filter((item) => item.text.trim())
    : [];

  // 고친 문항만 보낸다. 서버가 바뀐 값마다 수정 기록(revision)을 남긴다.
  const saveChanges = async () => {
    if (!isDirty) {
      return note;
    }
    if (hasEmptyText(fields, perPerson)) {
      throw new Error('내용이 빈 항목이 있어요. 채우거나 삭제해 주세요.');
    }
    const payload = isLight
      ? { perPerson }
      : { fields: Object.fromEntries(changedFieldKeys.map((key) => [key, fields[key]])) };
    const saved = await updateMeetingNote(noteId, payload);
    applyNote(saved);
    return saved;
  };

  // 메뉴로 나가도 고친 값이 사라지지 않게 "나중에"처럼 저장한다. 빈 항목이 있으면 저장하지 않는다.
  const pendingSave = useRef(null);
  useEffect(() => {
    pendingSave.current = isDirty && !readOnly && !hasEmptyText(fields, perPerson)
      ? { noteId, payload: isLight ? { perPerson } : { fields: Object.fromEntries(changedFieldKeys.map((key) => [key, fields[key]])) } }
      : null;
  });
  useEffect(() => () => {
    const pending = pendingSave.current;
    if (pending) {
      updateMeetingNote(pending.noteId, pending.payload).catch(() => {});
    }
  }, [noteId]);
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const runAction = async (action) => {
    // 빠르게 두 번 누르면 화면이 잠기기 전에 요청이 두 번 나간다
    if (running.current) {
      return;
    }
    running.current = true;
    setIsSaving(true);
    setActionMessage('');
    try {
      await action();
    } catch (error) {
      setActionMessage(error.response ? getApiErrorMessage(error) : error.message);
    } finally {
      running.current = false;
      setIsSaving(false);
    }
  };

  // 할 일로 만들 약속·다음 접촉만 C에 넘긴다. 같은 근거의 할 일이 이미 있으면(취소한 것 포함) 겹치므로 만들지 않는다
  const createTasksFor = async (evidences) => {
    const existing = new Set((await fetchNoteTasks()).map((task) => task.evidence));
    const missing = evidences.filter((evidence) => !existing.has(evidence));
    if (missing.length > 0) {
      await importTaskItems(noteId, missing);
      setTasks(await fetchNoteTasks());
    }
    return missing.length;
  };

  const handleAddMissed = (lines) => runAction(async () => {
    const next = cloneFields(fields);
    const added = lines.map(({ text, target }) => toItem(text, target));
    added.forEach(({ field, item }) => { next[field] = [...next[field], item]; });
    if (hasEmptyText(next, perPerson)) {
      throw new Error('내용이 빈 항목이 있어요. 채우거나 삭제해 주세요.');
    }
    const changed = FIELD_DEFS.map(({ key }) => key).filter((key) => !sameJson(next[key], meetingNote.fields[key]));
    applyNote(await updateMeetingNote(noteId, { fields: Object.fromEntries(changed.map((key) => [key, next[key]])) }));
    const promised = added.filter(({ field }) => ['commitments', 'nextContact'].includes(field)).map(({ item }) => item.evidence);
    try {
      const created = await createTasksFor(promised);
      setActionMessage(created > 0 ? `회의록에 ${added.length}개를 넣고 할 일 ${created}건을 만들었어요. 할 일을 확인해 주세요.` : `회의록에 ${added.length}개를 넣었어요.`);
    } catch (error) {
      throw new Error(`회의록에는 넣었지만 할 일을 만들지 못했어요. 오른쪽 "할 일 만들기"를 다시 눌러 주세요. (${getApiErrorMessage(error)})`, { cause: error });
    }
  });

  const handleDismissMissed = (text) => {
    const lines = [...dismissedLines, text];
    setDismissed({ noteId, lines });
    saveDismissed(noteId, lines);
  };

  const handleShowDismissed = () => {
    setDismissed({ noteId, lines: [] });
    saveDismissed(noteId, []);
  };

  const handleCreateUntasked = () => runAction(async () => {
    await saveChanges();
    await createTasksFor(untasked.map((item) => item.evidence));
    setActionMessage('할 일을 만들었어요. 확인해 주세요.');
  });

  const handleLater = () => runAction(async () => {
    await saveChanges();
    navigate('/meeting-notes/inbox');
  });

  const handleConfirm = () => runAction(async () => {
    await saveChanges();
    await flushReviewTime();
    applyNote(await confirmMeetingNote(noteId));
    setActionMessage('확정했어요.');
    // 메뉴의 확인 대기함 배지를 바로 갱신한다
    window.dispatchEvent(new Event('meeting-notes:changed'));
  });

  // 참석자를 연결하지 않고 확정하면 사람 이력에 남지 않고 나중에 고칠 수도 없어서 한 번 묻는다
  const requestConfirm = () => {
    if (missedLines.length > 0 && !showMissedWarning) {
      setShowMissedWarning(true);
      return;
    }
    setShowMissedWarning(false);
    if (unlinked.length > 0) {
      setShowLinkWarning(true);
      return;
    }
    handleConfirm();
  };

  const goToParticipants = () => {
    setShowLinkWarning(false);
    participantsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  // 보관(숨김)·해제. 지우지 않고, 이 회의록의 할 일도 그대로 둔다 (D-025)
  const handleArchive = () => {
    const message = isDirty
      ? `${ARCHIVE_CONFIRM_MESSAGE}\n저장 안 한 수정은 반영되지 않아요.`
      : ARCHIVE_CONFIRM_MESSAGE;
    if (!window.confirm(message)) {
      return;
    }
    runAction(async () => {
      applyNote(await archiveMeetingNote(noteId));
      setActionMessage('보관했어요. 미팅 기록의 "보관함"에서 다시 꺼낼 수 있어요.');
      window.dispatchEvent(new Event('meeting-notes:changed'));
    });
  };

  const handleUnarchive = () => runAction(async () => {
    applyNote(await unarchiveMeetingNote(noteId));
    setActionMessage('보관을 해제했어요.');
    window.dispatchEvent(new Event('meeting-notes:changed'));
  });

  if (loadMessage) {
    return (
      <div className="p-6">
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadMessage}</p>
        <button type="button" onClick={() => navigate('/meeting-notes')} className="mt-3 text-sm font-semibold text-blue-600 hover:underline">← 미팅 기록으로</button>
      </div>
    );
  }

  if (!meetingNote) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 회의록을 불러오는 중…
      </div>
    );
  }

  const droppedItems = draftExtras.droppedItems || [];

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto p-6">
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-left">
          <h2 className="text-[22px] font-bold tracking-tight text-slate-900" style={{ fontFamily: 'var(--display)' }}>
            {meetingNote.status === 'CONFIRMED' ? '확정한 회의록' : archived ? '보관한 회의록' : '확인하고 확정하기'}
          </h2>
          <StatusBadge status={meetingNote.status} />
          {archived && <ArchivedBadge />}
          <p className="text-sm text-slate-500">
            {formatMeetingDateTime(meetingNote.occurredAt)}
            {meetingNote.location ? ` · ${meetingNote.location}` : ''}
            {readOnly ? '' : ' · 틀린 칸만 고치세요. 항목을 누르면 근거 문장이 표시돼요.'}
          </p>
        </div>

        {draftExtras.notice && (
          <p className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-left text-xs text-blue-800">
            {draftExtras.notice}
          </p>
        )}

        {archived && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-left text-xs text-slate-700">
            <span>
              {formatMeetingDateTime(note.archivedAt)}에 보관한 회의록이에요. 목록·확인 대기함에서 숨겨져 있고, 고치거나 확정하려면 보관을 해제해 주세요.
            </span>
            <button
              type="button"
              onClick={handleUnarchive}
              disabled={isSaving}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              보관 해제
            </button>
          </div>
        )}

        {note.llmFallbackReason && (
          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-left text-xs text-amber-800">
            {note.meetingNote?.generatedBy === 'LLM'
              ? '원문이 길어 AI가 일부를 정리하지 못했을 수 있어요. 원문과 비교해 빠진 내용을 채워 주세요.'
              : 'AI가 정리하지 못해 빈 회의록을 만들었어요. 메모는 저장돼 있으니 직접 채우거나, AI 서버를 확인한 뒤 새로 만들어 주세요.'}
          </p>
        )}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          {/* 아래 문항을 고치는 동안에도 강조된 근거가 보이도록 원문은 붙어 있게 */}
          <Card
            title="원문"
            subtitle={sourceLabel(note.source.sourceType, meetingNote.sourceRefs.length)}
            className="xl:sticky xl:top-0 xl:max-h-[calc(100vh-11rem)] xl:overflow-y-auto"
          >
            <SourcePanel content={content} evidence={selectedEvidence} />
          </Card>

          <Card title="회의록" subtitle={isLight ? '여러 명 방문 · 사람별 3칸' : null}>
            <div className="space-y-4">
              <div ref={missedRef} className="scroll-mt-4">
                <MissedLinesPanel lines={missedLines} busy={isSaving} onAdd={handleAddMissed} onDismiss={handleDismissMissed} onSelect={setSelectedEvidence} />
                {hiddenCount > 0 && (
                  <button type="button" onClick={handleShowDismissed} className="mt-1 text-[11px] text-slate-500 hover:underline">
                    "넣지 않기"로 숨긴 줄 {hiddenCount}개 다시 보기
                  </button>
                )}
              </div>

              <div ref={participantsRef} className="scroll-mt-4">
                <ParticipantCandidatesPanel
                  participants={meetingNote.participants}
                  identityResolutions={draftExtras.identityResolutions}
                  readOnly={readOnly}
                  onItemsChange={handleIdentityItems}
                />
              </div>

              {isLight ? (
                <div className="space-y-2">
                  {(perPerson || []).length === 0 && (
                    <p className="rounded-xl border border-dashed border-amber-300 bg-amber-50/60 px-3 py-2 text-xs text-amber-700">
                      만난 사람이 없어 사람별 칸을 만들지 못했어요 · 확인 필요
                    </p>
                  )}
                  {(perPerson || []).map((person, index) => (
                    <PerPersonCard
                      key={person.displayName}
                      person={person}
                      slots={PER_PERSON_SLOTS}
                      readOnly={readOnly}
                      sentences={sentences}
                      sourceContent={content}
                      selectedEvidence={selectedEvidence}
                      onSelectEvidence={setSelectedEvidence}
                      onChange={(next) => setPerPerson((prev) => prev.map((current, currentIndex) => (currentIndex === index ? next : current)))}
                    />
                  ))}
                </div>
              ) : (
                FIELD_DEFS.map(({ key, label }) => (
                  <FieldSection
                    key={key}
                    label={label}
                    items={fields[key]}
                    readOnly={readOnly}
                    sentences={sentences}
                    sourceContent={content}
                    selectedEvidence={selectedEvidence}
                    onSelectEvidence={setSelectedEvidence}
                    onChangeItems={(items) => setFields((prev) => ({ ...prev, [key]: items }))}
                  />
                ))
              )}

              {droppedItems.length > 0 && (
                <details className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  <summary className="cursor-pointer">AI가 근거를 원문에서 못 찾아 뺀 항목 {droppedItems.length}개</summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {droppedItems.map((item, index) => (
                      <li key={index}>{item.text || item.evidence} — {item.reason}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </Card>

          <Card title="할 일" subtitle={tasks ? `${tasks.length}건 · 확인 안 함 ${draftTaskCount}건` : null}>
            <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
              {meetingNote.status === 'DRAFT' && !archived && tasks?.length === 0 && (
                <button
                  type="button"
                  onClick={() => runTaskAction(() => importTasks(noteId))}
                  disabled={isLoadingTasks}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  회의록에서 할 일 가져오기
                </button>
              )}
              <button
                type="button"
                onClick={() => runTaskAction(async () => {})}
                disabled={isLoadingTasks}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${isLoadingTasks ? 'animate-spin' : ''}`} /> 할 일 새로고침
              </button>
            </div>
            {taskMessage && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{taskMessage}</p>}
            {counterpartSuggestions.length > 0 && !readOnly && (
              <button
                type="button"
                onClick={() => fillCounterparts(counterpartSuggestions)}
                disabled={isLoadingTasks}
                className="mb-2 w-full rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-left text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
              >
                상대방이 빈 할 일 {counterpartSuggestions.length}건에 {suggestedNames} 채우기
              </button>
            )}
            {untasked.length > 0 && !readOnly && (
              <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900">
                <p>할 일이 없는 약속·다음 접촉이 {untasked.length}건 있어요: {untasked.map((item) => item.text).join(', ')}</p>
                <button type="button" onClick={handleCreateUntasked} disabled={isSaving} className="mt-1 font-semibold text-blue-700 hover:underline disabled:opacity-50">
                  할 일 만들기
                </button>
              </div>
            )}
            {tasks === null ? (
              <p className="flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> 할 일을 불러오는 중…
              </p>
            ) : (
              <TaskDraftPanel
                tasks={tasks}
                selectedEvidence={selectedEvidence}
                readOnly={readOnly}
                onSelectEvidence={setSelectedEvidence}
                onSave={saveNoteTask}
                people={people}
                meetingQuestionIds={meetingQuestions(meetingNote, tasks)}
                currentUserId={currentUserId}
              />
            )}
            <p className="mt-2 text-[11px] text-slate-400">
              {meetingNote.status === 'CONFIRMED'
                ? '확정된 할 일의 완료·취소는 할 일 메뉴에서 해요.'
                : '할 일은 하나씩 확정하거나 취소해요. 회의록을 확정해도 할 일이 한꺼번에 확정되지 않아요.'}
            </p>
          </Card>
        </div>
      </div>

      <div className="border-t border-slate-200 bg-white/90 px-6 py-3 backdrop-blur">
        {showMissedWarning && missedLines.length > 0 && meetingNote.status === 'DRAFT' && !archived && (
          <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left">
            <div className="min-w-0 text-sm text-amber-900">
              <p className="font-semibold">회의록에 안 들어간 줄이 {missedLines.length}개 있어요</p>
              <p className="mt-0.5 text-xs">이대로 확정하면 그 줄은 할 일과 미팅 준비에 나오지 않고, 확정한 뒤에는 넣을 수 없어요.</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" onClick={() => { setShowMissedWarning(false); missedRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                빠진 줄 보기
              </button>
              <button type="button" disabled={isSaving} onClick={requestConfirm} className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm text-amber-900 hover:bg-amber-100 disabled:opacity-50">
                이대로 확정
              </button>
            </div>
          </div>
        )}
        {showLinkWarning && unlinked.length > 0 && meetingNote.status === 'DRAFT' && !archived && (
          <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left">
            <div className="min-w-0 text-sm text-amber-900">
              <p className="font-semibold">
                {identityLoaded ? '아직 사람과 연결되지 않은 참석자' : '연결 상태를 확인하지 못한 참석자'}: {unlinked.map((participant) => participant.displayName || '이름 없는 참석자').join(', ')}
              </p>
              <p className="mt-0.5 text-xs">이대로 확정하면 이 미팅이 사람 이력에 남지 않고, 확정한 뒤에는 연결할 수 없어요.</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" onClick={goToParticipants} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                참석자 연결하기
              </button>
              <button type="button" disabled={isSaving} onClick={() => { setShowLinkWarning(false); handleConfirm(); }} className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm text-amber-900 hover:bg-amber-100 disabled:opacity-50">
                연결 없이 확정
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-left text-sm text-slate-600">
            {archived ? (
              <span>
                <b className="text-slate-700">보관한 회의록</b> · 지워지지 않았고, 이 회의록의 할 일은 그대로 남아 있어요
              </span>
            ) : meetingNote.status === 'CONFIRMED' ? (
              <span>
                <b className="text-emerald-700">확정된 회의록</b>
                {note.confirmedWithoutEdit ? ' · 회의록 내용을 고치지 않고 확정' : ' · 고친 내용은 수정 기록으로 남음'}
              </span>
            ) : (
              <span>
                확정하면: 회의록이 확정되고 고친 내용은 <b>수정 기록</b>으로 남아요 · 확정한 할 일은 <b>오늘 화면과 미팅 준비</b>에 나와요
                {isDirty && <span className="ml-2 text-amber-700">· 저장 안 한 수정 있음</span>}
                {confirmBlockedReason && <span className="mt-1 block text-xs text-amber-700">{confirmBlockedReason}</span>}
              </span>
            )}
            {actionMessage && <p className="mt-1 text-xs text-blue-700">{actionMessage}</p>}
          </div>
          {archived ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/meeting-notes')}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                미팅 기록으로
              </button>
              <button
                type="button"
                onClick={handleUnarchive}
                disabled={isSaving}
                className="rounded-xl bg-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                보관 해제
              </button>
            </div>
          ) : meetingNote.status === 'CONFIRMED' ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleArchive}
                disabled={isSaving}
                className="rounded-xl px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
              >
                보관
              </button>
              <button
                type="button"
                onClick={() => navigate('/meeting-notes')}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                미팅 기록으로
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleArchive}
                disabled={isSaving}
                className="rounded-xl px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
              >
                보관
              </button>
              <button
                type="button"
                onClick={handleLater}
                disabled={isSaving}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {isDirty ? '저장하고 나중에' : '나중에'}
              </button>
              <button
                type="button"
                onClick={requestConfirm}
                disabled={isSaving || Boolean(confirmBlockedReason)}
                title={confirmBlockedReason || undefined}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                확정하기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
