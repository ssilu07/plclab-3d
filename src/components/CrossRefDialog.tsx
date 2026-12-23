import React, { useId, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import type { LadderRung } from '../engine/PLCScanEngine';
import { buildCrossReference } from '../engine/ladderDiagnostics';
import { NativeModalDialog } from './LadderEditor';
import type { Translations } from '../i18n/translations';

interface CrossRefDialogProps {
  open: boolean;
  onClose: () => void;
  rungs: LadderRung[];
  initialTag?: string;
  tagLabels: Record<string, string>;
  t: Translations;
  onJumpToRung: (rungId: string) => void;
}

export const CrossRefDialog: React.FC<CrossRefDialogProps> = ({
  open,
  onClose,
  rungs,
  initialTag,
  tagLabels,
  t,
  onJumpToRung,
}) => {
  const titleId = useId();
  const [selectedTag, setSelectedTag] = useState<string>(initialTag ?? '');
  const [query, setQuery] = useState<string>('');

  // Sync when opened with a new initialTag
  React.useEffect(() => {
    if (open && initialTag) {
      setSelectedTag(initialTag);
    }
  }, [open, initialTag]);

  const xref = useMemo(() => buildCrossReference(rungs), [rungs]);
  const allTags = useMemo(() => Object.keys(xref).sort(), [xref]);

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allTags;
    return allTags.filter(
      (tag) =>
        tag.toLowerCase().includes(q) ||
        (tagLabels[tag] ?? '').toLowerCase().includes(q)
    );
  }, [allTags, query, tagLabels]);

  const activeTag = selectedTag && xref[selectedTag] ? selectedTag : filteredTags[0] ?? '';
  const entries = activeTag ? xref[activeTag] ?? [] : [];

  return (
    <NativeModalDialog open={open} onClose={onClose} titleId={titleId}>
      <div className="flex max-h-[85dvh] w-[min(94vw,680px)] flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-sky-400" />
            <h1 id={titleId} className="text-sm font-bold text-white">
              {t.crossRefTitle}
            </h1>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
              {allTags.length} Tags
            </span>
          </div>
          <button
            type="button"
            aria-label="Close cross-reference"
            onClick={onClose}
            className="touch-target flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[200px_1fr]">
          {/* Tag List Column */}
          <div className="flex min-h-0 flex-col border-b border-slate-800 bg-slate-950/60 sm:border-r sm:border-b-0">
            <div className="border-b border-slate-800 p-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tags (I0, Q0, T0)..."
                aria-label="Filter cross-reference tags"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-400"
              />
            </div>
            <div className="scroll-touch flex max-h-36 flex-wrap gap-1 overflow-y-auto p-2 sm:max-h-none sm:flex-1 sm:flex-col sm:flex-nowrap">
              {filteredTags.map((tag) => {
                const refs = xref[tag];
                const isSel = tag === activeTag;
                const writes = refs.filter((r) => r.role === 'WRITE').length;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                      isSel
                        ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                        : 'border-slate-800/80 bg-slate-900/60 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span className="font-mono font-bold">{tag}</span>
                    <span className="flex items-center gap-1 font-mono text-[10px]">
                      {writes > 1 && (
                        <span className="rounded bg-amber-500/20 px-1 text-amber-300">!</span>
                      )}
                      <span className="rounded bg-slate-800 px-1 text-slate-400 tabular-nums">
                        {refs.length}
                      </span>
                    </span>
                  </button>
                );
              })}
              {filteredTags.length === 0 && (
                <div className="px-2 py-4 text-center text-xs text-slate-500">
                  {t.noRefs}
                </div>
              )}
            </div>
          </div>

          {/* References Detail Column */}
          <div className="scroll-touch min-h-0 overflow-y-auto p-3">
            {activeTag ? (
              <>
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <div>
                    <div className="font-mono text-base font-black text-sky-300">{activeTag}</div>
                    <div className="text-[11px] text-slate-400">
                      {tagLabels[activeTag] ?? 'PLC Address'}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {entries.length} {entries.length === 1 ? 'ref' : 'refs'}
                  </div>
                </div>

                <div className="space-y-1.5">
                  {entries.map((entry, idx) => (
                    <div
                      key={`${entry.rungId}-${entry.role}-${entry.instruction}-${idx}`}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                        entry.disabled
                          ? 'border-slate-800 bg-slate-900/40 opacity-60'
                          : 'border-slate-700/80 bg-slate-800/60'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono font-bold text-slate-200">
                            R{String(entry.rungNumber).padStart(2, '0')}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              entry.role === 'WRITE'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {entry.role === 'WRITE' ? t.write : t.read}
                          </span>
                          <span className="font-mono text-[11px] text-sky-300">
                            {entry.instruction}
                          </span>
                          {entry.disabled && (
                            <span className="rounded bg-slate-700 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                              {t.bypassed}
                            </span>
                          )}
                        </div>
                        {entry.comment && (
                          <div className="mt-1 truncate text-[11px] text-slate-400">
                            {entry.comment}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onJumpToRung(entry.rungId);
                          onClose();
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25"
                      >
                        {t.jumpToRung}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-slate-500">{t.noRefs}</div>
            )}
          </div>
        </div>
      </div>
    </NativeModalDialog>
  );
};
