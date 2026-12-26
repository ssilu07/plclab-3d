import type { PLCChallengeMission } from '../data/PLCProjects';
import type { ConveyorSortStats, FactorySceneId } from '../three/FactoryScenes3D';
import { msg, type Locale, type Msg } from '../i18n/translations';
import { MISSION_RULES } from './missionRules';
import type { FaultId, LadderRung, PLCSnapshot } from './PLCScanEngine';

export const FAULT_MISSION_ID = 'mission-9';

/** Faults mission 9 can hide; also the choices offered in the mission banner. */
export const MISSION_FAULT_POOL: FaultId[] = ['I0_2_OPEN', 'I0_2_SHORT', 'I0_1_WELDED', 'Q0_2_JAM'];

/** PLC run time needed before a mission 9 diagnosis is accepted. */
export const MIN_INSPECTION_MS = 3000;

export interface MissionTelemetry {
  missionId: string | null;
  /** Correct behaviour fully observed in this attempt. */
  done: boolean;
  /** Wrong behaviour that fails this attempt until a new one starts. */
  fault: Msg | null;
  /** Feedback about the last mistake; does not block the attempt. */
  note: Msg | null;
  /** PLC time since the attempt started (ms). */
  clock: number;
  step: number;
  since: number;
  mark: number;
  count: number;
  phase: number;
  stableMs: number;
  sensorWasOn: boolean;
  outputWasOn: boolean;
  /** Clock value when each operator input last changed. */
  manualAt: number[];
  manualState: boolean[] | null;
  sort: ConveyorSortStats;
  gate: {
    openOk: boolean;
    photoOk: boolean;
    wasOpening: boolean;
    jog: boolean;
    closingMs: number;
    blockedMs: number;
    refusedMs: number;
    unsafeMs: number;
    bothMs: number;
  };
  // Kept across attempts
  injectedMissionFault: FaultId | null;
  hintUsed: boolean;
  wrongDiagnoses: number;
  /** Stars frozen at the moment the mission was passed. */
  awardedStars: 1 | 2 | 3 | null;
}

export interface MissionResult {
  passed: boolean;
  stars: 1 | 2 | 3;
  statusText: string;
}

function pickRandom<T>(pool: T[]): T {
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Picks a mystery fault whose symptom can actually be observed in the scene. */
export function pickMysteryFault(sceneId: FactorySceneId): FaultId {
  const pool: FaultId[] = ['I0_2_OPEN', 'I0_2_SHORT', 'I0_1_WELDED'];
  if (sceneId === 'conveyor') pool.push('Q0_2_JAM', 'I0_4_MISALIGN');
  if (sceneId === 'gate') pool.push('I0_4_MISALIGN');
  if (sceneId === 'tank') pool.push('Q0_0_CAVITATION');
  return pickRandom(pool);
}

/** Fresh telemetry for a newly opened (or reloaded) mission. */
export function createMissionTelemetry(missionId: string | null): MissionTelemetry {
  return {
    missionId,
    done: false,
    fault: null,
    note: null,
    clock: 0,
    step: 0,
    since: 0,
    mark: -1,
    count: 0,
    phase: -1,
    stableMs: 0,
    sensorWasOn: false,
    outputWasOn: false,
    manualAt: Array(8).fill(-Infinity),
    manualState: null,
    sort: { metalPushed: 0, cardboardPushed: 0, metalPassed: 0, cardboardPassed: 0 },
    gate: {
      openOk: false,
      photoOk: false,
      wasOpening: false,
      jog: false,
      closingMs: 0,
      blockedMs: -1,
      refusedMs: 0,
      unsafeMs: 0,
      bothMs: 0,
    },
    injectedMissionFault: missionId === FAULT_MISSION_ID ? pickRandom(MISSION_FAULT_POOL) : null,
    hintUsed: false,
    wrongDiagnoses: 0,
    awardedStars: null,
  };
}

/** Clears observed progress but keeps the hidden fault and star penalties. */
export function restartMissionAttempt(tel: MissionTelemetry): MissionTelemetry {
  return {
    ...createMissionTelemetry(tel.missionId),
    injectedMissionFault: tel.injectedMissionFault,
    hintUsed: tel.hintUsed,
    wrongDiagnoses: tel.wrongDiagnoses,
  };
}

/** Forced inputs and Fault Lab faults are not real sensor signals. */
function hasFakeSignals(tel: MissionTelemetry, snap: PLCSnapshot): boolean {
  return (
    tel.missionId !== FAULT_MISSION_ID &&
    (snap.activeFaults.length > 0 || snap.forceModes.some((m) => m !== 'AUTO'))
  );
}

/** Folds one PLC scan into the mission telemetry (mutates `tel`). */
export function updateMissionTelemetry(
  tel: MissionTelemetry,
  prev: PLCSnapshot,
  snap: PLCSnapshot,
  rungs: LadderRung[]
): void {
  const rule = tel.missionId ? MISSION_RULES[tel.missionId] : undefined;
  if (!rule || tel.done) return;
  if (hasFakeSignals(tel, snap)) {
    Object.assign(tel, restartMissionAttempt(tel));
    return;
  }
  const dt = snap.scanDeltaMs;
  tel.clock += dt;
  const before = tel.manualState ?? snap.manualInputs;
  snap.manualInputs.forEach((on, i) => {
    if (on !== before[i]) tel.manualAt[i] = tel.clock;
  });
  tel.manualState = [...snap.manualInputs];
  if (!tel.fault) rule.observe({ tel, prev, snap, rungs, dt });
}

export type DiagnosisResult = 'not-inspected' | 'wrong' | 'correct';

/** Judges a mission 9 answer; guesses before the PLC has run are not accepted. */
export function diagnoseFault(tel: MissionTelemetry, guess: FaultId): DiagnosisResult {
  if (tel.clock < MIN_INSPECTION_MS) return 'not-inspected';
  if (guess !== tel.injectedMissionFault) {
    tel.wrongDiagnoses += 1;
    return 'wrong';
  }
  tel.done = true;
  return 'correct';
}

function gradeStars(
  mission: PLCChallengeMission,
  tel: MissionTelemetry,
  rungs: LadderRung[]
): 1 | 2 | 3 {
  if (tel.awardedStars !== null) return tel.awardedStars;
  let stars = 3 - tel.wrongDiagnoses;
  if (tel.hintUsed) stars -= 1;
  const enabledRungs = rungs.filter((r) => !r.disabled).length;
  if (mission.maxRungs !== undefined && enabledRungs > mission.maxRungs) stars -= 1;
  return Math.max(1, stars) as 1 | 2 | 3;
}

/**
 * Claims the reward of a passed mission; true only once per pass. A late result of
 * the previous mission must not use up (or receive) the reward of the open one.
 */
export function claimReward(tel: MissionTelemetry, missionId: string, stars: 1 | 2 | 3): boolean {
  if (tel.missionId !== missionId || !tel.done || tel.awardedStars !== null) return false;
  tel.awardedStars = stars;
  return true;
}

/** Current result of a mission; a pass is graded from 1 to 3 stars. */
export function evaluateMission(
  mission: PLCChallengeMission,
  snap: PLCSnapshot,
  tel: MissionTelemetry,
  rungs: LadderRung[],
  locale: Locale = 'en'
): MissionResult {
  const statusText = MISSION_RULES[mission.id].status(tel, snap)[locale];
  if (tel.done) return { passed: true, stars: gradeStars(mission, tel, rungs), statusText };
  if (hasFakeSignals(tel, snap)) {
    return {
      passed: false,
      stars: 1,
      statusText: msg(
        'Progress paused: set all Force modes to AUTO and clear Fault Lab faults.',
        'प्रगति रुकी है: सभी Force मोड AUTO करें और फ़ॉल्ट लैब के फ़ॉल्ट हटाएँ।'
      )[locale],
    };
  }
  if (tel.fault) {
    const retry = msg('Fix it and press RUN again.', 'इसे ठीक करें और फिर RUN दबाएँ।');
    return { passed: false, stars: 1, statusText: `${tel.fault[locale]} ${retry[locale]}` };
  }
  return { passed: false, stars: 1, statusText };
}
