import { describe, expect, it } from 'vitest';
import { CHALLENGE_MISSIONS } from '../data/PLCProjects';
import {
  FAULT_MISSION_ID,
  MIN_INSPECTION_MS,
  MISSION_FAULT_POOL,
  claimReward,
  createMissionTelemetry,
  diagnoseFault,
  evaluateMission,
  pickMysteryFault,
  restartMissionAttempt,
  type MissionTelemetry,
} from '../engine/missionProgress';
import {
  PLCScanEngine,
  type ConditionElement,
  type LadderNode,
  type LadderRung,
  type OutputInstruction,
} from '../engine/PLCScanEngine';
import { mission, seededRandom, simulate, starter, tap } from './missionSim';

// --- Small ladder builders ---------------------------------------------------
let uid = 0;
const no = (tag: string) => ({ kind: 'element', id: `e${uid++}`, type: 'NO', tag }) as ConditionElement;
const nc = (tag: string) => ({ kind: 'element', id: `e${uid++}`, type: 'NC', tag }) as ConditionElement;
const any = (...legs: LadderNode[][]): LadderNode => ({ kind: 'branch', id: `b${uid++}`, branches: legs });
const out = (type: string, target: string, extra: Partial<OutputInstruction> = {}) =>
  ({ id: `o${uid++}`, type, target, ...extra }) as OutputInstruction;
const rung = (inputChain: LadderNode[], ...outputs: OutputInstruction[]): LadderRung => ({
  id: `r${uid++}`,
  comment: '',
  inputChain,
  outputs,
});
const motorLatch = (...more: LadderNode[]) =>
  rung([any([no('I0.0')], [no('Q0.0')]), ...more], out('OTE', 'Q0.0'));

// --- Reference solutions -----------------------------------------------------
const delayStop = (preset = 3000, timer = 'TON') => [
  motorLatch(nc('T0.DN')),
  rung([no('I0.2')], out('SET', 'M0.0')),
  rung([no('M0.0')], out(timer, 'T0', { preset })),
];
const pushOn = (tag: string) => rung([no(tag)], out('OTE', 'Q0.2'));
const tankSolution = () => [...starter(4), rung([no('I0.3')], out('RESET', 'Q0.0'))];
const closeGate = (...guards: LadderNode[]) =>
  rung([any([no('I0.1')], [no('Q0.1')]), nc('I0.3'), ...guards], out('OTE', 'Q0.1'));
const sorter = (detect: LadderRung[]) => [
  starter(6)[0],
  ...detect,
  rung([no('T0.DN')], out('OTE', 'Q0.2')),
];
const metalSorter = () =>
  sorter([starter(6)[1], rung([no('M0.0'), no('I0.2')], out('TP', 'T0', { preset: 650 }), out('RESET', 'M0.0'))]);
const pid = (extra: Partial<OutputInstruction> = {}) =>
  out('PID', 'QW0', { srcA: 'D0', pidSp: 65, pidKp: 3.5, pidKi: 0.5, pidKd: 0.25, ...extra });
const eastWestTimers = () => [
  rung([no('T1.DN')], out('TON', 'T2', { preset: 4000 })),
  rung([no('T2.DN')], out('TON', 'T3', { preset: 1500 })),
];
const eastWestLamps = () => [
  rung([no('T1.DN'), nc('T2.DN')], out('OTE', 'Q0.5')),
  rung([no('T2.DN'), nc('T3.DN')], out('OTE', 'Q0.4')),
];

const openThenClose = { ...tap(0, 500), ...tap(1, 5000) };

describe('Correct solutions pass with 3 stars', () => {
  const pass = { passed: true, stars: 3 };

  it('mission 1: latch, and SET/RESET', () => {
    const script = { ...tap(0, 500), ...tap(1, 3000) };
    expect(simulate(1, [motorLatch(nc('I0.1'))], 6, script)).toMatchObject(pass);
    const setReset = [rung([no('I0.0')], out('SET', 'Q0.0')), rung([no('I0.1')], out('RESET', 'Q0.0'))];
    expect(simulate(1, setReset, 6, script)).toMatchObject(pass);
  });

  it('mission 2: TON, RTO, and a memory bit reset by the timer', () => {
    expect(simulate(2, delayStop(), 12, tap(0, 500))).toMatchObject(pass);
    expect(simulate(2, delayStop(3000, 'RTO'), 12, tap(0, 500))).toMatchObject(pass);
    const selfReset = [...delayStop(), rung([no('T0.DN')], out('RESET', 'M0.0'))];
    expect(simulate(2, selfReset, 12, tap(0, 500))).toMatchObject(pass);
  });

  it('mission 3: with C0 or any other counter', () => {
    expect(simulate(3, [...starter(3), pushOn('C0.DN')], 20, tap(0, 500))).toMatchObject(pass);
    const other = starter(3);
    other[1].outputs[0].target = 'C1';
    expect(simulate(3, [...other, pushOn('C1.DN')], 20, tap(0, 500))).toMatchObject(pass);
  });

  it('mission 4: SET/RESET hysteresis', () => {
    expect(simulate(4, tankSolution(), 20, tap(1, 500, 1500))).toMatchObject(pass);
  });

  it('mission 5: latched close, and hold-to-close', () => {
    const latched = [...starter(5), closeGate(nc('I0.4'))];
    expect(
      simulate(5, latched, 12, { ...openThenClose, 6000: (c) => c.obstacle(true) })
    ).toMatchObject(pass);
    const jog = [...starter(5), rung([no('I0.1'), nc('I0.3'), nc('I0.4')], out('OTE', 'Q0.1'))];
    expect(
      simulate(5, jog, 12, {
        ...tap(0, 500),
        ...tap(1, 5000, 600),
        6500: (c) => c.obstacle(true),
        ...tap(1, 7000, 1000),
      })
    ).toMatchObject(pass);
  });

  it('mission 6: for many crate orders', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const run = simulate(6, metalSorter(), 40, tap(0, 500), { random: seededRandom(seed) });
      expect(run).toMatchObject(pass);
    }
  }, 30_000); // 25 simulated runs: slow while the computer is busy

  it('mission 7: SCALE + PID', () => {
    expect(simulate(7, [...starter(7), rung([], pid())], 40)).toMatchObject(pass);
    expect(
      simulate(7, [...starter(7), rung([], pid({ pidKp: 3.6, pidKi: 0.55, pidKd: 0.3 }))], 40)
    ).toMatchObject(pass);
  });

  it('mission 8: a full cycle', () => {
    expect(simulate(8, [...starter(8), ...eastWestTimers(), ...eastWestLamps()], 30)).toMatchObject(pass);
  });
});

describe('Untouched starters never pass', () => {
  const numbers = CHALLENGE_MISSIONS.map((m) => m.number);

  it.each(numbers)('mission %i: RUN, Start, Stop and STOP → RUN', (n) => {
    const script = {
      ...tap(0, 500),
      ...tap(1, 8000, 3000),
      20000: (c: { stopAndRun: () => void }) => c.stopAndRun(),
      ...tap(0, 21000),
    };
    expect(simulate(n, starter(n), 40, script).passed).toBe(false);
  });

  it('mission 4: Force I0.3 ON, then drain', () => {
    const script = { 0: (c: any) => c.force(3, 'FORCE_ON'), ...tap(1, 1000, 1500) };
    const run = simulate(4, starter(4), 10, script);
    expect(run.passed).toBe(false);
    expect(run.statusText).toContain('Force');
  });

  it('mission 5: Force I0.2 and I0.4 ON', () => {
    const script = {
      0: (c: any) => {
        c.force(2, 'FORCE_ON');
        c.force(4, 'FORCE_ON');
      },
    };
    expect(simulate(5, starter(5), 5, script).passed).toBe(false);
  });

  it('mission 6: the crate score starts from zero in a new attempt', () => {
    const tel = createMissionTelemetry('mission-6');
    tel.sort = { metalPushed: 5, cardboardPushed: 1, metalPassed: 1, cardboardPassed: 5 };
    expect(restartMissionAttempt(tel).sort).toEqual({
      metalPushed: 0,
      cardboardPushed: 0,
      metalPassed: 0,
      cardboardPassed: 0,
    });
  });
});

describe('Wrong programs do not pass', () => {
  const fails = (run: { passed: boolean; statusText: string }, reason: RegExp) => {
    expect(run.passed).toBe(false);
    expect(run.statusText).toMatch(reason);
  };

  it('mission 1: NC(I0.1) alone, without Start or a latch', () => {
    const run = simulate(1, [rung([nc('I0.1')], out('OTE', 'Q0.0'))], 8, { ...tap(1, 3000), ...tap(0, 5000) });
    fails(run, /must stay OFF until I0\.0/);
  });

  it('mission 1: off-delay timer instead of a latch, Stop not wired', () => {
    const offDelay = [
      rung([no('I0.0')], out('TOF', 'T0', { preset: 2000 })),
      rung([no('T0.DN')], out('OTE', 'Q0.0')),
    ];
    expect(simulate(1, offDelay, 8, { ...tap(0, 500), ...tap(1, 2400, 600) }).passed).toBe(false);
  });

  it('mission 2: timer started by Start instead of the box', () => {
    const wrong = [
      motorLatch(nc('T0.DN')),
      rung([no('I0.0')], out('SET', 'M0.0')),
      rung([no('M0.0')], out('TON', 'T0', { preset: 3000 })),
    ];
    fails(simulate(2, wrong, 12, tap(0, 500)), /it must be 3\.0s/);
  });

  it.each([2500, 10000])('mission 2: %i ms delay', (preset) => {
    fails(simulate(2, delayStop(preset), 20, tap(0, 500)), /it must be 3\.0s/);
  });

  it('mission 3: pusher always ON', () => {
    const run = simulate(3, [...starter(3), rung([], out('OTE', 'Q0.2'))], 20, tap(0, 500));
    fails(run, /fired after 0 box/);
  });

  it('mission 3: counter preset 1', () => {
    const one = starter(3);
    one[1].outputs[0].preset = 1;
    fails(simulate(3, [...one, pushOn('C0.DN')], 20, tap(0, 500)), /fired after 1 box/);
  });

  it('mission 3: counting Start presses instead of boxes', () => {
    const presses = starter(3);
    presses[1].inputChain = [no('I0.0')];
    const script = { ...tap(0, 500), ...tap(0, 1000), ...tap(0, 1500) };
    fails(simulate(3, [...presses, pushOn('C0.DN')], 15, script), /followed a button/);
  });

  it('mission 4: pump worked by hand with a button', () => {
    let pumping = false;
    const run = simulate(4, [starter(4)[0], rung([no('I0.0')], out('OTE', 'Q0.0'))], 25, tap(1, 200, 1500), {
      everyScan: (c) => {
        if (!pumping && c.level() < 0.215) c.press(0, (pumping = true));
        if (pumping && c.level() >= 0.83) c.press(0, false);
      },
    });
    fails(run, /by hand/);
  });

  it('mission 4: no low-level logic, only NC(I0.3)', () => {
    const run = simulate(4, [starter(4)[0], rung([nc('I0.3')], out('OTE', 'Q0.0'))], 60, {
      ...tap(1, 100, 14000),
      ...tap(1, 25000, 15000),
    });
    fails(run, /before the level fell below|between the floats/);
  });

  it('mission 5: no close rung', () => {
    const run = simulate(5, starter(5), 12, { ...openThenClose, 6000: (c) => c.obstacle(true) });
    fails(run, /Now close/);
  });

  it('mission 5: close rung ignores the photo-eye', () => {
    const unsafe = [...starter(5), closeGate()];
    for (const at of [4000, 6000]) {
      fails(simulate(5, unsafe, 12, { ...openThenClose, [at]: (c) => c.obstacle(true) }), /UNSAFE/);
    }
  });

  it('mission 5: photo-eye only blocks starting, not a moving gate', () => {
    const startOnly = [
      ...starter(5),
      rung([any([no('I0.1'), nc('I0.4')], [no('Q0.1')]), nc('I0.3')], out('OTE', 'Q0.1')),
    ];
    fails(simulate(5, startOnly, 12, { ...openThenClose, 6000: (c) => c.obstacle(true) }), /UNSAFE/);
  });

  it('mission 6: missing every second metal crate', () => {
    const half = sorter([
      rung([no('I0.4')], out('CTU', 'C0', { preset: 2 })),
      rung([no('C0.DN'), no('I0.2')], out('TP', 'T0', { preset: 650 }), out('RES', 'C0')),
    ]);
    for (let seed = 1; seed <= 25; seed++) {
      fails(simulate(6, half, 40, tap(0, 500), { random: seededRandom(seed) }), /missed/);
    }
  });

  it('mission 6: pushing every second crate without the metal sensor', () => {
    const everySecond = sorter([
      rung([no('I0.2')], out('CTU', 'C0', { preset: 2 })),
      rung([no('C0.DN')], out('TP', 'T0', { preset: 650 }), out('RES', 'C0')),
    ]);
    for (let seed = 1; seed <= 25; seed++) {
      const run = simulate(6, everySecond, 40, tap(0, 500), { random: seededRandom(seed) });
      fails(run, /missed|Cardboard pushed/);
    }
  });

  it('mission 7: PID rung never energized, level set by hand', () => {
    const idle = [
      ...starter(7),
      rung([no('I0.3'), nc('I0.3')], pid()),
      rung([no('I0.0')], out('OTE', 'Q0.0')),
    ];
    const run = simulate(7, idle, 20, { 500: (c) => c.press(0, true) }, {
      everyScan: (c) => c.level() >= 0.64 && c.press(0, false),
    });
    fails(run, /energized/);
  });

  it.each([62, 68])('mission 7: setpoint %i', (pidSp) => {
    fails(simulate(7, [...starter(7), rung([], pid({ pidSp }))], 40), /SP=65/);
  });

  it('mission 7: a fixed MOVE value overrides the PID', () => {
    const fixed = [...starter(7), rung([], pid()), rung([], out('MOVE', 'QW0', { srcA: '40' }))];
    expect(simulate(7, fixed, 40).passed).toBe(false);
  });

  it('mission 8: E/W green stuck ON forever', () => {
    const stuck = [...starter(8), rung([no('T1.DN')], out('OTE', 'Q0.5'))];
    expect(simulate(8, stuck, 40).passed).toBe(false);
  });

  it('mission 8: lights switched by a push button with idle timers', () => {
    const manual = [
      rung([nc('I0.0')], out('OTE', 'Q0.2')),
      rung([no('I0.0')], out('OTE', 'Q0.5')),
      rung([no('M0.5')], out('TON', 'T0'), out('TON', 'T1')),
    ];
    expect(simulate(8, manual, 6, tap(0, 1000)).passed).toBe(false);
  });

  it('mission 8: missing yellow, and both greens together', () => {
    const noYellow = [...starter(8), ...eastWestTimers(), eastWestLamps()[0]];
    fails(simulate(8, noYellow, 30), /Invalid lights after E\/W green/);
    const both = [...starter(8), rung([], out('OTE', 'Q0.5'))];
    fails(simulate(8, both, 5), /CONFLICT/);
  });

  it('two half programs do not add up when edited during RUN', () => {
    const idle = rung([no('M0.5')], out('TON', 'T0'), out('TON', 'T1'));
    const northSouth = [rung([], out('OTE', 'Q0.2'), out('OTE', 'Q0.3')), idle];
    const eastWest = [rung([], out('OTE', 'Q0.5'), out('OTE', 'Q0.0')), idle];
    expect(simulate(8, northSouth, 4, { 2000: (c) => c.edit(eastWest) }).tel.count).toBe(0);

    // Mission 5: a safe opener plus a separate safe closer
    const run = simulate(5, starter(5), 14, {
      ...openThenClose,
      4000: (c) => c.edit([closeGate(nc('I0.4'))]),
      6000: (c) => c.obstacle(true),
    });
    expect(run.tel.gate).toMatchObject({ openOk: false, photoOk: true });
    expect(run.passed).toBe(false);
  });
});

describe('A fixed program can pass after an earlier mistake', () => {
  it('mission 6: old wrong pushes are forgotten on edit and on RUN', () => {
    const wrong = sorter([rung([no('I0.2')], out('TP', 'T0', { preset: 650 }))]);
    for (let seed = 1; seed <= 10; seed++) {
      const run = simulate(
        6,
        wrong,
        60,
        { ...tap(0, 500), 15000: (c) => c.edit(metalSorter()), 15500: (c) => c.stopAndRun(), ...tap(0, 16000) },
        { random: seededRandom(seed) }
      );
      expect(run.passedAt).toBeGreaterThan(16000);
    }
  });
});

describe('Mission 9 diagnosis', () => {
  const wrongFor = (tel: MissionTelemetry) => MISSION_FAULT_POOL.filter((f) => f !== tel.injectedMissionFault);
  const result = (tel: MissionTelemetry) =>
    evaluateMission(mission(9), new PLCScanEngine().getSnapshot(), tel, starter(9));

  it('always hides a fault, and a new attempt keeps the same one and its penalties', () => {
    const tel = createMissionTelemetry(FAULT_MISSION_ID);
    expect(MISSION_FAULT_POOL).toContain(tel.injectedMissionFault);
    Object.assign(tel, { hintUsed: true, wrongDiagnoses: 2, done: true });
    expect(restartMissionAttempt(tel)).toMatchObject({
      injectedMissionFault: tel.injectedMissionFault,
      hintUsed: true,
      wrongDiagnoses: 2,
      done: false,
    });
  });

  it('does not accept a guess before the PLC has been run', () => {
    const tel = createMissionTelemetry(FAULT_MISSION_ID);
    expect(diagnoseFault(tel, tel.injectedMissionFault!)).toBe('not-inspected');
    expect(result(tel).passed).toBe(false);
    expect(tel.wrongDiagnoses).toBe(0);
    expect(simulate(9, starter(9), 5).tel.clock).toBeGreaterThanOrEqual(MIN_INSPECTION_MS);
  });

  it.each([
    [0, 3],
    [1, 2],
    [2, 1],
    [3, 1],
  ])('%i wrong answers give %i stars', (wrong, stars) => {
    const tel = createMissionTelemetry(FAULT_MISSION_ID);
    tel.clock = MIN_INSPECTION_MS;
    wrongFor(tel)
      .slice(0, wrong)
      .forEach((f) => expect(diagnoseFault(tel, f)).toBe('wrong'));
    expect(diagnoseFault(tel, tel.injectedMissionFault!)).toBe('correct');
    expect(result(tel)).toMatchObject({ passed: true, stars });
  });

  it('mystery faults are ones the current scene can show', () => {
    for (let i = 0; i < 200; i++) {
      expect(pickMysteryFault('conveyor')).not.toBe('Q0_0_CAVITATION');
      expect(['Q0_2_JAM', 'I0_4_MISALIGN']).not.toContain(pickMysteryFault('tank'));
    }
  });
});

describe('Star grading', () => {
  const grade = (over: Partial<MissionTelemetry>, rungCount = 1) => {
    const tel = { ...createMissionTelemetry('mission-1'), done: true, ...over };
    const rungs = Array.from({ length: rungCount }, (_, i) => ({ ...starter(1)[0], id: `r${i}` }));
    return evaluateMission(mission(1), new PLCScanEngine().getSnapshot(), tel, rungs).stars;
  };

  it('takes a star each for using the hint and for too many rungs', () => {
    expect(grade({})).toBe(3);
    expect(grade({ hintUsed: true })).toBe(2);
    expect(grade({}, 3)).toBe(2);
    expect(grade({ hintUsed: true }, 3)).toBe(1);
  });

  it('keeps the awarded stars after the mission is passed', () => {
    expect(grade({ awardedStars: 3, hintUsed: true }, 9)).toBe(3);
  });
});

describe('Rewards', () => {
  it('are given once per pass', () => {
    const tel = { ...createMissionTelemetry('mission-1'), done: true };
    expect(claimReward(tel, 'mission-1', 3)).toBe(true);
    expect(claimReward(tel, 'mission-1', 3)).toBe(false);
    expect(tel.awardedStars).toBe(3);
  });

  it('of the next mission are not blocked by a late result of the previous one', () => {
    const tel = createMissionTelemetry('mission-2');
    expect(claimReward(tel, 'mission-1', 3)).toBe(false);
    expect(claimReward(tel, 'mission-2', 3)).toBe(false); // open, but not solved yet
    tel.done = true;
    expect(claimReward(tel, 'mission-2', 2)).toBe(true);
    expect(tel.awardedStars).toBe(2);
  });
});
