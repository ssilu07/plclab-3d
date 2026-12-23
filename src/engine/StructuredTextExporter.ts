import type {
  ConditionElement,
  LadderNode,
  LadderRung,
  OutputInstruction,
} from './PLCScanEngine';

function stVar(addr: string): string {
  if (addr.startsWith('I0.')) return `IX0_${addr.slice(3)}`;
  if (addr.startsWith('Q0.')) return `QX0_${addr.slice(3)}`;
  if (addr.startsWith('M0.')) return `MX0_${addr.slice(3)}`;
  if (addr.endsWith('.DN')) return `${addr.split('.')[0]}.Q`;
  if (addr.endsWith('.CV') || addr.endsWith('.ET') || addr.endsWith('.PV') || addr.endsWith('.PT')) {
    return addr;
  }
  return addr;
}

function stNum(expr: string | number | undefined, fallback = '0'): string {
  if (typeof expr === 'number') return String(expr);
  if (!expr) return fallback;
  const t = expr.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return t;
  if (t.endsWith('.ET') || t.endsWith('.PT')) {
    return `TIME_TO_DINT(${t})`;
  }
  return t;
}

function compileStCond(el: ConditionElement, edgeIdxRef: { n: number }): string {
  if (el.type === 'CMP') {
    const left = stNum(el.cmpLeft, 'C0.CV');
    const op = el.cmpOp === '==' ? '=' : el.cmpOp === '!=' ? '<>' : (el.cmpOp ?? '>=');
    const right = el.cmpRightTag ? stNum(el.cmpRightTag, '0') : String(el.cmpRight ?? 0);
    return `(${left} ${op} ${right})`;
  }
  const v = stVar(el.tag);
  if (el.type === 'NO') return v;
  if (el.type === 'NC') return `NOT ${v}`;
  if (el.type === 'P_TRIG') {
    const idx = edgeIdxRef.n++;
    return `R_TRIG_${idx}.Q`;
  }
  if (el.type === 'N_TRIG') {
    const idx = edgeIdxRef.n++;
    return `F_TRIG_${idx}.Q`;
  }
  return 'FALSE';
}

function compileStChain(nodes: LadderNode[], edgeIdxRef: { n: number }): string {
  if (nodes.length === 0) return 'TRUE';
  const parts = nodes.map((n) => {
    if (n.kind === 'element') return compileStCond(n, edgeIdxRef);
    const legs = n.branches.map((leg) => compileStChain(leg, edgeIdxRef));
    return `(${legs.join(' OR ')})`;
  });
  return parts.join(' AND ');
}

function collectTriggerCalls(
  nodes: LadderNode[],
  edgeIdxRef: { n: number },
  outLines: string[]
) {
  for (const n of nodes) {
    if (n.kind === 'element') {
      if (n.type === 'P_TRIG') {
        const idx = edgeIdxRef.n++;
        outLines.push(`R_TRIG_${idx}(CLK := ${stVar(n.tag)});`);
      } else if (n.type === 'N_TRIG') {
        const idx = edgeIdxRef.n++;
        outLines.push(`F_TRIG_${idx}(CLK := ${stVar(n.tag)});`);
      }
    } else {
      n.branches.forEach((leg) => collectTriggerCalls(leg, edgeIdxRef, outLines));
    }
  }
}

export function exportLadderToStructuredText(
  rungs: LadderRung[],
  projectName: string,
  tagLabels: Record<string, string> = {}
): string {
  const usedTimers = new Map<string, { type: string; pt: number }>();
  const usedCounters = new Map<string, { pv: number }>();
  const usedPids: string[] = [];
  let totalRTriggers = 0;
  let totalFTriggers = 0;

  const scanNodes = (nodes: LadderNode[]) => {
    for (const n of nodes) {
      if (n.kind === 'element') {
        if (n.type === 'P_TRIG') totalRTriggers++;
        if (n.type === 'N_TRIG') totalFTriggers++;
      } else {
        n.branches.forEach(scanNodes);
      }
    }
  };

  for (const r of rungs) {
    scanNodes(r.inputChain);
    for (const o of r.outputs) {
      if (o.type === 'TON' || o.type === 'TOF' || o.type === 'TP' || o.type === 'RTO') {
        usedTimers.set(o.target, { type: o.type, pt: o.preset ?? 3000 });
      } else if (o.type === 'CTU' || o.type === 'CTD') {
        usedCounters.set(o.target, { pv: o.preset ?? 3 });
      } else if (o.type === 'RES' && o.target.startsWith('C')) {
        if (!usedCounters.has(o.target)) usedCounters.set(o.target, { pv: 3 });
      } else if (o.type === 'RES' && o.target.startsWith('T')) {
        if (!usedTimers.has(o.target)) usedTimers.set(o.target, { type: 'TON', pt: 3000 });
      } else if (o.type === 'PID') {
        usedPids.push(o.id);
      }
    }
  }

  const lines: string[] = [];
  lines.push(`(* ============================================================================ *)`);
  lines.push(`(* IEC 61131-3 Structured Text (ST) — Exported from PLCLab 3D                   *)`);
  lines.push(`(* Project: ${projectName}                                                      *)`);
  lines.push(`(* ============================================================================ *)`);
  lines.push(``);
  lines.push(`PROGRAM PLCLab_Main`);
  lines.push(`VAR`);
  lines.push(`  (* Digital Inputs %IX0.0..%IX0.7 *)`);
  for (let i = 0; i < 8; i++) {
    const addr = `I0.${i}`;
    lines.push(`  IX0_${i} AT %IX0.${i} : BOOL; (* ${tagLabels[addr] || addr} *)`);
  }
  lines.push(`  (* Digital Outputs %QX0.0..%QX0.7 *)`);
  for (let i = 0; i < 8; i++) {
    const addr = `Q0.${i}`;
    lines.push(`  QX0_${i} AT %QX0.${i} : BOOL; (* ${tagLabels[addr] || addr} *)`);
  }
  lines.push(`  (* Internal Memory & Analog Registers *)`);
  lines.push(`  MX0_0, MX0_1, MX0_2, MX0_3, MX0_4, MX0_5, MX0_6, MX0_7 : BOOL;`);
  lines.push(`  IW0 AT %IW0 : REAL; (* Analog Process Input 0..1000 *)`);
  lines.push(`  IW1 AT %IW1 : REAL; (* Analog Pot / Position 0..1000 *)`);
  lines.push(`  QW0 AT %QW0 : REAL; (* Analog Actuator Output 0..100% *)`);
  lines.push(`  QW1 AT %QW1 : REAL;`);
  lines.push(`  D0, D1, D2, D3, D4, D5, D6, D7 : REAL;`);

  for (const [id, info] of usedTimers.entries()) {
    lines.push(`  ${id} : ${info.type}; (* PT := T#${info.pt}ms *)`);
  }
  for (const [id] of usedCounters.entries()) {
    lines.push(`  ${id} : CTU;`);
  }
  for (let i = 0; i < totalRTriggers; i++) {
    lines.push(`  R_TRIG_${i} : R_TRIG;`);
  }
  for (let i = 0; i < totalFTriggers; i++) {
    lines.push(`  F_TRIG_${i} : F_TRIG;`);
  }
  usedPids.forEach((_, idx) => {
    lines.push(`  PID_${idx} : PID_COMPACT;`);
  });
  for (let i = 0; i < rungs.length; i++) {
    lines.push(`  bRung_${i + 1} : BOOL;`);
  }
  lines.push(`END_VAR`);
  lines.push(``);

  const trigCallRef = { n: 0 };
  const trigEvalRef = { n: 0 };
  let pidCounter = 0;

  rungs.forEach((rung, idx) => {
    const rNum = idx + 1;
    if (rung.disabled) {
      lines.push(`(* Rung ${rNum} [BYPASSED]${rung.comment ? `: ${rung.comment}` : ''} *)`);
      lines.push(``);
      return;
    }
    lines.push(`(* Rung ${rNum}${rung.comment ? `: ${rung.comment}` : ''} *)`);
    collectTriggerCalls(rung.inputChain, trigCallRef, lines);
    const expr = compileStChain(rung.inputChain, trigEvalRef);
    const bVar = `bRung_${rNum}`;
    lines.push(`${bVar} := ${expr};`);

    for (const out of rung.outputs) {
      emitStOutput(out, bVar, lines, () => pidCounter++);
    }
    lines.push(``);
  });

  lines.push(`END_PROGRAM`);
  return lines.join('\n');
}

function emitStOutput(
  out: OutputInstruction,
  bVar: string,
  lines: string[],
  nextPidIdx: () => number
) {
  const t = stVar(out.target);
  switch (out.type) {
    case 'OTE':
      lines.push(`${t} := ${bVar};`);
      break;
    case 'SET':
      lines.push(`IF ${bVar} THEN ${t} := TRUE; END_IF;`);
      break;
    case 'RESET':
      lines.push(`IF ${bVar} THEN ${t} := FALSE; END_IF;`);
      break;
    case 'TON':
    case 'TOF':
    case 'TP':
      lines.push(`${out.target}(IN := ${bVar}, PT := T#${out.preset ?? 3000}ms);`);
      break;
    case 'RTO':
      lines.push(`(* Retentive Timer On-Delay (reset via RES) *)`);
      lines.push(`${out.target}(IN := ${bVar}, PT := T#${out.preset ?? 3000}ms);`);
      break;
    case 'CTU':
      lines.push(`${out.target}(CU := ${bVar}, RESET := FALSE, PV := ${out.preset ?? 3});`);
      break;
    case 'CTD':
      lines.push(`${out.target}(CD := ${bVar}, LOAD := FALSE, PV := ${out.preset ?? 3});`);
      break;
    case 'RES':
      if (out.target.startsWith('C')) {
        lines.push(`IF ${bVar} THEN ${out.target}(RESET := TRUE); END_IF;`);
      } else if (out.target.startsWith('T')) {
        lines.push(`IF ${bVar} THEN ${out.target}(IN := FALSE, PT := T#0ms); END_IF;`);
      } else {
        lines.push(`IF ${bVar} THEN ${t} := 0; END_IF;`);
      }
      break;
    case 'MOVE':
      lines.push(`IF ${bVar} THEN ${t} := ${stNum(out.srcA, '0')}; END_IF;`);
      break;
    case 'MATH': {
      const a = stNum(out.srcA, 'D0');
      const b = stNum(out.srcB, '1');
      const op = out.mathOp ?? 'ADD';
      const sym = op === 'ADD' ? '+' : op === 'SUB' ? '-' : op === 'MUL' ? '*' : '/';
      if (op === 'DIV') {
        lines.push(`IF ${bVar} AND (${b} <> 0.0) THEN ${t} := ${a} / ${b}; END_IF;`);
      } else {
        lines.push(`IF ${bVar} THEN ${t} := ${a} ${sym} ${b}; END_IF;`);
      }
      break;
    }
    case 'SCALE': {
      const x = stNum(out.srcA, 'IW0');
      const inMin = out.scaleInMin ?? 0;
      const inMax = out.scaleInMax ?? 1000;
      const outMin = out.scaleOutMin ?? 0;
      const outMax = out.scaleOutMax ?? 100;
      lines.push(
        `IF ${bVar} THEN ${t} := LIMIT(${outMin}.0, ${outMin}.0 + ((${x} - ${inMin}.0) / ${Math.max(1, inMax - inMin)}.0) * ${outMax - outMin}.0, ${outMax}.0); END_IF;`
      );
      break;
    }
    case 'LIMIT': {
      const x = stNum(out.srcA, 'D0');
      const lo = out.limitMin ?? 0;
      const hi = out.limitMax ?? 100;
      lines.push(`IF ${bVar} THEN ${t} := LIMIT(${lo}.0, ${x}, ${hi}.0); END_IF;`);
      break;
    }
    case 'PID': {
      const idx = nextPidIdx();
      const sp = out.pidSpTag ? stNum(out.pidSpTag, String(out.pidSp ?? 65)) : String(out.pidSp ?? 65);
      const pv = stNum(out.srcA, 'D0');
      lines.push(
        `PID_${idx}(EN := ${bVar}, SP := ${sp}, PV := ${pv}, KP := ${out.pidKp ?? 3.0}, KI := ${out.pidKi ?? 0.4}, KD := ${out.pidKd ?? 0.25}, OUT => ${t});`
      );
      break;
    }
  }
}
