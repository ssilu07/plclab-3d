import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  EyeOff,
  GitBranch,
  Layers,
  Plus,
  Redo2,
  Search,
  Trash2,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import {
  ANALOG_INPUT_IDS,
  ANALOG_OUTPUT_IDS,
  DATA_REGISTER_IDS,
  type BitAddress,
  type CmpOperand,
  type CmpOperator,
  type ConditionElement,
  type CounterId,
  type InputConditionType,
  type LadderNode,
  type LadderRung,
  type MathOp,
  type OutputInstruction,
  type OutputInstructionType,
  type PLCSnapshot,
  type TimerId,
  type WritableNumericTarget,
} from '../engine/PLCScanEngine';
import type { FactorySceneId } from '../three/FactoryScenes3D';
import { FACTORY_SCENE_DESCRIPTORS } from '../three/FactoryScenes3D';
import { buildTagCatalog } from '../data/PLCProjects';
import { HapticsBridge } from '../engine/HapticsBridge';
import { detectCoilConflicts } from '../engine/ladderDiagnostics';
import { CrossRefDialog } from './CrossRefDialog';
import { TRANSLATIONS, type Translations } from '../i18n/translations';

interface LadderEditorProps {
  rungs: LadderRung[];
  snapshot: PLCSnapshot;
  sceneId: FactorySceneId;
  canUndo?: boolean;
  canRedo?: boolean;
  t?: Translations;
  onUndo?: () => void;
  onRedo?: () => void;
  onChangeRungs: (next: LadderRung[]) => void;
  onPlayClick: () => void;
}

type InsertTarget =
  | { kind: 'chain'; rungId: string; index: number }
  | { kind: 'branchLeg'; rungId: string; branchId: string; legIndex: number; index: number }
  | { kind: 'output'; rungId: string };

type EditTarget =
  | { kind: 'element'; rungId: string; element: ConditionElement }
  | { kind: 'output'; rungId: string; output: OutputInstruction };

const NUMERIC_OPERAND_OPTIONS: CmpOperand[] = [
  'IW0', 'IW1', 'IW2', 'IW3',
  'QW0', 'QW1',
  'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7',
  'C0.CV', 'C1.CV', 'C2.CV',
  'T0.ET', 'T1.ET', 'T2.ET',
];

const WRITABLE_NUMERIC_TARGETS: WritableNumericTarget[] = [
  'QW0', 'QW1',
  ...DATA_REGISTER_IDS,
];

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Accessible native <dialog> wrapper following modern-web-guidance:
 * uses showModal(), closedby="any" with pointerdown/pointerup fallback, and overscroll-behavior: contain.
 */
export const NativeModalDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  titleId: string;
  children: React.ReactNode;
  className?: string;
}> = ({ open, onClose, titleId, children, className = '' }) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      // 'close' arrives late; ignore it if the dialog was reopened meanwhile
      if (dialog.open) return;
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        if (e.target !== dialog) return false;
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className={`hmi-sheet-dialog border border-slate-700/80 bg-slate-900 p-0 text-slate-100 shadow-2xl ${className}`}
    >
      {children}
    </dialog>
  );
};

export const LadderEditor: React.FC<LadderEditorProps> = ({
  rungs,
  snapshot,
  sceneId,
  canUndo = false,
  canRedo = false,
  t = TRANSLATIONS.en,
  onUndo,
  onRedo,
  onChangeRungs,
  onPlayClick,
}) => {
  const [insertTarget, setInsertTarget] = useState<InsertTarget | null>(null);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [crossRefOpen, setCrossRefOpen] = useState(false);
  const [crossRefTag, setCrossRefTag] = useState<string>('');
  const [highlightRungId, setHighlightRungId] = useState<string | null>(null);
  const rungElementsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const pickerTitleId = useId();
  const inspectorTitleId = useId();

  const { groups: tagGroups, flatLabels } = useMemo(
    () => buildTagCatalog(sceneId, FACTORY_SCENE_DESCRIPTORS),
    [sceneId]
  );

  const coilDiagnostics = useMemo(() => detectCoilConflicts(rungs), [rungs]);

  const handleOpenCrossRef = (tag = '') => {
    onPlayClick();
    setCrossRefTag(tag);
    setCrossRefOpen(true);
  };

  const handleJumpToRung = (rungId: string) => {
    const el = rungElementsRef.current[rungId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setHighlightRungId(rungId);
    window.setTimeout(() => {
      setHighlightRungId((cur) => (cur === rungId ? null : cur));
    }, 1800);
  };

  const isRunning = snapshot.running;
  const energized = snapshot.energizedIds;
  const activeContacts = snapshot.activeContacts;

  const readLiveNumeric = (expr: string | undefined): string => {
    if (!expr) return '0';
    if (expr.startsWith('IW')) return String(Math.round(snapshot.analogInputs[Number(expr.slice(2))] ?? 0));
    if (expr.startsWith('QW')) return `${(snapshot.analogOutputs[Number(expr.slice(2))] ?? 0).toFixed(1)}%`;
    if (expr.startsWith('D')) return (snapshot.dataRegisters[Number(expr.slice(1))] ?? 0).toFixed(1);
    return expr;
  };

  const updateNodesRecursively = (
    nodes: LadderNode[],
    updater: (list: LadderNode[]) => LadderNode[]
  ): LadderNode[] => {
    const mapped = nodes.map((node) => {
      if (node.kind === 'branch') {
        return {
          ...node,
          branches: node.branches.map((leg) => updateNodesRecursively(leg, updater)),
        };
      }
      return node;
    });
    return updater(mapped);
  };

  const handleInsertCondition = (type: InputConditionType) => {
    if (!insertTarget) return;
    onPlayClick();
    HapticsBridge.light();
    const newEl: ConditionElement = {
      kind: 'element',
      id: uid('el'),
      type,
      tag: 'I0.0',
      ...(type === 'CMP'
        ? { cmpLeft: 'IW0' as CmpOperand, cmpOp: '>=' as CmpOperator, cmpRight: 500 }
        : {}),
    };

    const next = rungs.map((r) => {
      if (r.id !== insertTarget.rungId) return r;
      if (insertTarget.kind === 'chain') {
        const copy = [...r.inputChain];
        copy.splice(insertTarget.index, 0, newEl);
        return { ...r, inputChain: copy };
      }
      if (insertTarget.kind === 'branchLeg') {
        return {
          ...r,
          inputChain: updateNodesRecursively(r.inputChain, (list) =>
            list.map((n) => {
              if (n.kind === 'branch' && n.id === insertTarget.branchId) {
                const branches = n.branches.map((leg, idx) => {
                  if (idx !== insertTarget.legIndex) return leg;
                  const nextLeg = [...leg];
                  nextLeg.splice(insertTarget.index, 0, newEl);
                  return nextLeg;
                });
                return { ...n, branches };
              }
              return n;
            })
          ),
        };
      }
      return r;
    });

    onChangeRungs(next);
    setInsertTarget(null);
    setEditTarget({ kind: 'element', rungId: insertTarget.rungId, element: newEl });
  };

  const handleInsertBranch = () => {
    if (!insertTarget || insertTarget.kind === 'output') return;
    onPlayClick();
    HapticsBridge.light();
    const newBranch: LadderNode = {
      kind: 'branch',
      id: uid('br'),
      branches: [
        [{ kind: 'element', id: uid('el'), type: 'NO', tag: 'I0.0' }],
        [{ kind: 'element', id: uid('el'), type: 'NO', tag: 'Q0.0' }],
      ],
    };

    const next = rungs.map((r) => {
      if (r.id !== insertTarget.rungId) return r;
      if (insertTarget.kind === 'chain') {
        const copy = [...r.inputChain];
        copy.splice(insertTarget.index, 0, newBranch);
        return { ...r, inputChain: copy };
      }
      if (insertTarget.kind === 'branchLeg') {
        return {
          ...r,
          inputChain: updateNodesRecursively(r.inputChain, (list) =>
            list.map((n) => {
              if (n.kind === 'branch' && n.id === insertTarget.branchId) {
                const branches = n.branches.map((leg, idx) => {
                  if (idx !== insertTarget.legIndex) return leg;
                  const nextLeg = [...leg];
                  nextLeg.splice(insertTarget.index, 0, newBranch);
                  return nextLeg;
                });
                return { ...n, branches };
              }
              return n;
            })
          ),
        };
      }
      return r;
    });

    onChangeRungs(next);
    setInsertTarget(null);
  };

  const handleInsertOutput = (type: OutputInstructionType) => {
    if (!insertTarget || insertTarget.kind !== 'output') return;
    onPlayClick();
    HapticsBridge.light();
    const defaultTarget: BitAddress | TimerId | CounterId | WritableNumericTarget =
      type === 'TON' || type === 'TOF' || type === 'TP' || type === 'RTO'
        ? 'T0'
        : type === 'CTU' || type === 'CTD' || type === 'RES'
          ? 'C0'
          : type === 'MOVE' || type === 'MATH' || type === 'SCALE' || type === 'LIMIT'
            ? 'D0'
            : type === 'PID'
              ? 'QW0'
              : 'Q0.0';

    const newOut: OutputInstruction = {
      id: uid('out'),
      type,
      target: defaultTarget,
      ...(type === 'TON' || type === 'TOF' || type === 'TP' || type === 'RTO' ? { preset: 3000 } : {}),
      ...(type === 'CTU' || type === 'CTD' ? { preset: 3 } : {}),
      ...(type === 'MOVE' ? { srcA: 'IW0' } : {}),
      ...(type === 'MATH' ? { mathOp: 'ADD', srcA: 'D0', srcB: '1' } : {}),
      ...(type === 'SCALE'
        ? { srcA: 'IW0', scaleInMin: 0, scaleInMax: 1000, scaleOutMin: 0, scaleOutMax: 100 }
        : {}),
      ...(type === 'LIMIT' ? { srcA: 'D0', limitMin: 0, limitMax: 100 } : {}),
      ...(type === 'PID'
        ? { srcA: 'D0', pidSp: 65, pidKp: 3.5, pidKi: 0.5, pidKd: 0.25, pidOutMin: 0, pidOutMax: 100 }
        : {}),
    };

    const next = rungs.map((r) =>
      r.id === insertTarget.rungId ? { ...r, outputs: [...r.outputs, newOut] } : r
    );
    onChangeRungs(next);
    setInsertTarget(null);
    setEditTarget({ kind: 'output', rungId: insertTarget.rungId, output: newOut });
  };

  const handleAddRung = () => {
    onPlayClick();
    HapticsBridge.light();
    const newRung: LadderRung = {
      id: uid('rung'),
      comment: `Rung ${rungs.length + 1}`,
      inputChain: [{ kind: 'element', id: uid('el'), type: 'NO', tag: 'I0.0' }],
      outputs: [{ id: uid('out'), type: 'OTE', target: 'Q0.0' }],
    };
    onChangeRungs([...rungs, newRung]);
  };

  const handleDeleteRung = (rungId: string) => {
    onPlayClick();
    HapticsBridge.light();
    onChangeRungs(rungs.filter((r) => r.id !== rungId));
  };

  const handleToggleBypassRung = (rungId: string) => {
    onPlayClick();
    HapticsBridge.light();
    onChangeRungs(
      rungs.map((r) => (r.id === rungId ? { ...r, disabled: !r.disabled } : r))
    );
  };

  const cloneNodeIds = (node: LadderNode): LadderNode => {
    if (node.kind === 'element') {
      return { ...node, id: uid('el') };
    }
    return {
      ...node,
      id: uid('br'),
      branches: node.branches.map((leg) => leg.map(cloneNodeIds)),
    };
  };

  const handleDuplicateRung = (rungIndex: number) => {
    onPlayClick();
    HapticsBridge.light();
    const orig = rungs[rungIndex];
    if (!orig) return;
    const copy: LadderRung = {
      ...orig,
      id: uid('rung'),
      comment: orig.comment ? `${orig.comment} (copy)` : `Rung ${rungIndex + 2} (copy)`,
      inputChain: orig.inputChain.map(cloneNodeIds),
      outputs: orig.outputs.map((o) => ({ ...o, id: uid('out') })),
    };
    const next = [...rungs];
    next.splice(rungIndex + 1, 0, copy);
    onChangeRungs(next);
  };

  const handleMoveRung = (rungIndex: number, direction: -1 | 1) => {
    const targetIdx = rungIndex + direction;
    if (targetIdx < 0 || targetIdx >= rungs.length) return;
    onPlayClick();
    HapticsBridge.light();
    const next = [...rungs];
    const [moved] = next.splice(rungIndex, 1);
    next.splice(targetIdx, 0, moved);
    onChangeRungs(next);
  };

  const handleAddBranchLeg = (rungId: string, branchId: string) => {
    onPlayClick();
    HapticsBridge.light();
    const next = rungs.map((r) => {
      if (r.id !== rungId) return r;
      return {
        ...r,
        inputChain: updateNodesRecursively(r.inputChain, (list) =>
          list.map((n) => {
            if (n.kind === 'branch' && n.id === branchId) {
              return {
                ...n,
                branches: [
                  ...n.branches,
                  [{ kind: 'element', id: uid('el'), type: 'NO', tag: 'M0.0' }],
                ],
              };
            }
            return n;
          })
        ),
      };
    });
    onChangeRungs(next);
  };

  const handleUpdateElement = (rungId: string, updated: ConditionElement) => {
    const next = rungs.map((r) => {
      if (r.id !== rungId) return r;
      return {
        ...r,
        inputChain: updateNodesRecursively(r.inputChain, (list) =>
          list.map((n) => (n.kind === 'element' && n.id === updated.id ? updated : n))
        ),
      };
    });
    onChangeRungs(next);
    setEditTarget({ kind: 'element', rungId, element: updated });
  };

  const handleDeleteElement = (rungId: string, elId: string) => {
    onPlayClick();
    HapticsBridge.light();
    const next = rungs.map((r) => {
      if (r.id !== rungId) return r;
      const prune = (list: LadderNode[]): LadderNode[] => {
        const res: LadderNode[] = [];
        for (const n of list) {
          if (n.kind === 'element') {
            if (n.id !== elId) res.push(n);
          } else {
            const nextBranches = n.branches
              .map((leg) => prune(leg))
              .filter((leg) => leg.length > 0);
            if (nextBranches.length >= 2) {
              res.push({ ...n, branches: nextBranches });
            } else if (nextBranches.length === 1) {
              res.push(...nextBranches[0]);
            }
          }
        }
        return res;
      };
      return { ...r, inputChain: prune(r.inputChain) };
    });
    onChangeRungs(next);
    setEditTarget(null);
  };

  const handleWrapInBranch = (rungId: string, el: ConditionElement) => {
    onPlayClick();
    HapticsBridge.light();
    const branchNode: LadderNode = {
      kind: 'branch',
      id: uid('br'),
      branches: [
        [el],
        [{ kind: 'element', id: uid('el'), type: 'NO', tag: 'Q0.0' }],
      ],
    };
    const next = rungs.map((r) => {
      if (r.id !== rungId) return r;
      return {
        ...r,
        inputChain: updateNodesRecursively(r.inputChain, (list) =>
          list.map((n) => (n.kind === 'element' && n.id === el.id ? branchNode : n))
        ),
      };
    });
    onChangeRungs(next);
    setEditTarget(null);
  };

  const handleUpdateOutput = (rungId: string, updated: OutputInstruction) => {
    const next = rungs.map((r) => {
      if (r.id !== rungId) return r;
      return {
        ...r,
        outputs: r.outputs.map((o) => (o.id === updated.id ? updated : o)),
      };
    });
    onChangeRungs(next);
    setEditTarget({ kind: 'output', rungId, output: updated });
  };

  const handleDeleteOutput = (rungId: string, outId: string) => {
    onPlayClick();
    HapticsBridge.light();
    const next = rungs.map((r) => {
      if (r.id !== rungId) return r;
      return { ...r, outputs: r.outputs.filter((o) => o.id !== outId) };
    });
    onChangeRungs(next);
    setEditTarget(null);
  };

  const renderConditionSymbol = (el: ConditionElement) => {
    if (el.type === 'NO') return '—[   ]—';
    if (el.type === 'NC') return '—[ / ]—';
    if (el.type === 'P_TRIG') return '—[ P ]—';
    if (el.type === 'N_TRIG') return '—[ N ]—';
    const rhs = el.cmpRightTag ? el.cmpRightTag : (el.cmpRight ?? 0);
    return `${el.cmpLeft ?? 'C0.CV'} ${el.cmpOp ?? '>='} ${rhs}`;
  };

  const renderElementNode = (rungId: string, el: ConditionElement) => {
    const isEnergized = isRunning && energized.has(el.id);
    const isClosed = isRunning && activeContacts.has(el.id);
    const label = el.type === 'CMP' ? 'COMPARE' : flatLabels[el.tag] || el.tag;

    return (
      <button
        key={el.id}
        type="button"
        data-node={el.id}
        onClick={() => {
          onPlayClick();
          setEditTarget({ kind: 'element', rungId, element: el });
        }}
        className={`touch-target hmi-bezel-btn group relative flex min-w-[92px] flex-col items-center rounded-lg border px-2 py-1.5 text-center transition-all ${
          isEnergized
            ? 'border-emerald-400 bg-emerald-950/65 text-emerald-200 plc-energized-node'
            : isClosed
              ? 'border-emerald-600/60 bg-slate-800/95 text-emerald-300'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:border-sky-500/70'
        }`}
      >
        <span
          className={`text-[10px] font-bold tracking-wider uppercase ${
            isEnergized ? 'text-emerald-300' : 'text-sky-400'
          }`}
        >
          {el.type === 'CMP' ? 'CMP' : el.tag}
        </span>
        <span className="my-0.5 font-mono text-xs font-extrabold tracking-tight tabular-nums">
          {renderConditionSymbol(el)}
        </span>
        <span className="max-w-[104px] truncate text-[10px] text-slate-400">
          {label}
        </span>
      </button>
    );
  };

  const renderWire = (active: boolean, widthClass = 'w-4') => (
    <div
      className={`h-[3px] shrink-0 transition-colors ${widthClass} ${
        active ? 'plc-energized-line' : 'bg-slate-600/80'
      }`}
    />
  );

  const renderNodeList = (
    rungId: string,
    nodes: LadderNode[],
    context: { kind: 'chain' } | { kind: 'branchLeg'; branchId: string; legIndex: number },
    startEnergized: boolean
  ): React.ReactNode => {
    const addButton = (idx: number, activeLine: boolean) => (
      <div className="flex items-center" key={`slot-${idx}`}>
        {renderWire(activeLine, 'w-2.5')}
        <button
          type="button"
          aria-label="Add instruction"
          onClick={() => {
            onPlayClick();
            setInsertTarget(
              context.kind === 'chain'
                ? { kind: 'chain', rungId, index: idx }
                : {
                    kind: 'branchLeg',
                    rungId,
                    branchId: context.branchId,
                    legIndex: context.legIndex,
                    index: idx,
                  }
            );
          }}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-400 transition hover:border-sky-400 hover:bg-sky-950 hover:text-sky-300"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        {renderWire(activeLine, 'w-2.5')}
      </div>
    );

    return (
      <div className="flex items-center">
        {addButton(0, isRunning && startEnergized)}
        {nodes.map((node, i) => {
          const outEnergized = isRunning && energized.has(`${node.id}:out`);
          if (node.kind === 'element') {
            return (
              <React.Fragment key={node.id}>
                {renderElementNode(rungId, node)}
                {addButton(i + 1, outEnergized)}
              </React.Fragment>
            );
          }

          const branchInEnergized = isRunning && energized.has(`${node.id}:in`);
          return (
            <React.Fragment key={node.id}>
              <div className="relative flex flex-col gap-2 rounded-xl border border-dashed border-slate-700/90 bg-slate-900/50 px-2 py-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="flex items-center gap-1 text-[9px] font-semibold tracking-wider text-amber-400 uppercase">
                    <GitBranch className="h-3 w-3" /> OR Branch
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAddBranchLeg(rungId, node.id)}
                    className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-amber-400 hover:text-amber-300"
                  >
                    + Leg
                  </button>
                </div>
                {node.branches.map((leg, bIdx) => {
                  const legStart =
                    branchInEnergized && energized.has(`${node.id}:b${bIdx}:start`);
                  const legEnd = isRunning && energized.has(`${node.id}:b${bIdx}:end`);
                  return (
                    <div key={`${node.id}-leg-${bIdx}`} className="flex items-center">
                      <div
                        className={`h-[3px] w-2 shrink-0 ${
                          legStart ? 'plc-energized-line' : 'bg-slate-600/80'
                        }`}
                      />
                      {renderNodeList(
                        rungId,
                        leg,
                        { kind: 'branchLeg', branchId: node.id, legIndex: bIdx },
                        legStart
                      )}
                      <div
                        className={`h-[3px] w-2 shrink-0 ${
                          legEnd ? 'plc-energized-line' : 'bg-slate-600/80'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              {addButton(i + 1, outEnergized)}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  const renderOutputBlock = (rungId: string, out: OutputInstruction) => {
    const rungEnergized = isRunning && energized.has(out.id);
    const coilOn = isRunning && (energized.has(`${out.id}:coil`) || energized.has(`${out.id}:done`));
    const isTimer = out.type === 'TON' || out.type === 'TOF' || out.type === 'TP' || out.type === 'RTO';
    const isCounter = out.type === 'CTU' || out.type === 'CTD';

    if (isTimer) {
      const tState = snapshot.timers[out.target as TimerId];
      const pt = out.preset ?? tState?.pt ?? 3000;
      const et = tState?.et ?? 0;
      const pct = pt > 0 ? Math.min(100, Math.round((et / pt) * 100)) : 0;
      return (
        <button
          key={out.id}
          type="button"
          onClick={() => {
            onPlayClick();
            setEditTarget({ kind: 'output', rungId, output: out });
          }}
          className={`touch-target hmi-bezel-btn flex min-w-[138px] flex-col rounded-lg border px-2.5 py-1.5 text-left transition ${
            tState?.dn && isRunning
              ? 'border-emerald-400 bg-emerald-950/70 plc-energized-node'
              : rungEnergized
                ? 'border-amber-400/80 bg-amber-950/40'
                : 'border-slate-700 bg-slate-800/95 hover:border-sky-500'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-amber-300">
              {out.type} {out.target}
            </span>
            <span
              className={`rounded px-1 text-[9px] font-bold ${
                tState?.dn && isRunning
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {tState?.dn && isRunning ? 'DN' : 'TIM'}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-200 tabular-nums">
            ET: {(et / 1000).toFixed(1)}s / {(pt / 1000).toFixed(1)}s
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
            <div
              className={`h-full transition-all ${
                tState?.dn ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </button>
      );
    }

    if (isCounter) {
      const cState = snapshot.counters[out.target as CounterId];
      const pv = out.preset ?? cState?.pv ?? 3;
      const cv = cState?.cv ?? 0;
      return (
        <button
          key={out.id}
          type="button"
          onClick={() => {
            onPlayClick();
            setEditTarget({ kind: 'output', rungId, output: out });
          }}
          className={`touch-target hmi-bezel-btn flex min-w-[132px] flex-col rounded-lg border px-2.5 py-1.5 text-left transition ${
            cState?.dn && isRunning
              ? 'border-emerald-400 bg-emerald-950/70 plc-energized-node'
              : rungEnergized
                ? 'border-cyan-400/80 bg-cyan-950/40'
                : 'border-slate-700 bg-slate-800/95 hover:border-sky-500'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-cyan-300">
              {out.type} {out.target}
            </span>
            <span
              className={`rounded px-1 text-[9px] font-bold ${
                cState?.dn && isRunning
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {cState?.dn && isRunning ? 'DN' : 'CNT'}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] font-semibold text-slate-100 tabular-nums">
            CV: {cv} / PV: {pv}
          </div>
        </button>
      );
    }

    if (out.type === 'MOVE' || out.type === 'MATH' || out.type === 'SCALE' || out.type === 'LIMIT') {
      const outLive = readLiveNumeric(out.target);
      return (
        <button
          key={out.id}
          type="button"
          onClick={() => {
            onPlayClick();
            setEditTarget({ kind: 'output', rungId, output: out });
          }}
          className={`touch-target hmi-bezel-btn flex min-w-[156px] flex-col rounded-lg border px-2.5 py-1.5 text-left transition ${
            coilOn || rungEnergized
              ? 'border-emerald-400 bg-emerald-950/60 plc-energized-node'
              : 'border-slate-700 bg-slate-800/95 hover:border-sky-500'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-sky-300">
              {out.type === 'MATH' ? out.mathOp ?? 'ADD' : out.type}
            </span>
            <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
              {out.target}={outLive}
            </span>
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-300 tabular-nums">
            {out.type === 'MOVE' && `${out.srcA ?? 'IW0'} → ${out.target}`}
            {out.type === 'MATH' && `${out.srcA ?? 'D0'} ${out.mathOp ?? 'ADD'} ${out.srcB ?? '1'}`}
            {out.type === 'SCALE' && `${out.srcA ?? 'IW0'} [${out.scaleInMin ?? 0}..${out.scaleInMax ?? 1000}]→[${out.scaleOutMin ?? 0}..${out.scaleOutMax ?? 100}]`}
            {out.type === 'LIMIT' && `${out.srcA ?? 'D0'} clamp [${out.limitMin ?? 0}..${out.limitMax ?? 100}]`}
          </div>
        </button>
      );
    }

    if (out.type === 'PID') {
      const pidSt = snapshot.pidStates[out.id];
      const sp = out.pidSpTag ? readLiveNumeric(out.pidSpTag) : String(out.pidSp ?? 65);
      const pv = readLiveNumeric(out.srcA ?? 'D0');
      const outPct = pidSt ? pidSt.output.toFixed(1) : '0.0';
      return (
        <button
          key={out.id}
          type="button"
          onClick={() => {
            onPlayClick();
            setEditTarget({ kind: 'output', rungId, output: out });
          }}
          className={`touch-target hmi-bezel-btn flex min-w-[168px] flex-col rounded-lg border px-2.5 py-1.5 text-left transition ${
            rungEnergized
              ? 'border-emerald-400 bg-emerald-950/65 plc-energized-node'
              : 'border-slate-700 bg-slate-800/95 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-amber-300">
              PID → {out.target}
            </span>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
              {outPct}%
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px] text-slate-300 tabular-nums">
            <span>SP:{sp}</span>
            <span>PV:{pv}</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
            <div
              className="h-full bg-amber-400 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, Number(outPct)))}%` }}
            />
          </div>
        </button>
      );
    }

    const glyph =
      out.type === 'OTE'
        ? '—(   )—'
        : out.type === 'SET'
          ? '—( S )—'
          : out.type === 'RESET'
            ? '—( R )—'
            : '—(RES)—';

    const label = flatLabels[out.target] || out.target;

    return (
      <button
        key={out.id}
        type="button"
        data-node={out.id}
        onClick={() => {
          onPlayClick();
          setEditTarget({ kind: 'output', rungId, output: out });
        }}
        className={`touch-target hmi-bezel-btn flex min-w-[106px] flex-col items-center rounded-lg border px-2.5 py-1.5 text-center transition ${
          coilOn || rungEnergized
            ? 'border-emerald-400 bg-emerald-950/70 text-emerald-200 plc-energized-node'
            : 'border-slate-700 bg-slate-800/95 text-slate-200 hover:border-sky-500'
        }`}
      >
        <span
          className={`text-[10px] font-bold uppercase ${
            coilOn ? 'text-emerald-300' : 'text-violet-300'
          }`}
        >
          {out.target}
        </span>
        <span className="my-0.5 font-mono text-xs font-extrabold">{glyph}</span>
        <span className="max-w-[116px] truncate text-[10px] text-slate-400">{label}</span>
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#090f1b]">
      {/* Ladder Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 bg-slate-900/90 px-2.5 py-1.5 sm:px-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
          <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="hidden sm:inline">LADDER LOGIC (IEC 61131-3)</span>
          <span className="sm:hidden">LADDER</span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
            {rungs.length} {rungs.length === 1 ? 'Rung' : 'Rungs'}
          </span>
          {coilDiagnostics.conflicts.length > 0 && (
            <button
              type="button"
              onClick={() => handleOpenCrossRef(coilDiagnostics.conflicts[0].tag)}
              title={coilDiagnostics.conflicts.map((c) => c.message).join('\n')}
              className="flex items-center gap-1 rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30"
            >
              <AlertTriangle className="h-3 w-3 text-amber-400" />
              <span>{coilDiagnostics.conflicts.length} {t.coilWarnings}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleOpenCrossRef('')}
            title={t.crossRefTitle}
            className="flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 text-[11px] font-semibold text-slate-200 transition hover:border-sky-400 hover:text-sky-200"
          >
            <Search className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden sm:inline">{t.crossRef}</span>
          </button>
          {onUndo && onRedo && (
            <div className="flex items-center gap-1 mr-0.5">
              <button
                type="button"
                aria-label="Undo ladder edit (Ctrl+Z)"
                title="Undo (Ctrl+Z)"
                disabled={!canUndo}
                onClick={() => {
                  onPlayClick();
                  HapticsBridge.light();
                  onUndo();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 transition hover:border-sky-400 disabled:opacity-35 disabled:pointer-events-none"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Redo ladder edit (Ctrl+Y)"
                title="Redo (Ctrl+Y)"
                disabled={!canRedo}
                onClick={() => {
                  onPlayClick();
                  HapticsBridge.light();
                  onRedo();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 transition hover:border-sky-400 disabled:opacity-35 disabled:pointer-events-none"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            data-tour="add-rung"
            onClick={handleAddRung}
            className="hmi-bezel-btn flex h-8 items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.addRung}
          </button>
        </div>
      </div>

      {/* Scrollable Ladder Canvas */}
      <div
        role="region"
        aria-label="Ladder Logic Diagram Canvas"
        tabIndex={0}
        className="ladder-canvas-bg min-h-0 flex-1 overflow-auto px-2 py-3 pb-12"
      >
        <div className="relative inline-flex min-w-full flex-col gap-3">
          {rungs.map((rung, rIdx) => {
            const isDisabled = Boolean(rung.disabled);
            const l1On = !isDisabled && isRunning && energized.has(`rung:${rung.id}:L1`);
            const busOn = !isDisabled && isRunning && energized.has(`rung:${rung.id}:bus`);
            const rungConflicts = coilDiagnostics.byRungId[rung.id] ?? [];
            const isHighlighted = highlightRungId === rung.id;

            return (
              <div
                key={rung.id}
                ref={(el) => {
                  rungElementsRef.current[rung.id] = el;
                }}
                className={`flex flex-col rounded-xl border shadow-sm transition-all ${
                  isHighlighted
                    ? 'border-sky-400 bg-sky-950/35 ring-2 ring-sky-400/50'
                    : isDisabled
                      ? 'border-dashed border-amber-500/50 bg-slate-900/35 opacity-60'
                      : rungConflicts.length > 0
                        ? 'border-amber-500/60 bg-slate-900/65'
                        : 'border-slate-800/90 bg-slate-900/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 px-3 py-1 text-[11px]">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono font-bold text-slate-300 tabular-nums">
                      R{String(rIdx + 1).padStart(2, '0')}
                    </span>
                    {isDisabled && (
                      <span className="rounded border border-amber-500/40 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-300">
                        {t.bypassed}
                      </span>
                    )}
                    {rungConflicts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleOpenCrossRef(rungConflicts[0].tag)}
                        title={rungConflicts.map((c) => c.message).join('\n')}
                        className="flex shrink-0 items-center gap-1 rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200 hover:bg-amber-500/30"
                      >
                        <AlertTriangle className="h-3 w-3 text-amber-400" />
                        {rungConflicts[0].tag}
                      </button>
                    )}
                    <input
                      type="text"
                      value={rung.comment ?? ''}
                      aria-label={`Rung ${rIdx + 1} comment`}
                      placeholder="Add rung comment..."
                      onChange={(e) => {
                        const val = e.target.value;
                        onChangeRungs(
                          rungs.map((r) => (r.id === rung.id ? { ...r, comment: val } : r))
                        );
                      }}
                      className="min-w-0 flex-1 bg-transparent text-base text-slate-400 outline-none focus:text-slate-200 sm:text-xs"
                    />
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={t.moveUp}
                      title={t.moveUp}
                      disabled={rIdx === 0}
                      onClick={() => handleMoveRung(rIdx, -1)}
                      className="rounded p-1 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={t.moveDown}
                      title={t.moveDown}
                      disabled={rIdx === rungs.length - 1}
                      onClick={() => handleMoveRung(rIdx, 1)}
                      className="rounded p-1 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={isDisabled ? t.enableRung : t.bypassRung}
                      title={isDisabled ? t.enableRung : t.bypassRung}
                      onClick={() => handleToggleBypassRung(rung.id)}
                      className={`rounded p-1 transition ${
                        isDisabled
                          ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                          : 'text-slate-500 hover:bg-slate-800 hover:text-amber-300'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={t.duplicateRung}
                      title={t.duplicateRung}
                      onClick={() => handleDuplicateRung(rIdx)}
                      className="rounded p-1 text-slate-500 transition hover:bg-slate-800 hover:text-sky-300"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete Rung ${rIdx + 1}`}
                      title={t.deleteRung}
                      onClick={() => handleDeleteRung(rung.id)}
                      className="rounded p-1 text-slate-500 transition hover:bg-rose-950/60 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-stretch px-1 py-2.5">
                  <div className="flex flex-col items-center justify-center pr-1">
                    <span className="mb-0.5 font-mono text-[9px] font-bold text-emerald-400">
                      L1
                    </span>
                    <div
                      className={`w-1.5 flex-1 rounded-full ${
                        l1On
                          ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                          : 'bg-slate-600'
                      }`}
                    />
                  </div>

                  <div className="flex flex-1 items-center">
                    {renderNodeList(rung.id, rung.inputChain, { kind: 'chain' }, l1On)}

                    <div
                      className={`h-[3px] min-w-[20px] flex-1 ${
                        busOn ? 'plc-energized-line' : 'bg-slate-600/80'
                      }`}
                    />

                    <div className="flex flex-col gap-1.5 pl-1">
                      {rung.outputs.map((out) => (
                        <div key={out.id} className="flex items-center">
                          {renderWire(busOn, 'w-3')}
                          {renderOutputBlock(rung.id, out)}
                          {renderWire(busOn, 'w-3')}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          onPlayClick();
                          setInsertTarget({ kind: 'output', rungId: rung.id });
                        }}
                        className="mx-3 flex items-center justify-center gap-1 rounded border border-dashed border-slate-700 py-1 text-[10px] font-semibold text-slate-400 hover:border-violet-400 hover:text-violet-300"
                      >
                        <Plus className="h-3 w-3" /> Output / FB
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center pl-1">
                    <span className="mb-0.5 font-mono text-[9px] font-bold text-slate-400">
                      L2
                    </span>
                    <div className="w-1.5 flex-1 rounded-full bg-slate-600" />
                  </div>
                </div>
              </div>
            );
          })}

          {rungs.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 py-10 text-center">
              <Zap className="mb-2 h-8 w-8 text-slate-500" />
              <p className="text-sm font-medium text-slate-300">No ladder rungs yet</p>
              <button
                type="button"
                onClick={handleAddRung}
                className="mt-3 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
              >
                + Add First Rung
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Instruction Picker Native Modal */}
      <NativeModalDialog
        open={insertTarget !== null}
        onClose={() => setInsertTarget(null)}
        titleId={pickerTitleId}
      >
        <div className="flex max-h-[88dvh] flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3">
            <h1 id={pickerTitleId} className="text-sm font-bold text-slate-100">
              {insertTarget?.kind === 'output'
                ? 'Insert Output / Timer / Math / PID'
                : 'Insert Ladder Contact or Branch'}
            </h1>
            <button
              type="button"
              aria-label="Close instruction picker"
              onClick={() => setInsertTarget(null)}
              className="touch-target flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="scroll-touch grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto p-4">
          {insertTarget?.kind !== 'output' ? (
            <>
              <button
                type="button"
                onClick={() => handleInsertCondition('NO')}
                className="flex flex-col items-start rounded-xl border border-slate-700 bg-slate-800/80 p-3 text-left hover:border-emerald-400"
              >
                <span className="font-mono text-sm font-bold text-emerald-300">—[   ]— NO</span>
                <span className="mt-1 text-xs text-slate-400">Normally Open Contact</span>
              </button>
              <button
                type="button"
                onClick={() => handleInsertCondition('NC')}
                className="flex flex-col items-start rounded-xl border border-slate-700 bg-slate-800/80 p-3 text-left hover:border-amber-400"
              >
                <span className="font-mono text-sm font-bold text-amber-300">—[ / ]— NC</span>
                <span className="mt-1 text-xs text-slate-400">Normally Closed Contact</span>
              </button>
              <button
                type="button"
                onClick={() => handleInsertCondition('P_TRIG')}
                className="flex flex-col items-start rounded-xl border border-slate-700 bg-slate-800/80 p-3 text-left hover:border-sky-400"
              >
                <span className="font-mono text-sm font-bold text-sky-300">—[ P ]— Edge</span>
                <span className="mt-1 text-xs text-slate-400">Positive Rising Edge</span>
              </button>
              <button
                type="button"
                onClick={() => handleInsertCondition('N_TRIG')}
                className="flex flex-col items-start rounded-xl border border-slate-700 bg-slate-800/80 p-3 text-left hover:border-violet-400"
              >
                <span className="font-mono text-sm font-bold text-violet-300">—[ N ]— Edge</span>
                <span className="mt-1 text-xs text-slate-400">Negative Falling Edge</span>
              </button>
              <button
                type="button"
                onClick={() => handleInsertCondition('CMP')}
                className="col-span-2 flex flex-col items-start rounded-xl border border-slate-700 bg-slate-800/80 p-3 text-left hover:border-cyan-400"
              >
                <span className="font-mono text-sm font-bold text-cyan-300">[ CMP ]</span>
                <span className="mt-1 text-xs text-slate-400">Compare IW / D / CV / ET</span>
              </button>
              <button
                type="button"
                onClick={handleInsertBranch}
                className="col-span-2 flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-left hover:border-amber-400"
              >
                <div>
                  <span className="font-mono text-sm font-bold text-amber-300">
                    Parallel Branch (OR)
                  </span>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Create seal-in latch or parallel OR paths
                  </p>
                </div>
                <GitBranch className="h-5 w-5 text-amber-400" />
              </button>
            </>
          ) : (
            <>
              {(
                [
                  { type: 'OTE', title: '—( )— OTE Coil', desc: 'Energize Output / Bit', col: 'text-emerald-300' },
                  { type: 'SET', title: '—(S)— SET Latch', desc: 'Latch Bit ON', col: 'text-sky-300' },
                  { type: 'RESET', title: '—(R)— RESET', desc: 'Unlatch Bit OFF', col: 'text-rose-300' },
                  { type: 'TON', title: 'TON On-Delay', desc: 'Delay before .DN turns ON', col: 'text-amber-300' },
                  { type: 'TOF', title: 'TOF Off-Delay', desc: 'Hold .DN after input drops', col: 'text-amber-300' },
                  { type: 'TP', title: 'TP Pulse Timer', desc: 'Fixed duration pulse', col: 'text-amber-300' },
                  { type: 'RTO', title: 'RTO Retentive Timer', desc: 'Retains ET; reset via RES', col: 'text-amber-300' },
                  { type: 'CTU', title: 'CTU Count Up', desc: 'Increment on rising edge', col: 'text-cyan-300' },
                  { type: 'CTD', title: 'CTD Count Down', desc: 'Decrement on rising edge', col: 'text-cyan-300' },
                  { type: 'RES', title: 'RES Reset', desc: 'Reset Counter / Timer / Reg', col: 'text-violet-300' },
                  { type: 'MOVE', title: 'MOVE Register', desc: 'Copy IW/D value to D/QW', col: 'text-sky-300' },
                  { type: 'MATH', title: 'MATH (ADD/SUB/MUL/DIV)', desc: 'Arithmetic on D/IW/QW', col: 'text-sky-300' },
                  { type: 'SCALE', title: 'SCALE Analog Map', desc: 'Map raw IW0 -> 0..100%', col: 'text-cyan-300' },
                  { type: 'LIMIT', title: 'LIMIT Clamp', desc: 'Clamp value to [MIN..MAX]', col: 'text-cyan-300' },
                  { type: 'PID', title: 'PID Closed-Loop', desc: 'SP/PV feedback -> QW0', col: 'text-amber-300' },
                ] as const
              ).map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleInsertOutput(item.type)}
                  className="flex flex-col items-start rounded-xl border border-slate-700 bg-slate-800/80 p-2.5 text-left hover:border-sky-400"
                >
                  <span className={`font-mono text-xs font-bold ${item.col}`}>
                    {item.title}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-400">{item.desc}</span>
                </button>
              ))}
            </>
          )}
          </div>

          <div className="safe-area-bottom flex shrink-0 justify-end border-t border-slate-800 px-4 py-2.5">
            <button
              type="button"
              onClick={() => setInsertTarget(null)}
              className="touch-target rounded-lg border border-slate-700 bg-slate-800 px-4 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      </NativeModalDialog>

      {/* Smart Tag & Parameter Inspector Modal */}
      <NativeModalDialog
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        titleId={inspectorTitleId}
      >
        {editTarget && (
          <div className="flex max-h-[88dvh] flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3">
              <h1 id={inspectorTitleId} className="text-sm font-bold text-slate-100">
                {editTarget.kind === 'element'
                  ? `Edit Contact (${editTarget.element.type})`
                  : `Edit Block (${editTarget.output.type})`}
              </h1>
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setEditTarget(null)}
                className="touch-target flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="scroll-touch min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {editTarget.kind === 'element' ? (
                <>
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-400">
                      Instruction Type
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {(['NO', 'NC', 'P_TRIG', 'N_TRIG', 'CMP'] as InputConditionType[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            handleUpdateElement(editTarget.rungId, {
                              ...editTarget.element,
                              type: t,
                              ...(t === 'CMP' && !editTarget.element.cmpLeft
                                ? { cmpLeft: 'IW0', cmpOp: '>=', cmpRight: 500 }
                                : {}),
                            })
                          }
                          className={`rounded-lg border py-1.5 font-mono text-xs font-bold ${
                            editTarget.element.type === t
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                              : 'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {editTarget.element.type === 'CMP' ? (
                    <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-800/60 p-3">
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          aria-label="Comparator operand"
                          value={editTarget.element.cmpLeft ?? 'C0.CV'}
                          onChange={(e) =>
                            handleUpdateElement(editTarget.rungId, {
                              ...editTarget.element,
                              cmpLeft: e.target.value as CmpOperand,
                            })
                          }
                          className="rounded-lg border border-slate-600 bg-slate-900 px-2 py-2 font-mono text-base text-slate-100 sm:text-xs"
                        >
                          {NUMERIC_OPERAND_OPTIONS.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Comparator operator"
                          value={editTarget.element.cmpOp ?? '>='}
                          onChange={(e) =>
                            handleUpdateElement(editTarget.rungId, {
                              ...editTarget.element,
                              cmpOp: e.target.value as CmpOperator,
                            })
                          }
                          className="rounded-lg border border-slate-600 bg-slate-900 px-2 py-2 font-mono text-base text-slate-100 sm:text-xs"
                        >
                          {(['>=', '<=', '==', '!=', '>', '<'] as CmpOperator[]).map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          aria-label="Comparator target value"
                          value={editTarget.element.cmpRight ?? 0}
                          onChange={(e) =>
                            handleUpdateElement(editTarget.rungId, {
                              ...editTarget.element,
                              cmpRight: Number(e.target.value),
                            })
                          }
                          className="rounded-lg border border-slate-600 bg-slate-900 px-2 py-2 font-mono text-base text-slate-100 sm:text-xs"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-slate-400">
                        Smart Tag Picker (Mapped to Active 3D Scene)
                      </div>
                      {tagGroups.map((grp) => (
                        <div key={grp.group} className="space-y-1">
                          <div className="text-[11px] font-bold tracking-wider text-sky-400 uppercase">
                            {grp.group}
                          </div>
                          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                            {grp.items.map((item) => {
                              const selected = editTarget.element.tag === item.address;
                              return (
                                <button
                                  key={item.address}
                                  type="button"
                                  data-tag={item.address}
                                  onClick={() =>
                                    handleUpdateElement(editTarget.rungId, {
                                      ...editTarget.element,
                                      tag: item.address as BitAddress,
                                    })
                                  }
                                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                                    selected
                                      ? 'border-emerald-400 bg-emerald-950/70 text-emerald-200'
                                      : 'border-slate-800 bg-slate-800/60 text-slate-300 hover:border-slate-600'
                                  }`}
                                >
                                  <span className="truncate">
                                    <strong className="font-mono text-sky-300">
                                      {item.address}
                                    </strong>{' '}
                                    — {item.label}
                                  </span>
                                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleWrapInBranch(editTarget.rungId, editTarget.element)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-950/60"
                    >
                      <GitBranch className="h-3.5 w-3.5" /> Wrap in OR Branch
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteElement(editTarget.rungId, editTarget.element.id)
                      }
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-950/70"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {editTarget.output.type === 'TON' ||
                  editTarget.output.type === 'TOF' ||
                  editTarget.output.type === 'TP' ||
                  editTarget.output.type === 'RTO' ? (
                    <div className="space-y-3">
                      <div>
                        <div className="mb-1.5 text-xs font-semibold text-slate-400">
                          Timer Register
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as TimerId[]).map(
                            (tid) => (
                              <button
                                key={tid}
                                type="button"
                                onClick={() =>
                                  handleUpdateOutput(editTarget.rungId, {
                                    ...editTarget.output,
                                    target: tid,
                                  })
                                }
                                className={`rounded-lg border py-1.5 font-mono text-xs font-bold ${
                                  editTarget.output.target === tid
                                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                    : 'border-slate-700 bg-slate-800 text-slate-300'
                                }`}
                              >
                                {tid}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-400">
                          Preset Time PT (milliseconds)
                        </label>
                        <input
                          type="number"
                          min={100}
                          step={100}
                          value={editTarget.output.preset ?? 3000}
                          onChange={(e) =>
                            handleUpdateOutput(editTarget.rungId, {
                              ...editTarget.output,
                              preset: Math.max(100, Number(e.target.value)),
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-base text-amber-300 sm:text-sm"
                        />
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {[500, 650, 1000, 1500, 3000, 5000].map((ms) => (
                            <button
                              key={ms}
                              type="button"
                              onClick={() =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  preset: ms,
                                })
                              }
                              className="rounded border border-slate-700 bg-slate-800 px-2 py-1 font-mono text-[11px] text-slate-300 hover:border-amber-400"
                            >
                              {ms / 1000}s ({ms}ms)
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : editTarget.output.type === 'CTU' ||
                    editTarget.output.type === 'CTD' ? (
                    <div className="space-y-3">
                      <div>
                        <div className="mb-1.5 text-xs font-semibold text-slate-400">
                          Counter Register
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['C0', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'] as CounterId[]).map(
                            (cid) => (
                              <button
                                key={cid}
                                type="button"
                                onClick={() =>
                                  handleUpdateOutput(editTarget.rungId, {
                                    ...editTarget.output,
                                    target: cid,
                                  })
                                }
                                className={`rounded-lg border py-1.5 font-mono text-xs font-bold ${
                                  editTarget.output.target === cid
                                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                    : 'border-slate-700 bg-slate-800 text-slate-300'
                                }`}
                              >
                                {cid}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-400">
                          Preset Count (PV)
                        </label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={editTarget.output.preset ?? 3}
                          onChange={(e) =>
                            handleUpdateOutput(editTarget.rungId, {
                              ...editTarget.output,
                              preset: Math.max(1, Number(e.target.value)),
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-base text-cyan-300 sm:text-sm"
                        />
                      </div>
                    </div>
                  ) : editTarget.output.type === 'RES' ? (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-400">
                        Reset Counter, Timer, or Register
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['C0', 'C1', 'T0', 'T1', 'D0', 'D1', 'QW0', 'M0.0'] as const).map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                target: id,
                              })
                            }
                            className={`rounded-lg border py-1.5 font-mono text-xs font-bold ${
                              editTarget.output.target === id
                                ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                                : 'border-slate-700 bg-slate-800 text-slate-300'
                            }`}
                          >
                            {id}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : editTarget.output.type === 'MOVE' ||
                    editTarget.output.type === 'MATH' ||
                    editTarget.output.type === 'SCALE' ||
                    editTarget.output.type === 'LIMIT' ? (
                    <div className="space-y-3">
                      {editTarget.output.type === 'MATH' && (
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-400">
                            Math Operation
                          </label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {(['ADD', 'SUB', 'MUL', 'DIV'] as MathOp[]).map((op) => (
                              <button
                                key={op}
                                type="button"
                                onClick={() =>
                                  handleUpdateOutput(editTarget.rungId, {
                                    ...editTarget.output,
                                    mathOp: op,
                                  })
                                }
                                className={`rounded-lg border py-1.5 font-mono text-xs font-bold ${
                                  (editTarget.output.mathOp ?? 'ADD') === op
                                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                                    : 'border-slate-700 bg-slate-800 text-slate-300'
                                }`}
                              >
                                {op}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-400">
                            Source A (Tag or Literal)
                          </label>
                          <input
                            type="text"
                            list="numeric-tags-list"
                            value={editTarget.output.srcA ?? 'IW0'}
                            onChange={(e) =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                srcA: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-base text-sky-300 sm:text-xs"
                          />
                        </div>

                        {editTarget.output.type === 'MATH' && (
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-400">
                              Source B (Tag or Literal)
                            </label>
                            <input
                              type="text"
                              list="numeric-tags-list"
                              value={editTarget.output.srcB ?? '1'}
                              onChange={(e) =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  srcB: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-base text-sky-300 sm:text-xs"
                            />
                          </div>
                        )}

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-400">
                            Destination Register
                          </label>
                          <select
                            value={editTarget.output.target}
                            onChange={(e) =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                target: e.target.value as WritableNumericTarget,
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-base text-emerald-300 sm:text-xs"
                          >
                            {WRITABLE_NUMERIC_TARGETS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {editTarget.output.type === 'SCALE' && (
                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                          <div>
                            <label className="block text-[10px] text-slate-400">IN MIN</label>
                            <input
                              type="number"
                              value={editTarget.output.scaleInMin ?? 0}
                              onChange={(e) =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  scaleInMin: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-base sm:text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400">IN MAX</label>
                            <input
                              type="number"
                              value={editTarget.output.scaleInMax ?? 1000}
                              onChange={(e) =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  scaleInMax: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-base sm:text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400">OUT MIN</label>
                            <input
                              type="number"
                              value={editTarget.output.scaleOutMin ?? 0}
                              onChange={(e) =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  scaleOutMin: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-base sm:text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400">OUT MAX</label>
                            <input
                              type="number"
                              value={editTarget.output.scaleOutMax ?? 100}
                              onChange={(e) =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  scaleOutMax: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-base sm:text-xs"
                            />
                          </div>
                        </div>
                      )}

                      {editTarget.output.type === 'LIMIT' && (
                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                          <div>
                            <label className="block text-[10px] text-slate-400">MIN BOUND</label>
                            <input
                              type="number"
                              value={editTarget.output.limitMin ?? 0}
                              onChange={(e) =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  limitMin: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-base sm:text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400">MAX BOUND</label>
                            <input
                              type="number"
                              value={editTarget.output.limitMax ?? 100}
                              onChange={(e) =>
                                handleUpdateOutput(editTarget.rungId, {
                                  ...editTarget.output,
                                  limitMax: Number(e.target.value),
                                })
                              }
                              className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-base sm:text-xs"
                            />
                          </div>
                        </div>
                      )}

                      <datalist id="numeric-tags-list">
                        {[...ANALOG_INPUT_IDS, ...ANALOG_OUTPUT_IDS, ...DATA_REGISTER_IDS, 'C0.CV', 'T0.ET'].map(
                          (tag) => (
                            <option key={tag} value={tag} />
                          )
                        )}
                      </datalist>
                    </div>
                  ) : editTarget.output.type === 'PID' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-400">
                            Setpoint (SP)
                          </label>
                          <input
                            type="number"
                            value={editTarget.output.pidSp ?? 65}
                            onChange={(e) =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                pidSp: Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-base text-amber-300 sm:text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-400">
                            Process Variable (PV)
                          </label>
                          <select
                            value={editTarget.output.srcA ?? 'D0'}
                            onChange={(e) =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                srcA: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-base text-sky-300 sm:text-xs"
                          >
                            {['D0', 'D1', 'D2', 'IW0', 'IW1'].map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400">Kp (Prop)</label>
                          <input
                            type="number"
                            step={0.1}
                            value={editTarget.output.pidKp ?? 3.5}
                            onChange={(e) =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                pidKp: Number(e.target.value),
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-base sm:text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400">Ki (Int)</label>
                          <input
                            type="number"
                            step={0.05}
                            value={editTarget.output.pidKi ?? 0.5}
                            onChange={(e) =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                pidKi: Number(e.target.value),
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-base sm:text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400">Kd (Deriv)</label>
                          <input
                            type="number"
                            step={0.05}
                            value={editTarget.output.pidKd ?? 0.25}
                            onChange={(e) =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                pidKd: Number(e.target.value),
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-base sm:text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-400">
                          PID Control Output Target
                        </label>
                        <select
                          value={editTarget.output.target}
                          onChange={(e) =>
                            handleUpdateOutput(editTarget.rungId, {
                              ...editTarget.output,
                              target: e.target.value as WritableNumericTarget,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-base text-emerald-300 sm:text-xs"
                        >
                          {WRITABLE_NUMERIC_TARGETS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['OTE', 'SET', 'RESET'] as OutputInstructionType[]).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() =>
                              handleUpdateOutput(editTarget.rungId, {
                                ...editTarget.output,
                                type: t,
                              })
                            }
                            className={`rounded-lg border py-1.5 font-mono text-xs font-bold ${
                              editTarget.output.type === t
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                                : 'border-slate-700 bg-slate-800 text-slate-300'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>

                      {tagGroups.slice(1, 3).map((grp) => (
                        <div key={grp.group} className="space-y-1">
                          <div className="text-[11px] font-bold tracking-wider text-violet-400 uppercase">
                            {grp.group}
                          </div>
                          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                            {grp.items.map((item) => {
                              const selected = editTarget.output.target === item.address;
                              return (
                                <button
                                  key={item.address}
                                  type="button"
                                  data-coil-tag={item.address}
                                  onClick={() =>
                                    handleUpdateOutput(editTarget.rungId, {
                                      ...editTarget.output,
                                      target: item.address as BitAddress,
                                    })
                                  }
                                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                                    selected
                                      ? 'border-emerald-400 bg-emerald-950/70 text-emerald-200'
                                      : 'border-slate-800 bg-slate-800/60 text-slate-300 hover:border-slate-600'
                                  }`}
                                >
                                  <span className="truncate">
                                    <strong className="font-mono text-violet-300">
                                      {item.address}
                                    </strong>{' '}
                                    — {item.label}
                                  </span>
                                  {selected && (
                                    <ChevronRight className="h-3.5 w-3.5 text-emerald-400" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteOutput(editTarget.rungId, editTarget.output.id)
                      }
                      className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-950/70"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove Output
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="safe-area-bottom flex shrink-0 justify-end border-t border-slate-800 px-4 py-2.5">
              <button
                type="button"
                data-tour="close-inspector"
                onClick={() => setEditTarget(null)}
                className="touch-target rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </NativeModalDialog>

      <CrossRefDialog
        open={crossRefOpen}
        onClose={() => setCrossRefOpen(false)}
        rungs={rungs}
        initialTag={crossRefTag}
        tagLabels={flatLabels}
        t={t}
        onJumpToRung={handleJumpToRung}
      />
    </div>
  );
};
