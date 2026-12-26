export type InputAddress = `I0.${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`;
export type OutputAddress = `Q0.${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`;
export type MemoryAddress = `M0.${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15}`;
export type TimerId = `T${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`;
export type CounterId = `C${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`;

export type AnalogInputAddress = `IW${0 | 1 | 2 | 3}`;
export type AnalogOutputAddress = `QW${0 | 1}`;
export type DataRegisterAddress =
  | 'D0' | 'D1' | 'D2' | 'D3' | 'D4' | 'D5' | 'D6' | 'D7'
  | 'D8' | 'D9' | 'D10' | 'D11' | 'D12' | 'D13' | 'D14' | 'D15';

export type BitAddress =
  | InputAddress
  | OutputAddress
  | MemoryAddress
  | `${TimerId}.DN`
  | `${CounterId}.DN`;

export type NumericOperand =
  | `${CounterId}.CV`
  | `${TimerId}.ET`
  | `${CounterId}.PV`
  | `${TimerId}.PT`
  | AnalogInputAddress
  | AnalogOutputAddress
  | DataRegisterAddress;

export type WritableNumericTarget = DataRegisterAddress | AnalogOutputAddress;

export type ForceMode = 'AUTO' | 'FORCE_ON' | 'FORCE_OFF';

export type InputConditionType = 'NO' | 'NC' | 'P_TRIG' | 'N_TRIG' | 'CMP';
export type CmpOperator = '>=' | '<=' | '==' | '!=' | '>' | '<';
export type CmpOperand = NumericOperand;

export type MathOp = 'ADD' | 'SUB' | 'MUL' | 'DIV';

export type FaultId =
  | 'I0_2_OPEN'
  | 'I0_2_SHORT'
  | 'I0_1_WELDED'
  | 'Q0_2_JAM'
  | 'Q0_0_CAVITATION'
  | 'I0_4_MISALIGN';

export interface FaultDefinition {
  id: FaultId;
  title: string;
  device: string;
  sceneHint: string;
  symptom: string;
  diagnosticTip: string;
}

export const FAULT_DEFINITIONS: FaultDefinition[] = [
  {
    id: 'I0_2_OPEN',
    title: 'IR Sensor I0.2 Wire Break',
    device: 'I0.2',
    sceneHint: 'Conveyor / Tank / Gate',
    symptom: 'Input I0.2 stays permanently FALSE (0V) even when triggered in 3D.',
    diagnosticTip: 'Observe the physical 3D object crossing the beam while I0.2 stays dark in Quick I/O & Timing Scope. Use Force Debug (F:1) to verify downstream logic.',
  },
  {
    id: 'I0_2_SHORT',
    title: 'IR Sensor I0.2 Shorted / Dirty Lens',
    device: 'I0.2',
    sceneHint: 'Conveyor / Tank / Gate',
    symptom: 'Input I0.2 is stuck permanently TRUE (+24V) regardless of target presence.',
    diagnosticTip: 'Check I/O Watch Table & Timing Scope: I0.2 remains high continuously, blocking edge counters or false-triggering timers.',
  },
  {
    id: 'I0_1_WELDED',
    title: 'Stop / E-Stop I0.1 Contact Welded',
    device: 'I0.1',
    sceneHint: 'All Scenes',
    symptom: 'I0.1 remains stuck TRUE, continuously breaking NC(I0.1) stop interlocks.',
    diagnosticTip: 'Inspect Rung 1 live green power flow: NC(I0.1) never passes power. Override with F:0 in Force Debug to confirm.',
  },
  {
    id: 'Q0_2_JAM',
    title: 'Pneumatic Pusher Q0.2 Mechanical Jam',
    device: 'Q0.2',
    sceneHint: 'Conveyor',
    symptom: 'PLC coil Q0.2 energizes green, but 3D piston stalls & vibrates with air leak.',
    diagnosticTip: 'PLC logic is healthy (Q0.2 is TRUE in Timing Scope), proving the fault is mechanical/pneumatic on the factory floor!',
  },
  {
    id: 'Q0_0_CAVITATION',
    title: 'Tank Inlet Pump Q0.0 Cavitation',
    device: 'Q0.0',
    sceneHint: 'Tank & Pump',
    symptom: 'Pump Q0.0 runs and impeller stutters, delivering only 15% flow efficiency.',
    diagnosticTip: 'Compare pump command (Q0.0 / QW0) against slow IW0 Tank Level rise rate in the Timing Scope.',
  },
  {
    id: 'I0_4_MISALIGN',
    title: 'Sensor I0.4 Optical/Inductive Misaligned',
    device: 'I0.4',
    sceneHint: 'Conveyor / Gate',
    symptom: 'I0.4 fails to read metal crates (Conveyor) or triggers intermittent photo-eye fault (Gate).',
    diagnosticTip: 'Watch I0.4 trace in Timing Scope as crates or obstacles pass; I0.4 stays unresponsive.',
  },
];

export interface ConditionElement {
  kind: 'element';
  id: string;
  type: InputConditionType;
  tag: BitAddress;
  cmpLeft?: CmpOperand;
  cmpOp?: CmpOperator;
  cmpRight?: number;
  cmpRightTag?: CmpOperand;
}

export interface ParallelBranch {
  kind: 'branch';
  id: string;
  branches: LadderNode[][];
}

export type LadderNode = ConditionElement | ParallelBranch;

export type OutputInstructionType =
  | 'OTE'
  | 'SET'
  | 'RESET'
  | 'TON'
  | 'TOF'
  | 'TP'
  | 'RTO'
  | 'CTU'
  | 'CTD'
  | 'RES'
  | 'MOVE'
  | 'MATH'
  | 'SCALE'
  | 'LIMIT'
  | 'PID';

export interface OutputInstruction {
  id: string;
  type: OutputInstructionType;
  /** Target coil/bit for OTE/SET/RESET, TimerId for TON/TOF/TP, CounterId for CTU/CTD/RES, or Register for MOVE/MATH/SCALE/PID */
  target: BitAddress | TimerId | CounterId | WritableNumericTarget;
  /** Preset time in ms for timers, or preset value for counters */
  preset?: number;
  /** MATH operator */
  mathOp?: MathOp;
  /** Source A operand (register address or numeric string literal) */
  srcA?: string;
  /** Source B operand (register address or numeric string literal) */
  srcB?: string;
  /** SCALE bounds */
  scaleInMin?: number;
  scaleInMax?: number;
  scaleOutMin?: number;
  scaleOutMax?: number;
  /** LIMIT bounds */
  limitMin?: number;
  limitMax?: number;
  /** PID tuning & setpoint */
  pidSp?: number;
  pidSpTag?: string;
  pidKp?: number;
  pidKi?: number;
  pidKd?: number;
  pidOutMin?: number;
  pidOutMax?: number;
}

export interface LadderRung {
  id: string;
  comment?: string;
  disabled?: boolean;
  inputChain: LadderNode[];
  outputs: OutputInstruction[];
}

export interface TimerState {
  id: TimerId;
  type: 'TON' | 'TOF' | 'TP' | 'RTO';
  pt: number; // ms
  et: number; // ms
  in: boolean;
  dn: boolean;
  running: boolean;
  prevIn: boolean;
}

export interface CounterState {
  id: CounterId;
  pv: number;
  cv: number;
  dn: boolean;
  prevCu: boolean;
  prevCd: boolean;
}

export interface PIDRuntimeState {
  integral: number;
  prevError: number;
  output: number;
  pTerm: number;
  iTerm: number;
  dTerm: number;
  lastError: number;
}

export interface PLCSnapshot {
  running: boolean;
  inputs: boolean[];
  sensorInputs: boolean[];
  manualInputs: boolean[];
  forceModes: ForceMode[];
  outputs: boolean[];
  memory: boolean[];
  analogInputs: number[]; // IW0..IW3 (0..1000)
  analogOutputs: number[]; // QW0..QW1 (0..100%)
  dataRegisters: number[]; // D0..D15
  pidStates: Record<string, PIDRuntimeState>;
  activeFaults: FaultId[];
  timers: Record<TimerId, TimerState>;
  counters: Record<CounterId, CounterState>;
  energizedIds: Set<string>;
  activeContacts: Set<string>;
  scanCount: number;
  scanTimeMs: number;
  /** PLC time covered by the last scan; timers advance by this amount. */
  scanDeltaMs: number;
  configuredScanRateMs: number;
}

const TIMER_IDS: TimerId[] = ['T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const COUNTER_IDS: CounterId[] = ['C0', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'];

export const DATA_REGISTER_IDS: DataRegisterAddress[] = [
  'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7',
  'D8', 'D9', 'D10', 'D11', 'D12', 'D13', 'D14', 'D15',
];

export const ANALOG_INPUT_IDS: AnalogInputAddress[] = ['IW0', 'IW1', 'IW2', 'IW3'];
export const ANALOG_OUTPUT_IDS: AnalogOutputAddress[] = ['QW0', 'QW1'];

export function createDefaultTimers(): Record<TimerId, TimerState> {
  const timers = {} as Record<TimerId, TimerState>;
  for (const id of TIMER_IDS) {
    timers[id] = {
      id,
      type: 'TON',
      pt: 3000,
      et: 0,
      in: false,
      dn: false,
      running: false,
      prevIn: false,
    };
  }
  return timers;
}

export function createDefaultCounters(): Record<CounterId, CounterState> {
  const counters = {} as Record<CounterId, CounterState>;
  for (const id of COUNTER_IDS) {
    counters[id] = {
      id,
      pv: 3,
      cv: 0,
      dn: false,
      prevCu: false,
      prevCd: false,
    };
  }
  return counters;
}

export class PLCScanEngine {
  private running = false;
  private sensorInputs: boolean[] = Array(8).fill(false);
  private manualInputs: boolean[] = Array(8).fill(false);
  /** Presses that no scan has read yet, and releases waiting for that scan. */
  private unreadPress: boolean[] = Array(8).fill(false);
  private pendingRelease: boolean[] = Array(8).fill(false);
  private forceModes: ForceMode[] = Array(8).fill('AUTO');
  private inputs: boolean[] = Array(8).fill(false);
  private outputs: boolean[] = Array(8).fill(false);
  private memory: boolean[] = Array(16).fill(false);

  // Analog & numeric registers
  private sensorAnalogInputs: number[] = [0, 0, 0, 0];
  private manualAnalogInputs: (number | null)[] = [null, null, null, null];
  private analogInputs: number[] = [0, 0, 0, 0]; // IW0..IW3 (0..1000)
  private analogOutputs: number[] = [0, 0]; // QW0..QW1 (0..100)
  private dataRegisters: number[] = Array(16).fill(0); // D0..D15
  private pidStates: Map<string, PIDRuntimeState> = new Map();
  private activeFaults: Set<FaultId> = new Set();

  private timers: Record<TimerId, TimerState> = createDefaultTimers();
  private counters: Record<CounterId, CounterState> = createDefaultCounters();
  private prevEdgeValues: Map<string, boolean> = new Map();
  private energizedIds: Set<string> = new Set();
  private activeContacts: Set<string> = new Set();
  private scanCount = 0;
  private scanTimeMs = 0;
  private scanDeltaMs = 0;
  private configuredScanRateMs = 25; // 40 Hz deterministic industrial scan
  private rungs: LadderRung[] = [];
  private lastTickPerf = 0;

  constructor(initialRungs: LadderRung[] = []) {
    this.rungs = initialRungs;
  }

  public setProgram(rungs: LadderRung[]): void {
    this.rungs = rungs;
  }

  public getProgram(): LadderRung[] {
    return this.rungs;
  }

  public setRunning(run: boolean): void {
    if (run && !this.running) {
      this.lastTickPerf = performance.now();
    }
    this.running = run;
    this.finishPresses();
    if (!run) {
      // Safe stop: de-energize physical outputs and clear live power flow
      this.outputs.fill(false);
      this.analogOutputs.fill(0);
      this.energizedIds.clear();
      this.activeContacts.clear();
    }
  }

  public isRunning(): boolean {
    return this.running;
  }

  public setScanRateMs(ms: number): void {
    this.configuredScanRateMs = Math.max(20, Math.min(50, ms));
  }

  public getScanRateMs(): number {
    return this.configuredScanRateMs;
  }

  public setSensorInputs(nextSensors: boolean[]): void {
    for (let i = 0; i < 8; i++) {
      this.sensorInputs[i] = Boolean(nextSensors[i]);
    }
    this.refreshInputImage();
  }

  public setSensorAnalogInputs(values: number[]): void {
    for (let i = 0; i < 4; i++) {
      if (typeof values[i] === 'number' && !Number.isNaN(values[i])) {
        this.sensorAnalogInputs[i] = Math.max(0, Math.min(1000, values[i]));
      }
    }
    this.refreshInputImage();
  }

  public setManualAnalogInput(index: number, value: number | null): void {
    if (index >= 0 && index < 4) {
      this.manualAnalogInputs[index] =
        value === null ? null : Math.max(0, Math.min(1000, value));
      this.refreshInputImage();
    }
  }

  public setManualInput(index: number, state: boolean): void {
    if (index >= 0 && index < 8) {
      if (!state && this.running && this.unreadPress[index]) {
        this.pendingRelease[index] = true; // a tap shorter than one scan still counts
        return;
      }
      this.unreadPress[index] = state && (this.unreadPress[index] || !this.manualInputs[index]);
      this.pendingRelease[index] = false;
      this.manualInputs[index] = state;
      this.refreshInputImage();
    }
  }

  /** Every press has been read by now: let go of the buttons released meanwhile. */
  private finishPresses(): void {
    for (let i = 0; i < 8; i++) {
      if (this.pendingRelease[i]) this.manualInputs[i] = false;
    }
    this.unreadPress.fill(false);
    this.pendingRelease.fill(false);
  }

  public setForceMode(index: number, mode: ForceMode): void {
    if (index >= 0 && index < 8) {
      this.forceModes[index] = mode;
      this.refreshInputImage();
    }
  }

  public setActiveFaults(faults: FaultId[]): void {
    this.activeFaults = new Set(faults);
    this.refreshInputImage();
  }

  public toggleFault(fault: FaultId): void {
    if (this.activeFaults.has(fault)) {
      this.activeFaults.delete(fault);
    } else {
      this.activeFaults.add(fault);
    }
    this.refreshInputImage();
  }

  public clearFaults(): void {
    this.activeFaults.clear();
    this.refreshInputImage();
  }

  public getActiveFaults(): FaultId[] {
    return Array.from(this.activeFaults);
  }

  public resetMemory(): void {
    this.clearProgramState();
    this.finishPresses();
    this.manualInputs.fill(false);
    this.forceModes.fill('AUTO');
    this.scanCount = 0;
    this.refreshInputImage();
  }

  /** Cold start: clears everything the program wrote, but not switches or forces. */
  public clearProgramState(): void {
    this.outputs.fill(false);
    this.memory.fill(false);
    this.analogOutputs.fill(0);
    this.dataRegisters.fill(0);
    this.pidStates.clear();
    this.timers = createDefaultTimers();
    this.counters = createDefaultCounters();
    this.prevEdgeValues.clear();
    this.energizedIds.clear();
    this.activeContacts.clear();
  }

  private refreshInputImage(): void {
    for (let i = 0; i < 8; i++) {
      const mode = this.forceModes[i];
      if (mode === 'FORCE_ON') {
        this.inputs[i] = true;
      } else if (mode === 'FORCE_OFF') {
        this.inputs[i] = false;
      } else {
        let fieldSignal = this.sensorInputs[i] || this.manualInputs[i];
        // Apply realistic field wiring/sensor faults before PLC input image
        if (i === 1 && this.activeFaults.has('I0_1_WELDED')) {
          fieldSignal = true;
        }
        if (i === 2) {
          if (this.activeFaults.has('I0_2_OPEN')) fieldSignal = false;
          if (this.activeFaults.has('I0_2_SHORT')) fieldSignal = true;
        }
        if (i === 4 && this.activeFaults.has('I0_4_MISALIGN')) {
          fieldSignal = false;
        }
        this.inputs[i] = fieldSignal;
      }
    }

    for (let i = 0; i < 4; i++) {
      const manual = this.manualAnalogInputs[i];
      this.analogInputs[i] = manual !== null ? manual : this.sensorAnalogInputs[i];
    }
  }

  public readBit(addr: string): boolean {
    if (addr.startsWith('I0.')) {
      const idx = Number(addr.slice(3));
      return this.inputs[idx] ?? false;
    }
    if (addr.startsWith('Q0.')) {
      const idx = Number(addr.slice(3));
      return this.outputs[idx] ?? false;
    }
    if (addr.startsWith('M0.')) {
      const idx = Number(addr.slice(3));
      return this.memory[idx] ?? false;
    }
    if (addr.endsWith('.DN') || addr.endsWith('.Q')) {
      const base = addr.split('.')[0];
      if (base.startsWith('T') && base in this.timers) {
        return this.timers[base as TimerId].dn;
      }
      if (base.startsWith('C') && base in this.counters) {
        return this.counters[base as CounterId].dn;
      }
    }
    return false;
  }

  public writeBit(addr: string, val: boolean): void {
    if (addr.startsWith('Q0.')) {
      const idx = Number(addr.slice(3));
      if (idx >= 0 && idx < 8) this.outputs[idx] = val;
    } else if (addr.startsWith('M0.')) {
      const idx = Number(addr.slice(3));
      if (idx >= 0 && idx < 16) this.memory[idx] = val;
    }
  }

  public readNumeric(expr: string | number | undefined, fallback = 0): number {
    if (typeof expr === 'number') return Number.isFinite(expr) ? expr : fallback;
    if (!expr) return fallback;
    const trimmed = expr.trim();
    if (trimmed === '') return fallback;

    // Numeric literal string
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return Number(trimmed);
    }

    if (trimmed.startsWith('IW')) {
      const idx = Number(trimmed.slice(2));
      return this.analogInputs[idx] ?? 0;
    }
    if (trimmed.startsWith('QW')) {
      const idx = Number(trimmed.slice(2));
      return this.analogOutputs[idx] ?? 0;
    }
    if (trimmed.startsWith('D')) {
      const idx = Number(trimmed.slice(1));
      return this.dataRegisters[idx] ?? 0;
    }
    if (trimmed.includes('.')) {
      const [id, prop] = trimmed.split('.');
      if (id.startsWith('C') && id in this.counters) {
        const c = this.counters[id as CounterId];
        return prop === 'PV' ? c.pv : c.cv;
      }
      if (id.startsWith('T') && id in this.timers) {
        const t = this.timers[id as TimerId];
        return prop === 'PT' ? t.pt : t.et;
      }
    }
    return fallback;
  }

  public writeNumeric(target: string, val: number): void {
    const safeVal = Number.isFinite(val) ? val : 0;
    if (target.startsWith('QW')) {
      const idx = Number(target.slice(2));
      if (idx >= 0 && idx < 2) {
        this.analogOutputs[idx] = Math.max(0, Math.min(100, Number(safeVal.toFixed(2))));
      }
    } else if (target.startsWith('D')) {
      const idx = Number(target.slice(1));
      if (idx >= 0 && idx < 16) {
        this.dataRegisters[idx] = Number(safeVal.toFixed(3));
      }
    }
  }

  private evaluateCondition(el: ConditionElement): boolean {
    if (el.type === 'CMP') {
      const left = this.readNumeric(el.cmpLeft ?? 'C0.CV', 0);
      const right = el.cmpRightTag
        ? this.readNumeric(el.cmpRightTag, el.cmpRight ?? 0)
        : (el.cmpRight ?? 0);
      const op = el.cmpOp ?? '>=';
      switch (op) {
        case '>=': return left >= right;
        case '<=': return left <= right;
        case '==': return Math.abs(left - right) < 0.001;
        case '!=': return Math.abs(left - right) >= 0.001;
        case '>': return left > right;
        case '<': return left < right;
      }
    }
    const raw = this.readBit(el.tag);
    if (el.type === 'NO') return raw;
    if (el.type === 'NC') return !raw;
    if (el.type === 'P_TRIG') {
      const prev = this.prevEdgeValues.get(el.id) ?? false;
      this.prevEdgeValues.set(el.id, raw);
      return raw && !prev;
    }
    if (el.type === 'N_TRIG') {
      const prev = this.prevEdgeValues.get(el.id) ?? false;
      this.prevEdgeValues.set(el.id, raw);
      return !raw && prev;
    }
    return false;
  }

  private evaluateChain(
    nodes: LadderNode[],
    incomingPower: boolean,
    nextEnergized: Set<string>,
    nextActive: Set<string>,
    railPrefix: string
  ): boolean {
    let currentPower = incomingPower;

    if (incomingPower) {
      nextEnergized.add(`${railPrefix}:start`);
    }

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.kind === 'element') {
        const condState = this.evaluateCondition(node);
        if (condState) {
          nextActive.add(node.id);
        }
        const outPower = currentPower && condState;
        if (currentPower) {
          nextEnergized.add(`${node.id}:in`);
        }
        if (outPower) {
          nextEnergized.add(node.id);
          nextEnergized.add(`${node.id}:out`);
        }
        currentPower = outPower;
      } else {
        // Parallel Branch (OR)
        if (currentPower) {
          nextEnergized.add(`${node.id}:in`);
        }
        let branchAnyTrue = false;
        for (let b = 0; b < node.branches.length; b++) {
          const leg = node.branches[b];
          const legOut = this.evaluateChain(
            leg,
            currentPower,
            nextEnergized,
            nextActive,
            `${node.id}:b${b}`
          );
          if (legOut) {
            branchAnyTrue = true;
            nextEnergized.add(`${node.id}:b${b}:end`);
          }
        }
        if (branchAnyTrue) {
          nextEnergized.add(node.id);
          nextEnergized.add(`${node.id}:out`);
        }
        currentPower = branchAnyTrue;
      }
    }

    return currentPower;
  }

  private executeOutput(
    out: OutputInstruction,
    rungPower: boolean,
    deltaMs: number,
    nextEnergized: Set<string>
  ): void {
    if (rungPower) {
      nextEnergized.add(out.id);
    }

    switch (out.type) {
      case 'OTE': {
        this.writeBit(out.target, rungPower);
        if (rungPower) nextEnergized.add(`${out.id}:coil`);
        break;
      }
      case 'SET': {
        if (rungPower) {
          this.writeBit(out.target, true);
        }
        if (this.readBit(out.target)) {
          nextEnergized.add(`${out.id}:coil`);
        }
        break;
      }
      case 'RESET': {
        if (rungPower) {
          this.writeBit(out.target, false);
        }
        break;
      }
      case 'TON':
      case 'TOF':
      case 'TP':
      case 'RTO': {
        const timerId = out.target as TimerId;
        const t = this.timers[timerId];
        if (!t) break;
        t.type = out.type;
        if (typeof out.preset === 'number' && out.preset >= 0) {
          t.pt = out.preset;
        }
        t.in = rungPower;

        if (out.type === 'TON') {
          if (rungPower) {
            t.et = Math.min(t.pt, t.et + deltaMs);
            t.dn = t.et >= t.pt;
            t.running = !t.dn;
          } else {
            t.et = 0;
            t.dn = false;
            t.running = false;
          }
        } else if (out.type === 'RTO') {
          // Retentive Timer On-Delay: retains elapsed time when IN goes FALSE; reset only via RES
          if (rungPower) {
            t.et = Math.min(t.pt, t.et + deltaMs);
            t.dn = t.et >= t.pt;
            t.running = !t.dn;
          } else {
            t.running = false;
            t.dn = t.et >= t.pt;
          }
        } else if (out.type === 'TOF') {
          if (rungPower) {
            t.et = 0;
            t.dn = true;
            t.running = false;
          } else {
            if (t.prevIn && !rungPower) {
              t.running = true;
              t.et = 0;
            }
            if (t.running) {
              t.et = Math.min(t.pt, t.et + deltaMs);
              if (t.et >= t.pt) {
                t.dn = false;
                t.running = false;
              } else {
                t.dn = true;
              }
            } else {
              t.dn = false;
            }
          }
        } else if (out.type === 'TP') {
          if (!t.prevIn && rungPower && !t.running) {
            t.running = true;
            t.et = 0;
            t.dn = t.pt > 0;
          }
          if (t.running) {
            t.et = Math.min(t.pt, t.et + deltaMs);
            if (t.et >= t.pt) {
              t.dn = false;
              t.running = false;
            } else {
              t.dn = true;
            }
          } else if (!rungPower) {
            t.et = 0;
          }
        }
        t.prevIn = rungPower;
        if (t.dn) nextEnergized.add(`${out.id}:done`);
        break;
      }
      case 'CTU': {
        const counterId = out.target as CounterId;
        const c = this.counters[counterId];
        if (!c) break;
        if (typeof out.preset === 'number' && out.preset >= 0) {
          c.pv = out.preset;
        }
        if (rungPower && !c.prevCu) {
          c.cv += 1;
        }
        c.prevCu = rungPower;
        c.dn = c.cv >= c.pv;
        if (c.dn) nextEnergized.add(`${out.id}:done`);
        break;
      }
      case 'CTD': {
        const counterId = out.target as CounterId;
        const c = this.counters[counterId];
        if (!c) break;
        if (typeof out.preset === 'number' && out.preset >= 0) {
          c.pv = out.preset;
        }
        if (rungPower && !c.prevCd) {
          c.cv = Math.max(0, c.cv - 1);
        }
        c.prevCd = rungPower;
        c.dn = c.pv > 0 ? c.cv >= c.pv : c.cv <= 0;
        if (c.dn) nextEnergized.add(`${out.id}:done`);
        break;
      }
      case 'RES': {
        const targetId = out.target;
        if (rungPower) {
          if (targetId.startsWith('C') && targetId in this.counters) {
            const c = this.counters[targetId as CounterId];
            c.cv = 0;
            c.dn = false;
          } else if (targetId.startsWith('T') && targetId in this.timers) {
            const t = this.timers[targetId as TimerId];
            t.et = 0;
            t.dn = false;
            t.running = false;
          } else if (targetId.startsWith('D') || targetId.startsWith('QW')) {
            this.writeNumeric(targetId, 0);
          } else {
            this.writeBit(targetId, false);
          }
        }
        break;
      }
      case 'MOVE': {
        if (rungPower) {
          const val = this.readNumeric(out.srcA ?? '0', 0);
          this.writeNumeric(out.target, val);
          nextEnergized.add(`${out.id}:done`);
        }
        break;
      }
      case 'MATH': {
        if (rungPower) {
          const a = this.readNumeric(out.srcA ?? 'D0', 0);
          const b = this.readNumeric(out.srcB ?? '1', 0);
          const op = out.mathOp ?? 'ADD';
          let res = 0;
          if (op === 'ADD') res = a + b;
          else if (op === 'SUB') res = a - b;
          else if (op === 'MUL') res = a * b;
          else if (op === 'DIV') res = Math.abs(b) > 1e-6 ? a / b : 0;
          this.writeNumeric(out.target, res);
          nextEnergized.add(`${out.id}:done`);
        }
        break;
      }
      case 'SCALE': {
        if (rungPower) {
          const rawIn = this.readNumeric(out.srcA ?? 'IW0', 0);
          const inMin = out.scaleInMin ?? 0;
          const inMax = out.scaleInMax ?? 1000;
          const outMin = out.scaleOutMin ?? 0;
          const outMax = out.scaleOutMax ?? 100;
          const span = inMax - inMin;
          const norm = Math.abs(span) > 1e-6 ? (rawIn - inMin) / span : 0;
          const clampedNorm = Math.max(0, Math.min(1, norm));
          const scaled = outMin + clampedNorm * (outMax - outMin);
          this.writeNumeric(out.target, scaled);
          nextEnergized.add(`${out.id}:done`);
        }
        break;
      }
      case 'LIMIT': {
        if (rungPower) {
          const val = this.readNumeric(out.srcA ?? 'D0', 0);
          const lo = out.limitMin ?? 0;
          const hi = out.limitMax ?? 100;
          const minBound = Math.min(lo, hi);
          const maxBound = Math.max(lo, hi);
          const clamped = Math.max(minBound, Math.min(maxBound, val));
          this.writeNumeric(out.target, clamped);
          nextEnergized.add(`${out.id}:done`);
        }
        break;
      }
      case 'PID': {
        const dtSec = Math.max(0.005, deltaMs / 1000);
        const state = this.pidStates.get(out.id) ?? {
          integral: 0,
          prevError: 0,
          output: 0,
          pTerm: 0,
          iTerm: 0,
          dTerm: 0,
          lastError: 0,
        };
        const outMin = out.pidOutMin ?? 0;
        const outMax = out.pidOutMax ?? 100;

        if (!rungPower) {
          state.integral = 0;
          state.prevError = 0;
          state.output = 0;
          state.pTerm = 0;
          state.iTerm = 0;
          state.dTerm = 0;
          state.lastError = 0;
          this.pidStates.set(out.id, state);
          this.writeNumeric(out.target, 0);
          break;
        }

        const sp = out.pidSpTag ? this.readNumeric(out.pidSpTag, out.pidSp ?? 65) : (out.pidSp ?? 65);
        const pv = this.readNumeric(out.srcA ?? 'D0', 0);
        const kp = out.pidKp ?? 3.0;
        const ki = out.pidKi ?? 0.4;
        const kd = out.pidKd ?? 0.25;

        const error = sp - pv;
        const pTerm = kp * error;
        const candidateIntegral = state.integral + error * dtSec;
        const rawITerm = ki * candidateIntegral;
        const derivative = (error - state.prevError) / dtSec;
        const dTerm = kd * derivative;

        const rawOut = pTerm + rawITerm + dTerm;
        const clampedOut = Math.max(outMin, Math.min(outMax, rawOut));

        // Anti-windup: only accumulate integral when output is not saturated in the error direction
        if (rawOut === clampedOut || (rawOut > outMax && error < 0) || (rawOut < outMin && error > 0)) {
          state.integral = Math.max(-500, Math.min(500, candidateIntegral));
        }

        state.prevError = error;
        state.lastError = Number(error.toFixed(2));
        state.pTerm = Number(pTerm.toFixed(2));
        state.iTerm = Number((ki * state.integral).toFixed(2));
        state.dTerm = Number(dTerm.toFixed(2));
        state.output = Number(clampedOut.toFixed(2));
        this.pidStates.set(out.id, state);

        this.writeNumeric(out.target, state.output);
        if (state.output > outMin + 0.5) {
          nextEnergized.add(`${out.id}:done`);
        }
        break;
      }
    }
  }

  /**
   * Executes one deterministic PLC scan cycle:
   * 1. Input Image Scan
   * 2. Ladder Program Rung Evaluation (Left-to-Right, Top-to-Bottom, skipping disabled rungs)
   * 3. Output Image & Live Power-Flow Snapshot
   */
  public step(explicitDeltaMs?: number): PLCSnapshot {
    const startPerf = performance.now();
    this.refreshInputImage();

    if (!this.running) {
      return this.getSnapshot();
    }

    const deltaMs =
      explicitDeltaMs !== undefined
        ? explicitDeltaMs
        : this.lastTickPerf > 0
          ? Math.min(100, Math.max(1, startPerf - this.lastTickPerf))
          : this.configuredScanRateMs;
    this.lastTickPerf = startPerf;

    const snapshot = this.executeScanBody(deltaMs, startPerf);
    this.finishPresses();
    return snapshot;
  }

  /**
   * Single-Step Debug Scan: runs exactly ONE deterministic scan cycle while
   * keeping the PLC paused (running === false) so students can inspect
   * P_TRIG, N_TRIG, CTU, timers, and rung order frame by frame.
   */
  public stepOnce(explicitDeltaMs?: number): PLCSnapshot {
    const startPerf = performance.now();
    this.refreshInputImage();
    const deltaMs = explicitDeltaMs !== undefined ? explicitDeltaMs : this.configuredScanRateMs;
    return this.executeScanBody(deltaMs, startPerf);
  }

  private executeScanBody(deltaMs: number, startPerf: number): PLCSnapshot {
    const nextEnergized = new Set<string>();
    const nextActive = new Set<string>();

    for (const rung of this.rungs) {
      if (rung.disabled) {
        continue;
      }
      nextEnergized.add(`rung:${rung.id}:L1`);
      const rungPower = this.evaluateChain(
        rung.inputChain,
        true,
        nextEnergized,
        nextActive,
        `rung:${rung.id}`
      );
      if (rungPower) {
        nextEnergized.add(`rung:${rung.id}:bus`);
      }
      for (const out of rung.outputs) {
        this.executeOutput(out, rungPower, deltaMs, nextEnergized);
      }
    }

    this.energizedIds = nextEnergized;
    this.activeContacts = nextActive;
    this.scanCount += 1;
    this.scanDeltaMs = deltaMs;
    this.scanTimeMs = Math.max(0.1, Number((performance.now() - startPerf).toFixed(2)));

    return this.getSnapshot();
  }

  public getSnapshot(): PLCSnapshot {
    const timersCopy = {} as Record<TimerId, TimerState>;
    for (const id of TIMER_IDS) {
      timersCopy[id] = { ...this.timers[id] };
    }
    const countersCopy = {} as Record<CounterId, CounterState>;
    for (const id of COUNTER_IDS) {
      countersCopy[id] = { ...this.counters[id] };
    }
    const pidCopy: Record<string, PIDRuntimeState> = {};
    for (const [k, v] of this.pidStates.entries()) {
      pidCopy[k] = { ...v };
    }

    return {
      running: this.running,
      inputs: [...this.inputs],
      sensorInputs: [...this.sensorInputs],
      manualInputs: [...this.manualInputs],
      forceModes: [...this.forceModes],
      outputs: [...this.outputs],
      memory: [...this.memory],
      analogInputs: [...this.analogInputs],
      analogOutputs: [...this.analogOutputs],
      dataRegisters: [...this.dataRegisters],
      pidStates: pidCopy,
      activeFaults: Array.from(this.activeFaults),
      timers: timersCopy,
      counters: countersCopy,
      energizedIds: new Set(this.energizedIds),
      activeContacts: new Set(this.activeContacts),
      scanCount: this.scanCount,
      scanTimeMs: this.scanTimeMs,
      scanDeltaMs: this.scanDeltaMs,
      configuredScanRateMs: this.configuredScanRateMs,
    };
  }
}
