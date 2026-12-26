import { CHALLENGE_MISSIONS } from '../data/PLCProjects';
import { createCrateSequence } from '../engine/crateSequence';
import {
  createMissionTelemetry,
  evaluateMission,
  restartMissionAttempt,
  updateMissionTelemetry,
} from '../engine/missionProgress';
import {
  PLCScanEngine,
  type ForceMode,
  type LadderRung,
  type PLCSnapshot,
} from '../engine/PLCScanEngine';

const SCAN_MS = 25;

export const mission = (n: number) => CHALLENGE_MISSIONS.find((m) => m.number === n)!;
export const starter = (n: number) => structuredClone(mission(n).starterRungs);

export interface Controls {
  press: (input: number, on: boolean) => void;
  force: (input: number, mode: ForceMode) => void;
  obstacle: (on: boolean) => void;
  /** Same steps as the app: STOP, RUN and program edits begin a new attempt. */
  edit: (rungs: LadderRung[]) => void;
  stopAndRun: () => void;
  level: () => number;
  snap: () => PLCSnapshot;
}

export type Script = Record<number, (c: Controls) => void>;

export const tap = (input: number, atMs: number, forMs = 200): Script => ({
  [atMs]: (c) => c.press(input, true),
  [atMs + forMs]: (c) => c.press(input, false),
});

/** Runs a mission headlessly with a small model of the 3D machine it uses. */
export function simulate(
  n: number,
  rungs: LadderRung[],
  seconds: number,
  script: Script = {},
  opts: { everyScan?: (c: Controls) => void; random?: () => number } = {}
) {
  const m = mission(n);
  const engine = new PLCScanEngine(structuredClone(rungs));
  let program = rungs;
  let tel = createMissionTelemetry(m.id);
  const nextCrate = createCrateSequence(opts.random);
  let level = 0.25;
  let gate = 0;
  let obstacle = false;
  let pusher = 0;
  let spawn = 0;
  let boxes = [-2.6, -1.1].map((x) => ({ x, metal: nextCrate(), scored: false, gone: false }));
  let prev = engine.getSnapshot();
  let passedAt = -1;
  let result = evaluateMission(m, prev, tel, program);

  const newAttempt = () => {
    if (tel.done) return;
    tel = restartMissionAttempt(tel);
    engine.clearProgramState();
    boxes.forEach((b) => (b.scored ||= b.x > -0.9));
    prev = engine.getSnapshot();
  };
  const controls: Controls = {
    press: (i, on) => engine.setManualInput(i, on),
    force: (i, mode) => {
      engine.setForceMode(i, mode);
      newAttempt();
    },
    obstacle: (on) => (obstacle = on),
    edit: (next) => {
      newAttempt();
      program = next;
      engine.setProgram(next);
    },
    stopAndRun: () => {
      engine.setRunning(false);
      newAttempt();
      engine.setRunning(true);
    },
    level: () => level,
    snap: () => prev,
  };

  const lastStepMs = Math.max(0, ...Object.keys(script).map(Number));
  engine.setRunning(true);
  for (let ms = 0; ms < seconds * 1000; ms += SCAN_MS) {
    script[ms]?.(controls);
    opts.everyScan?.(controls);
    const dt = SCAN_MS / 1000;
    const out = prev.outputs;
    const sensors = Array(8).fill(false);

    if (m.sceneId === 'tank') {
      const qw0 = prev.analogOutputs[0];
      level += 0.25 * (qw0 > 0 ? qw0 / 100 : out[0] ? 1 : 0) * dt;
      if (out[1]) level -= 0.26 * dt;
      else if (qw0 > 0) level -= 0.08 * dt;
      level = Math.max(0.03, Math.min(0.98, level));
      sensors[2] = level >= 0.22;
      sensors[3] = level >= 0.82;
      engine.setSensorAnalogInputs([Math.round(level * 1000), 0, 0, 0]);
    } else if (m.sceneId === 'gate') {
      if (out[0]) gate = Math.min(1, gate + 0.45 * dt);
      else if (out[1]) gate = Math.max(0, gate - 0.45 * dt);
      sensors[2] = gate >= 0.98;
      sensors[3] = gate <= 0.02;
      sensors[4] = obstacle;
    } else if (m.sceneId === 'conveyor') {
      pusher += ((out[2] ? 0.75 : 0) - pusher) * Math.min(1, dt * 18);
      if (out[0]) {
        spawn += dt;
        if (spawn > 1.85 && boxes.length < 6 && !boxes.some((b) => b.x < -2.25)) {
          boxes.push({ x: -3.25, metal: nextCrate(), scored: false, gone: false });
          spawn = 0;
        }
      }
      for (const b of boxes) {
        if (out[0]) b.x += 1.55 * dt;
        if (pusher > 0.35 && b.x > 0.1 && b.x < 0.98) {
          b.gone = true;
          if (!b.scored) tel.sort[b.metal ? 'metalPushed' : 'cardboardPushed'] += 1;
          continue;
        }
        if (Math.abs(b.x - 0.25) < 0.3) sensors[2] = true;
        if (b.metal && Math.abs(b.x + 0.35) < 0.32) sensors[4] = true;
        if (!b.scored && b.x > 1.35) {
          b.scored = true;
          tel.sort[b.metal ? 'metalPassed' : 'cardboardPassed'] += 1;
        }
        if (b.x > 3.6) b.gone = true;
      }
      boxes = boxes.filter((b) => !b.gone);
      if (boxes.length === 0) boxes.push({ x: -2.9, metal: nextCrate(), scored: false, gone: false });
    }

    engine.setSensorInputs(sensors);
    const snap = engine.step(SCAN_MS);
    updateMissionTelemetry(tel, prev, snap, program);
    prev = snap;
    result = evaluateMission(m, snap, tel, program);
    if (result.passed && passedAt < 0) passedAt = ms;
    // A pass, or a fault with no further steps to come, can no longer change
    if (tel.done || (tel.fault && ms >= lastStepMs)) break;
  }
  return { ...result, tel, passedAt };
}

/** Repeatable random numbers so crate orders can be varied but reproduced. */
export function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
