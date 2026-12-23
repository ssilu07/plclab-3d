import type {
  ConditionElement,
  LadderNode,
  LadderRung,
  OutputInstruction,
} from './PLCScanEngine';

export interface ArduinoPinMap {
  inputs: Record<string, { pin: number; label: string }>;
  outputs: Record<string, { pin: number; label: string }>;
}

const DEFAULT_PIN_MAP: ArduinoPinMap = {
  inputs: {
    'I0.0': { pin: 2, label: 'Input I0.0' },
    'I0.1': { pin: 3, label: 'Input I0.1' },
    'I0.2': { pin: 4, label: 'Input I0.2' },
    'I0.3': { pin: 5, label: 'Input I0.3' },
    'I0.4': { pin: 6, label: 'Input I0.4' },
    'I0.5': { pin: 7, label: 'Input I0.5' },
    'I0.6': { pin: 8, label: 'Input I0.6' },
    'I0.7': { pin: 9, label: 'Input I0.7' },
  },
  outputs: {
    'Q0.0': { pin: 10, label: 'Output Q0.0' },
    'Q0.1': { pin: 11, label: 'Output Q0.1' },
    'Q0.2': { pin: 12, label: 'Output Q0.2' },
    'Q0.3': { pin: 13, label: 'Output Q0.3' },
    'Q0.4': { pin: 14, label: 'Output Q0.4 (A0)' },
    'Q0.5': { pin: 15, label: 'Output Q0.5 (A1)' },
    'Q0.6': { pin: 16, label: 'Output Q0.6 (A2)' },
    'Q0.7': { pin: 17, label: 'Output Q0.7 (A3)' },
  },
};

function sanitizeVar(addr: string): string {
  return addr.replace('.', '_');
}

function tagExpr(addr: string): string {
  if (addr.startsWith('I0.')) return `I_${addr.slice(3)}`;
  if (addr.startsWith('Q0.')) return `Q_${addr.slice(3)}`;
  if (addr.startsWith('M0.')) return `M_${addr.slice(3)}`;
  if (addr.endsWith('.DN')) {
    const base = addr.split('.')[0];
    return `${base}_DN`;
  }
  return sanitizeVar(addr);
}

function numericExpr(expr: string | number | undefined, fallback = '0'): string {
  if (typeof expr === 'number') return String(expr);
  if (!expr) return fallback;
  const trimmed = expr.trim();
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return trimmed;
  if (trimmed.includes('.')) return trimmed.replace('.', '_');
  return trimmed;
}

function compileCondition(el: ConditionElement, edgeIndexRef: { n: number }): string {
  if (el.type === 'CMP') {
    const left = numericExpr(el.cmpLeft, 'C0_CV');
    const op = el.cmpOp ?? '>=';
    const right = el.cmpRightTag ? numericExpr(el.cmpRightTag, '0') : String(el.cmpRight ?? 0);
    return `(${left} ${op} ${right})`;
  }
  const v = tagExpr(el.tag);
  if (el.type === 'NO') return v;
  if (el.type === 'NC') return `(!${v})`;
  if (el.type === 'P_TRIG') {
    const idx = edgeIndexRef.n++;
    return `risingEdge(${v}, prevEdge[${idx}])`;
  }
  if (el.type === 'N_TRIG') {
    const idx = edgeIndexRef.n++;
    return `fallingEdge(${v}, prevEdge[${idx}])`;
  }
  return 'false';
}

function compileChain(nodes: LadderNode[], edgeIndexRef: { n: number }): string {
  if (nodes.length === 0) return 'true';
  const parts = nodes.map((node) => {
    if (node.kind === 'element') {
      return compileCondition(node, edgeIndexRef);
    }
    const branchExprs = node.branches.map((leg) => compileChain(leg, edgeIndexRef));
    return `(${branchExprs.join(' || ')})`;
  });
  return parts.join(' && ');
}

function collectMetadata(rungs: LadderRung[]) {
  const usedTimers = new Map<string, { type: string; pt: number }>();
  const usedCounters = new Map<string, { pv: number }>();
  const usedPIDs: string[] = [];
  let usesAnalog = false;
  let edgeCount = 0;
  let usesFallingEdge = false;

  const checkNumeric = (val?: string) => {
    if (!val) return;
    if (val.startsWith('IW') || val.startsWith('QW') || val.startsWith('D')) {
      usesAnalog = true;
    }
  };

  const walkNodes = (nodes: LadderNode[]) => {
    for (const n of nodes) {
      if (n.kind === 'element') {
        if (n.type === 'P_TRIG') edgeCount++;
        if (n.type === 'N_TRIG') {
          edgeCount++;
          usesFallingEdge = true;
        }
        if (n.type === 'CMP') {
          checkNumeric(n.cmpLeft);
          checkNumeric(n.cmpRightTag);
        }
      } else {
        n.branches.forEach(walkNodes);
      }
    }
  };

  for (const r of rungs) {
    walkNodes(r.inputChain);
    for (const o of r.outputs) {
      checkNumeric(o.target);
      checkNumeric(o.srcA);
      checkNumeric(o.srcB);
      checkNumeric(o.pidSpTag);
      if (o.type === 'TON' || o.type === 'TOF' || o.type === 'TP' || o.type === 'RTO') {
        usedTimers.set(o.target, { type: o.type, pt: o.preset ?? 3000 });
      } else if (o.type === 'CTU' || o.type === 'CTD') {
        usedCounters.set(o.target, { pv: o.preset ?? 3 });
      } else if (o.type === 'RES' && o.target.startsWith('C')) {
        if (!usedCounters.has(o.target)) usedCounters.set(o.target, { pv: 3 });
      } else if (o.type === 'RES' && o.target.startsWith('T')) {
        if (!usedTimers.has(o.target)) usedTimers.set(o.target, { type: 'TON', pt: 3000 });
      } else if (o.type === 'PID') {
        usedPIDs.push(o.id);
        usesAnalog = true;
      } else if (o.type === 'MOVE' || o.type === 'MATH' || o.type === 'SCALE' || o.type === 'LIMIT') {
        usesAnalog = true;
      }
    }
  }

  return { usedTimers, usedCounters, usedPIDs, usesAnalog, edgeCount, usesFallingEdge };
}

function emitOutputStatements(out: OutputInstruction, rungVar: string, pidIndexMap: Map<string, number>): string[] {
  const lines: string[] = [];
  const t = tagExpr(out.target);
  switch (out.type) {
    case 'OTE':
      lines.push(`  ${t} = ${rungVar};`);
      break;
    case 'SET':
      lines.push(`  if (${rungVar}) ${t} = true;`);
      break;
    case 'RESET':
      lines.push(`  if (${rungVar}) ${t} = false;`);
      break;
    case 'TON':
      lines.push(`  updateTON(${rungVar}, ${out.target}_ET, ${out.target}_DN, ${out.target}_PT, dt);`);
      break;
    case 'RTO':
      lines.push(`  updateRTO(${rungVar}, ${out.target}_ET, ${out.target}_DN, ${out.target}_PT, dt);`);
      break;
    case 'TOF':
      lines.push(`  updateTOF(${rungVar}, ${out.target}_ET, ${out.target}_DN, ${out.target}_PREV, ${out.target}_RUN, ${out.target}_PT, dt);`);
      break;
    case 'TP':
      lines.push(`  updateTP(${rungVar}, ${out.target}_ET, ${out.target}_DN, ${out.target}_PREV, ${out.target}_RUN, ${out.target}_PT, dt);`);
      break;
    case 'CTU':
      lines.push(`  if (${rungVar} && !${out.target}_PREV_CU) ${out.target}_CV++;`);
      lines.push(`  ${out.target}_PREV_CU = ${rungVar};`);
      lines.push(`  ${out.target}_DN = (${out.target}_CV >= ${out.target}_PV);`);
      break;
    case 'CTD':
      lines.push(`  if (${rungVar} && !${out.target}_PREV_CD && ${out.target}_CV > 0) ${out.target}_CV--;`);
      lines.push(`  ${out.target}_PREV_CD = ${rungVar};`);
      lines.push(`  ${out.target}_DN = (${out.target}_CV >= ${out.target}_PV);`);
      break;
    case 'RES':
      if (out.target.startsWith('C')) {
        lines.push(`  if (${rungVar}) { ${out.target}_CV = 0; ${out.target}_DN = false; }`);
      } else if (out.target.startsWith('T')) {
        lines.push(`  if (${rungVar}) { ${out.target}_ET = 0; ${out.target}_DN = false; }`);
      } else if (out.target.startsWith('D') || out.target.startsWith('QW')) {
        lines.push(`  if (${rungVar}) ${t} = 0.0f;`);
      } else {
        lines.push(`  if (${rungVar}) ${t} = false;`);
      }
      break;
    case 'MOVE': {
      const src = numericExpr(out.srcA, '0');
      lines.push(`  if (${rungVar}) ${t} = (float)(${src});`);
      break;
    }
    case 'MATH': {
      const a = numericExpr(out.srcA, 'D0');
      const b = numericExpr(out.srcB, '1');
      const op = out.mathOp ?? 'ADD';
      const sym = op === 'ADD' ? '+' : op === 'SUB' ? '-' : op === 'MUL' ? '*' : '/';
      if (op === 'DIV') {
        lines.push(`  if (${rungVar}) ${t} = (fabs((float)(${b})) > 1e-5f) ? ((float)(${a}) / (float)(${b})) : 0.0f;`);
      } else {
        lines.push(`  if (${rungVar}) ${t} = (float)(${a}) ${sym} (float)(${b});`);
      }
      break;
    }
    case 'SCALE': {
      const src = numericExpr(out.srcA, 'IW0');
      const inMin = out.scaleInMin ?? 0;
      const inMax = out.scaleInMax ?? 1000;
      const outMin = out.scaleOutMin ?? 0;
      const outMax = out.scaleOutMax ?? 100;
      lines.push(
        `  if (${rungVar}) ${t} = scaleClamp((float)(${src}), ${inMin}.0f, ${inMax}.0f, ${outMin}.0f, ${outMax}.0f);`
      );
      break;
    }
    case 'LIMIT': {
      const src = numericExpr(out.srcA, 'D0');
      const lo = out.limitMin ?? 0;
      const hi = out.limitMax ?? 100;
      lines.push(`  if (${rungVar}) ${t} = constrain((float)(${src}), ${lo}.0f, ${hi}.0f);`);
      break;
    }
    case 'PID': {
      const pidIdx = pidIndexMap.get(out.id) ?? 0;
      const sp = out.pidSpTag ? numericExpr(out.pidSpTag, String(out.pidSp ?? 65)) : String(out.pidSp ?? 65);
      const pv = numericExpr(out.srcA, 'D0');
      const kp = out.pidKp ?? 3.0;
      const ki = out.pidKi ?? 0.4;
      const kd = out.pidKd ?? 0.25;
      const oMin = out.pidOutMin ?? 0;
      const oMax = out.pidOutMax ?? 100;
      lines.push(
        `  ${t} = updatePID(${rungVar}, pidState[${pidIdx}], (float)(${sp}), (float)(${pv}), ${kp}f, ${ki}f, ${kd}f, ${oMin}.0f, ${oMax}.0f, dt);`
      );
      break;
    }
  }
  return lines;
}

export function exportLadderToArduinoCpp(
  rungs: LadderRung[],
  projectName: string,
  tagLabels: Record<string, string> = {}
): string {
  const { usedTimers, usedCounters, usedPIDs, usesAnalog, edgeCount, usesFallingEdge } = collectMetadata(rungs);
  const edgeIndexRef = { n: 0 };
  const pidIndexMap = new Map<string, number>();
  usedPIDs.forEach((id, i) => pidIndexMap.set(id, i));

  const lines: string[] = [];
  lines.push(`// ============================================================================`);
  lines.push(`// PLCLab 3D — Generated Arduino Ladder Logic Sketch`);
  lines.push(`// Project: ${projectName}`);
  lines.push(`// Deterministic 40Hz (25ms) Scan Cycle + Web Serial Digital Twin Bridge`);
  lines.push(`// ============================================================================`);
  lines.push(`#include <math.h>`);
  lines.push(``);

  lines.push(`// --- Physical I/O Pin Mapping ---`);
  for (let i = 0; i < 8; i++) {
    const addr = `I0.${i}`;
    const pin = DEFAULT_PIN_MAP.inputs[addr].pin;
    const desc = tagLabels[addr] || DEFAULT_PIN_MAP.inputs[addr].label;
    lines.push(`const uint8_t PIN_I_${i} = ${pin}; // ${desc}`);
  }
  for (let i = 0; i < 8; i++) {
    const addr = `Q0.${i}`;
    const pin = DEFAULT_PIN_MAP.outputs[addr].pin;
    const desc = tagLabels[addr] || DEFAULT_PIN_MAP.outputs[addr].label;
    lines.push(`const uint8_t PIN_Q_${i} = ${pin}; // ${desc}`);
  }
  lines.push(``);

  lines.push(`// --- PLC Process Image Tables ---`);
  lines.push(`bool I_0=0, I_1=0, I_2=0, I_3=0, I_4=0, I_5=0, I_6=0, I_7=0;`);
  lines.push(`bool Q_0=0, Q_1=0, Q_2=0, Q_3=0, Q_4=0, Q_5=0, Q_6=0, Q_7=0;`);
  lines.push(`bool M_0=0, M_1=0, M_2=0, M_3=0, M_4=0, M_5=0, M_6=0, M_7=0;`);
  lines.push(`bool M_8=0, M_9=0, M_10=0, M_11=0, M_12=0, M_13=0, M_14=0, M_15=0;`);

  if (usesAnalog) {
    lines.push(`float IW0=0, IW1=0, IW2=0, IW3=0; // Analog Inputs (0..1000)`);
    lines.push(`float QW0=0, QW1=0;               // Analog Outputs (0..100%)`);
    lines.push(`float D0=0, D1=0, D2=0, D3=0, D4=0, D5=0, D6=0, D7=0;`);
    lines.push(`float D8=0, D9=0, D10=0, D11=0, D12=0, D13=0, D14=0, D15=0;`);
  }

  if (edgeCount > 0) {
    lines.push(`bool prevEdge[${edgeCount}] = { false };`);
  }

  if (usedTimers.size > 0) {
    lines.push(``);
    lines.push(`// --- Timers (ms) ---`);
    for (const [id, info] of usedTimers.entries()) {
      lines.push(`unsigned long ${id}_PT = ${info.pt}UL, ${id}_ET = 0UL;`);
      lines.push(`bool ${id}_DN = false, ${id}_PREV = false, ${id}_RUN = false;`);
    }
  }

  if (usedCounters.size > 0) {
    lines.push(``);
    lines.push(`// --- Counters ---`);
    for (const [id, info] of usedCounters.entries()) {
      lines.push(`long ${id}_PV = ${info.pv}, ${id}_CV = 0;`);
      lines.push(`bool ${id}_DN = false, ${id}_PREV_CU = false, ${id}_PREV_CD = false;`);
    }
  }

  if (usedPIDs.length > 0) {
    lines.push(``);
    lines.push(`struct PIDState { float integral; float prevError; };`);
    lines.push(`PIDState pidState[${usedPIDs.length}] = {};`);
  }

  lines.push(``);
  lines.push(`unsigned long lastScanMs = 0;`);
  lines.push(`const unsigned long SCAN_PERIOD_MS = 25;`);
  lines.push(``);

  if (edgeCount > 0) {
    lines.push(`bool risingEdge(bool signal, bool &prev) {`);
    lines.push(`  bool trig = signal && !prev;`);
    lines.push(`  prev = signal;`);
    lines.push(`  return trig;`);
    lines.push(`}`);
    if (usesFallingEdge) {
      lines.push(`bool fallingEdge(bool signal, bool &prev) {`);
      lines.push(`  bool trig = !signal && prev;`);
      lines.push(`  prev = signal;`);
      lines.push(`  return trig;`);
      lines.push(`}`);
    }
    lines.push(``);
  }

  if (usesAnalog) {
    lines.push(`float scaleClamp(float x, float inMin, float inMax, float outMin, float outMax) {`);
    lines.push(`  float span = inMax - inMin;`);
    lines.push(`  float n = (fabs(span) > 1e-5f) ? ((x - inMin) / span) : 0.0f;`);
    lines.push(`  if (n < 0.0f) n = 0.0f; if (n > 1.0f) n = 1.0f;`);
    lines.push(`  return outMin + n * (outMax - outMin);`);
    lines.push(`}`);
    lines.push(``);
  }

  if (usedPIDs.length > 0) {
    lines.push(`float updatePID(bool en, PIDState &st, float sp, float pv, float kp, float ki, float kd, float outMin, float outMax, unsigned long dtMs) {`);
    lines.push(`  if (!en) { st.integral = 0; st.prevError = 0; return 0.0f; }`);
    lines.push(`  float dt = max(0.005f, dtMs / 1000.0f);`);
    lines.push(`  float err = sp - pv;`);
    lines.push(`  float candI = st.integral + err * dt;`);
    lines.push(`  float raw = kp * err + ki * candI + kd * ((err - st.prevError) / dt);`);
    lines.push(`  float out = constrain(raw, outMin, outMax);`);
    lines.push(`  if (raw == out || (raw > outMax && err < 0) || (raw < outMin && err > 0)) st.integral = constrain(candI, -500.0f, 500.0f);`);
    lines.push(`  st.prevError = err;`);
    lines.push(`  return out;`);
    lines.push(`}`);
    lines.push(``);
  }

  if (usedTimers.size > 0) {
    lines.push(`void updateTON(bool in, unsigned long &et, bool &dn, unsigned long pt, unsigned long dt) {`);
    lines.push(`  if (in) { et = min(pt, et + dt); dn = (et >= pt); }`);
    lines.push(`  else { et = 0; dn = false; }`);
    lines.push(`}`);
    lines.push(`void updateRTO(bool in, unsigned long &et, bool &dn, unsigned long pt, unsigned long dt) {`);
    lines.push(`  if (in) { et = min(pt, et + dt); }`);
    lines.push(`  dn = (et >= pt);`);
    lines.push(`}`);
    lines.push(`void updateTOF(bool in, unsigned long &et, bool &dn, bool &prev, bool &run, unsigned long pt, unsigned long dt) {`);
    lines.push(`  if (in) { et = 0; dn = true; run = false; }`);
    lines.push(`  else {`);
    lines.push(`    if (prev && !in) { run = true; et = 0; }`);
    lines.push(`    if (run) { et = min(pt, et + dt); if (et >= pt) { dn = false; run = false; } else dn = true; }`);
    lines.push(`    else dn = false;`);
    lines.push(`  }`);
    lines.push(`  prev = in;`);
    lines.push(`}`);
    lines.push(`void updateTP(bool in, unsigned long &et, bool &dn, bool &prev, bool &run, unsigned long pt, unsigned long dt) {`);
    lines.push(`  if (!prev && in && !run) { run = true; et = 0; dn = (pt > 0); }`);
    lines.push(`  if (run) { et = min(pt, et + dt); if (et >= pt) { dn = false; run = false; } else dn = true; }`);
    lines.push(`  else if (!in) et = 0;`);
    lines.push(`  prev = in;`);
    lines.push(`}`);
    lines.push(``);
  }

  lines.push(`void setup() {`);
  lines.push(`  Serial.begin(115200);`);
  for (let i = 0; i < 8; i++) {
    lines.push(`  pinMode(PIN_I_${i}, INPUT_PULLUP);`);
  }
  for (let i = 0; i < 8; i++) {
    lines.push(`  pinMode(PIN_Q_${i}, OUTPUT);`);
    lines.push(`  digitalWrite(PIN_Q_${i}, LOW);`);
  }
  lines.push(`  lastScanMs = millis();`);
  lines.push(`}`);
  lines.push(``);

  lines.push(`void loop() {`);
  lines.push(`  unsigned long now = millis();`);
  lines.push(`  unsigned long dt = now - lastScanMs;`);
  lines.push(`  if (dt < SCAN_PERIOD_MS) return;`);
  lines.push(`  lastScanMs = now;`);
  lines.push(``);
  lines.push(`  // 1. Input Image Scan (Active-LOW INPUT_PULLUP inverted to TRUE when pressed)`);
  for (let i = 0; i < 8; i++) {
    lines.push(`  I_${i} = (digitalRead(PIN_I_${i}) == LOW);`);
  }
  if (usesAnalog) {
    lines.push(`  IW0 = (analogRead(A0) / 1023.0f) * 1000.0f;`);
    lines.push(`  IW1 = (analogRead(A1) / 1023.0f) * 1000.0f;`);
  }
  lines.push(``);
  lines.push(`  // 2. Ladder Program Scan`);

  rungs.forEach((rung, idx) => {
    const rungNum = idx + 1;
    if (rung.disabled) {
      lines.push(`  // Rung ${rungNum} [BYPASSED]${rung.comment ? `: ${rung.comment}` : ''}`);
      lines.push(``);
      return;
    }
    const rungVar = `rung${rungNum}_power`;
    const expr = compileChain(rung.inputChain, edgeIndexRef);
    lines.push(`  // Rung ${rungNum}${rung.comment ? `: ${rung.comment}` : ''}`);
    lines.push(`  bool ${rungVar} = ${expr};`);
    for (const out of rung.outputs) {
      lines.push(...emitOutputStatements(out, rungVar, pidIndexMap));
    }
    lines.push(``);
  });

  lines.push(`  // 3. Physical Output Update + PLCLab 3D Web Serial Sync`);
  lines.push(`  if (Serial.available()) {`);
  lines.push(`    String cmd = Serial.readStringUntil('\\n');`);
  lines.push(`    if (cmd.startsWith("Q:") && cmd.length() >= 10) {`);
  lines.push(`      Q_0 = cmd[2]=='1'; Q_1 = cmd[3]=='1'; Q_2 = cmd[4]=='1'; Q_3 = cmd[5]=='1';`);
  lines.push(`      Q_4 = cmd[6]=='1'; Q_5 = cmd[7]=='1'; Q_6 = cmd[8]=='1'; Q_7 = cmd[9]=='1';`);
  lines.push(`    }`);
  lines.push(`  }`);
  for (let i = 0; i < 8; i++) {
    lines.push(`  digitalWrite(PIN_Q_${i}, Q_${i} ? HIGH : LOW);`);
  }
  lines.push(`  Serial.print("I:");`);
  lines.push(`  Serial.print(I_0); Serial.print(I_1); Serial.print(I_2); Serial.print(I_3);`);
  lines.push(`  Serial.print(I_4); Serial.print(I_5); Serial.print(I_6); Serial.println(I_7);`);
  lines.push(`}`);

  return lines.join('\n');
}
