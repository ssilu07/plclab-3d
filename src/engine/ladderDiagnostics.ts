import type { LadderNode, LadderRung } from './PLCScanEngine';

export interface CoilConflict {
  tag: string;
  kind: 'DOUBLE_OTE' | 'OTE_MIXED_LATCH';
  rungIds: string[];
  rungNumbers: number[];
  message: string;
}

export interface TagRefEntry {
  rungId: string;
  rungNumber: number;
  comment: string;
  role: 'READ' | 'WRITE';
  instruction: string;
  disabled: boolean;
}

export type TagCrossReferenceMap = Record<string, TagRefEntry[]>;

function normalizeBaseTag(raw: string): string {
  const t = raw.trim();
  if (!t || /^-?\d+(\.\d+)?$/.test(t)) return '';
  if (t.endsWith('.DN') || t.endsWith('.CV') || t.endsWith('.ET') || t.endsWith('.PV') || t.endsWith('.PT') || t.endsWith('.Q')) {
    return t.split('.')[0];
  }
  return t;
}

function walkConditionReads(
  nodes: LadderNode[],
  onRead: (rawTag: string, instruction: string) => void
) {
  for (const node of nodes) {
    if (node.kind === 'element') {
      if (node.type === 'CMP') {
        if (node.cmpLeft) onRead(node.cmpLeft, `CMP (${node.cmpOp ?? '>='})`);
        if (node.cmpRightTag) onRead(node.cmpRightTag, `CMP (${node.cmpOp ?? '>='})`);
      } else {
        onRead(node.tag, node.type);
      }
    } else {
      for (const leg of node.branches) {
        walkConditionReads(leg, onRead);
      }
    }
  }
}

/**
 * Analyzes enabled rungs for duplicate OTE coils and mixed OTE + SET/RESET writes
 * targeting the same bit address.
 */
export function detectCoilConflicts(rungs: LadderRung[]): {
  conflicts: CoilConflict[];
  byRungId: Record<string, CoilConflict[]>;
} {
  const oteMap = new Map<string, { rungId: string; rungNumber: number }[]>();
  const latchMap = new Map<string, { rungId: string; rungNumber: number }[]>();

  rungs.forEach((rung, idx) => {
    if (rung.disabled) return;
    const rungNumber = idx + 1;
    for (const out of rung.outputs) {
      if (out.type === 'OTE') {
        const list = oteMap.get(out.target) ?? [];
        list.push({ rungId: rung.id, rungNumber });
        oteMap.set(out.target, list);
      } else if (out.type === 'SET' || out.type === 'RESET') {
        const list = latchMap.get(out.target) ?? [];
        list.push({ rungId: rung.id, rungNumber });
        latchMap.set(out.target, list);
      }
    }
  });

  const conflicts: CoilConflict[] = [];
  const byRungId: Record<string, CoilConflict[]> = {};

  const pushConflict = (conflict: CoilConflict) => {
    conflicts.push(conflict);
    for (const rid of conflict.rungIds) {
      if (!byRungId[rid]) byRungId[rid] = [];
      byRungId[rid].push(conflict);
    }
  };

  for (const [tag, entries] of oteMap.entries()) {
    const uniqueRungs = Array.from(new Map(entries.map((e) => [e.rungId, e])).values());
    const latchEntries = latchMap.get(tag) ?? [];
    if (uniqueRungs.length > 1) {
      const rungNumbers = uniqueRungs.map((e) => e.rungNumber);
      pushConflict({
        tag,
        kind: 'DOUBLE_OTE',
        rungIds: uniqueRungs.map((e) => e.rungId),
        rungNumbers,
        message: `Double-Coil: ${tag} is driven by OTE on rungs ${rungNumbers.map((n) => `R${String(n).padStart(2, '0')}`).join(', ')}. Last rung wins!`,
      });
    } else if (latchEntries.length > 0) {
      const combined = [...uniqueRungs, ...latchEntries];
      const uniqueAll = Array.from(new Map(combined.map((e) => [e.rungId, e])).values());
      const rungNumbers = uniqueAll.map((e) => e.rungNumber);
      pushConflict({
        tag,
        kind: 'OTE_MIXED_LATCH',
        rungIds: uniqueAll.map((e) => e.rungId),
        rungNumbers,
        message: `Coil Conflict: ${tag} mixes OTE with SET/RESET across rungs ${rungNumbers.map((n) => `R${String(n).padStart(2, '0')}`).join(', ')}.`,
      });
    }
  }

  return { conflicts, byRungId };
}

/**
 * Builds a complete Tag Cross-Reference table mapping each PLC tag (I0.x, Q0.x,
 * M0.x, T0..7, C0..7, IW*, QW*, D*) to every rung reading or writing it.
 */
export function buildCrossReference(rungs: LadderRung[]): TagCrossReferenceMap {
  const index: TagCrossReferenceMap = {};

  const addRef = (rawTag: string, entry: TagRefEntry) => {
    const key = normalizeBaseTag(rawTag);
    if (!key) return;
    if (!index[key]) index[key] = [];
    // Avoid duplicating exact same rung/role/instruction
    const exists = index[key].some(
      (e) => e.rungId === entry.rungId && e.role === entry.role && e.instruction === entry.instruction
    );
    if (!exists) {
      index[key].push(entry);
    }
  };

  rungs.forEach((rung, idx) => {
    const rungNumber = idx + 1;
    const comment = rung.comment ?? '';
    const disabled = Boolean(rung.disabled);

    walkConditionReads(rung.inputChain, (rawTag, instruction) => {
      addRef(rawTag, { rungId: rung.id, rungNumber, comment, role: 'READ', instruction, disabled });
    });

    for (const out of rung.outputs) {
      addRef(out.target, {
        rungId: rung.id,
        rungNumber,
        comment,
        role: 'WRITE',
        instruction: out.type,
        disabled,
      });

      if (out.srcA) {
        addRef(out.srcA, {
          rungId: rung.id,
          rungNumber,
          comment,
          role: 'READ',
          instruction: out.type,
          disabled,
        });
      }
      if (out.srcB) {
        addRef(out.srcB, {
          rungId: rung.id,
          rungNumber,
          comment,
          role: 'READ',
          instruction: out.type,
          disabled,
        });
      }
      if (out.pidSpTag) {
        addRef(out.pidSpTag, {
          rungId: rung.id,
          rungNumber,
          comment,
          role: 'READ',
          instruction: 'PID SP',
          disabled,
        });
      }
    }
  });

  return index;
}
