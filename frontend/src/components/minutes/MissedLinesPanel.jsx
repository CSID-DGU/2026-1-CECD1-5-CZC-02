import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { TARGETS } from './missedLines';

/**
 * 메모에는 있는데 회의록에 안 들어간 줄. 규칙으로 찾은 것이라 필요 없는 줄도 있을 수 있어, 넣을지는 사람이 정한다.
 * 어디에 넣을지 분명하지 않은 줄(구역 제목이 없는 메모)은 추측하지 않고 고르게 한다.
 */
export function MissedLinesPanel({ lines, busy, onAdd, onDismiss, onSelect }) {
  const [chosen, setChosen] = useState({});
  const targetOf = (line) => chosen[line.text] ?? line.target ?? '';
  const ready = lines.filter((line) => targetOf(line));

  if (lines.length === 0) return null;
  return (
    <section aria-label="회의록에 안 들어간 줄" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-left">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
        <AlertTriangle className="h-4 w-4 shrink-0" /> 회의록에 안 들어간 줄이 {lines.length}개 있어요
      </p>
      <p className="mt-0.5 text-[11px] text-amber-800">AI가 빠뜨렸을 수 있어요. 넣으면 원문 근거와 할 일까지 같이 만들어요.</p>
      <ul className="mt-2 space-y-2">
        {lines.map((line) => (
          <li key={line.text} className="rounded-lg border border-amber-200 bg-white p-2">
            <button type="button" onClick={() => onSelect(line.text)} className="block w-full break-words text-left text-xs text-slate-800 hover:text-blue-700">
              {line.text}
            </button>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <select
                aria-label={`넣을 자리: ${line.text}`}
                value={targetOf(line)}
                disabled={busy}
                onChange={(event) => setChosen((prev) => ({ ...prev, [line.text]: event.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-700"
              >
                <option value="">어디에 넣을까요?</option>
                {TARGETS.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </select>
              <button
                type="button"
                disabled={busy || !targetOf(line)}
                onClick={() => onAdd([{ text: line.text, target: targetOf(line) }])}
                className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
              >
                넣기
              </button>
              <button type="button" disabled={busy} onClick={() => onDismiss(line.text)} className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-50 disabled:opacity-40">
                넣지 않기
              </button>
            </div>
          </li>
        ))}
      </ul>
      {ready.length > 1 && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAdd(ready.map((line) => ({ text: line.text, target: targetOf(line) })))}
          className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
        >
          자리가 정해진 {ready.length}개 모두 넣기
        </button>
      )}
    </section>
  );
}
