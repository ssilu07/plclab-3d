import type { MissionTelemetry } from './missionProgress';
import type { LadderNode, LadderRung, PLCSnapshot } from './PLCScanEngine';

/**
 * Pass rules for the challenge missions. Each rule watches the machine scan by
 * scan and only passes a program that behaves correctly, in the right order.
 * All times are PLC time (sum of scan deltas), the same clock the timers use.
 */
export interface MissionRule {
  observe: (o: Observation) => void;
  status: (tel: MissionTelemetry, snap: PLCSnapshot) => string;
}

export interface Observation {
  tel: MissionTelemetry;
  prev: PLCSnapshot;
  snap: PLCSnapshot;
  rungs: LadderRung[];
  dt: number;
}

/** An output changing this soon after an operator button is treated as hand-operated. */
const HAND_WINDOW_MS = 250;
/** Allowed reaction time of a program to a sensor (lets debounce timers pass). */
const REACTION_MS = 1000;

function readsTag(nodes: LadderNode[], tag: string): boolean {
  return nodes.some((n) =>
    n.kind === 'element'
      ? n.type !== 'CMP' && n.tag === tag
      : n.branches.some((leg) => readsTag(leg, tag))
  );
}

const programReads = (rungs: LadderRung[], tag: string) =>
  rungs.some((r) => !r.disabled && readsTag(r.inputChain, tag));

const programHas = (rungs: LadderRung[], type: string) =>
  rungs.some((r) => !r.disabled && r.outputs.some((o) => o.type === type));

const byHand = (tel: MissionTelemetry, index?: number) =>
  tel.clock - (index === undefined ? Math.max(...tel.manualAt) : tel.manualAt[index]) < HAND_WINDOW_MS;

/** Tank pump check: I0.1 only opens the drain, so pressing it is not hand-pumping. */
const pumpedByHand = (tel: MissionTelemetry) =>
  tel.manualAt.some((at, i) => i !== 1 && tel.clock - at < HAND_WINDOW_MS);

function go(tel: MissionTelemetry, step: number, note = ''): void {
  tel.step = step;
  tel.since = tel.clock;
  tel.mark = -1;
  tel.note = note;
}

/** True once a condition has held continuously for more than `limitMs` (uses tel.mark). */
function overdue(tel: MissionTelemetry, active: boolean, limitMs: number): boolean {
  if (!active) {
    tel.mark = -1;
    return false;
  }
  if (tel.mark < 0) tel.mark = tel.clock;
  return tel.clock - tel.mark > limitMs;
}

const withNote = (tel: MissionTelemetry, text: string) => (tel.note ? `${tel.note} ${text}` : text);

// Mission 1: Start latches the motor, Stop drops it, and it stays off.
const sealIn: MissionRule = {
  observe: ({ tel, snap }) => {
    const [start, stop] = snap.inputs;
    const on = snap.outputs[0];
    const held = tel.clock - tel.since;
    switch (tel.step) {
      case 0: // wait for a genuine rest state
        if (!on && !start && !stop) go(tel, 1, tel.note);
        break;
      case 1:
        if (on) {
          if (start || byHand(tel, 0)) go(tel, 2);
          else go(tel, 0, 'The motor started without Start (I0.0).');
        }
        break;
      case 2: // Start still pressed
        if (!on) go(tel, 0, stop ? '' : 'The motor is not latched: it stopped by itself.');
        else if (!start) go(tel, 3);
        break;
      case 3: // running on the latch
        if (!on) {
          if (stop && held >= 500) go(tel, 4);
          else go(tel, 0, stop ? 'Let the motor run a moment before Stop.' : 'The motor is not latched: it stopped by itself.');
        } else if (overdue(tel, stop, 150)) {
          go(tel, 0, 'Stop (I0.1) did not stop the motor.');
        }
        break;
      case 4: // Stop still pressed
        if (on) go(tel, 0, 'The motor ran again while Stop was pressed.');
        else if (!stop) go(tel, 5);
        break;
      case 5: // must stay off after Stop is released
        if (on) go(tel, start || byHand(tel, 0) ? 2 : 0, start ? '' : 'The motor restarted by itself after Stop.');
        else if (held >= 1000) tel.done = true;
        break;
    }
  },
  status: (tel, snap) => {
    if (tel.done) return 'Latch and Stop verified!';
    if (tel.step >= 4) return 'Stopped! Release I0.1: the motor must stay OFF.';
    if (tel.step === 3) return 'Latch works! Now press I0.1 (Stop) to verify shutdown.';
    if (tel.step === 2) return 'Motor is ON. Release I0.0 to test the seal-in.';
    if (snap.outputs[0]) return withNote(tel, 'The motor must stay OFF until I0.0 is pressed.');
    return withNote(tel, 'Press RUN, build the seal-in branch, and tap I0.0.');
  },
};

// Mission 2: motor stops 3.0 s after the first box reaches I0.2.
const delayStop: MissionRule = {
  observe: ({ tel, snap, rungs }) => {
    const [start, stop, box] = snap.inputs;
    const on = snap.outputs[0];
    switch (tel.step) {
      case 0:
        if (!on && !start) go(tel, 1, tel.note);
        break;
      case 1:
        if (on) {
          if (start || byHand(tel, 0)) {
            go(tel, 2);
            if (box) tel.mark = tel.clock;
          } else go(tel, 0, 'The motor started without Start (I0.0).');
        }
        break;
      case 2: {
        if (on) {
          if (box && tel.mark < 0) tel.mark = tel.clock;
          break;
        }
        const seconds = (tel.clock - tel.mark) / 1000;
        if (stop || byHand(tel, 1)) go(tel, 0, 'You stopped it with I0.1; the timer must do it.');
        else if (start || byHand(tel, 0)) go(tel, 0, 'The motor is not latched.');
        else if (tel.mark < 0) go(tel, 0, 'The motor stopped before a box reached I0.2.');
        else if (seconds < 2.8 || seconds > 3.4) {
          go(tel, 0, `It stopped ${seconds.toFixed(1)}s after the box; it must be 3.0s.`);
        } else if (!programReads(rungs, 'I0.2')) go(tel, 0, 'The delay must be triggered by I0.2.');
        else go(tel, 3);
        break;
      }
      case 3:
        if (on) go(tel, 0, 'The motor restarted by itself.');
        else if (tel.clock - tel.since >= 500) tel.done = true;
        break;
    }
  },
  status: (tel) => {
    if (tel.done) return '3s delay stop achieved cleanly!';
    if (tel.step === 3) return 'Stopped on time! Checking that it stays OFF...';
    if (tel.step === 2) {
      return tel.mark < 0
        ? 'Conveyor running. Waiting for a box at I0.2.'
        : `Box detected ${((tel.clock - tel.mark) / 1000).toFixed(1)}s ago. Q0.0 must stop at 3.0s.`;
    }
    return withNote(tel, 'Reset, press RUN, start the conveyor (I0.0) and let a box trigger I0.2.');
  },
};

// Mission 3: the pusher fires after exactly three boxes.
const batchCount: MissionRule = {
  observe: ({ tel, snap, rungs }) => {
    const box = snap.inputs[2];
    const push = snap.outputs[2];
    if (box && !tel.sensorWasOn) tel.count += 1;
    if (push && !tel.outputWasOn) {
      if (byHand(tel)) tel.note = 'The pusher followed a button; it must follow the box count.';
      else if (tel.count !== 3) tel.note = `The pusher fired after ${tel.count} box(es), not 3.`;
      else if (!programHas(rungs, 'CTU') || !programReads(rungs, 'I0.2')) {
        tel.note = 'Count the boxes at I0.2 with a CTU.';
      } else tel.done = true;
      tel.count = 0;
    }
    tel.sensorWasOn = box;
    tel.outputWasOn = push;
  },
  status: (tel) =>
    tel.done
      ? '3 boxes counted & diverter fired!'
      : withNote(tel, `Boxes at I0.2: ${tel.count} / 3. Fire Q0.2 right after the 3rd box (Reset + RUN to start over).`),
};

// Mission 4: pump off between floats, on at the low float, off at the high float.
const hysteresis: MissionRule = {
  observe: ({ tel, snap }) => {
    const aboveLow = snap.inputs[2];
    const high = snap.inputs[3];
    const pump = snap.outputs[0];
    switch (tel.step) {
      case 0:
        if (aboveLow && !pump) go(tel, 1, tel.note);
        break;
      case 1: // draining, pump must wait for the low float
        if (pump) {
          if (aboveLow) go(tel, 0, 'The pump started before the level fell below the Low Float.');
          else if (pumpedByHand(tel)) go(tel, 0, 'The pump was started by hand.');
          else go(tel, 2);
        } else if (overdue(tel, !aboveLow, REACTION_MS)) {
          go(tel, 0, 'The pump did not start below the Low Float.');
        }
        break;
      case 2: // filling, pump must hold until the high float
        if (!pump) {
          if (!high) go(tel, 0, 'The pump stopped before the High Float.');
          else if (pumpedByHand(tel)) go(tel, 0, 'The pump was stopped by hand.');
          else tel.done = true;
        } else if (overdue(tel, high, REACTION_MS)) {
          go(tel, 0, 'The pump kept running at the High Float.');
        }
        break;
    }
  },
  status: (tel) => {
    if (tel.done) return 'Tank auto-fill & high-stop verified!';
    if (tel.step === 2) return 'Pump filling! Waiting for High Float (I0.3) to stop the pump.';
    if (tel.step === 1) return withNote(tel, 'Hold I0.1 to drain below the Low Float (I0.2).');
    return withNote(tel, 'The pump must be OFF while the level is between the floats. Let it fill, then drain with I0.1.');
  },
};

// Mission 5: stop at the open limit, and never close onto an obstacle.
const safeGate: MissionRule = {
  observe: ({ tel, prev, snap, dt }) => {
    const gate = tel.gate;
    const [, closeButton, openLimit, closedLimit, obstacle] = snap.inputs;
    const [opening, closing] = snap.outputs;

    gate.unsafeMs = closing && obstacle ? gate.unsafeMs + dt : 0;
    gate.bothMs = opening && closing ? gate.bothMs + dt : 0;
    if (gate.unsafeMs > 200) {
      tel.fault = 'UNSAFE! Q0.1 kept closing while the Photo-Eye (I0.4) saw an obstacle.';
    } else if (gate.bothMs > 200) {
      tel.fault = 'UNSAFE! Open (Q0.0) and Close (Q0.1) were ON together.';
    }
    if (tel.fault) return;

    // Opening: Q0.0 must drive to the limit and switch itself off there
    if (opening && !openLimit) gate.wasOpening = true;
    if (gate.wasOpening && !opening) {
      if (openLimit && !byHand(tel)) gate.openOk = true;
      gate.wasOpening = false;
    }
    if (overdue(tel, gate.wasOpening && opening && openLimit, 500)) {
      tel.note = 'Q0.0 is still ON at the Opened Limit (I0.2).';
    } else if (gate.openOk) tel.note = '';

    // Closing: an obstacle appearing mid-travel must stop Q0.1 without help
    const stoppedClosing = prev.outputs[1] && !closing;
    const provenClosing = gate.closingMs >= 300;
    if (stoppedClosing && provenClosing && !closedLimit) {
      if (obstacle && !byHand(tel, 1)) gate.blockedMs = 0;
      else if (!obstacle && byHand(tel, 1)) gate.jog = true;
    }
    if (closing) {
      gate.closingMs += dt;
      gate.blockedMs = -1;
    } else {
      gate.closingMs = 0;
    }
    if (!obstacle) gate.blockedMs = -1;
    else if (gate.blockedMs >= 0) gate.blockedMs += dt;
    // Hold-to-close programs: pressing Close with an obstacle present must do nothing
    gate.refusedMs = gate.jog && obstacle && closeButton && !closing ? gate.refusedMs + dt : 0;
    if (gate.blockedMs >= 500 || gate.refusedMs >= 500) gate.photoOk = true;

    if (gate.openOk && gate.photoOk) tel.done = true;
  },
  status: (tel) => {
    if (tel.done) return 'Gate limits & Photo-Eye safety verified!';
    const { openOk, photoOk } = tel.gate;
    if (!openOk) {
      return withNote(tel, `Open the gate (I0.0): Q0.0 must stop by itself at I0.2.${photoOk ? ' Photo-Eye OK.' : ''}`);
    }
    return 'Opening OK! Now close (I0.1) and click the orange crate while the gate is moving.';
  },
};

// Mission 6: every metal crate pushed, every cardboard box passed.
const metalSort: MissionRule = {
  observe: ({ tel, snap, rungs }) => {
    const push = snap.outputs[2];
    if (push && !tel.outputWasOn && byHand(tel)) {
      tel.fault = 'The pusher followed a button; it must follow the sensors.';
    }
    tel.outputWasOn = push;
    const { metalPushed, cardboardPushed, metalPassed, cardboardPassed } = tel.sort;
    if (cardboardPushed > 0) tel.fault = `Cardboard pushed (${cardboardPushed})! Only fire Q0.2 for crates seen by I0.4.`;
    else if (metalPassed > 0) tel.fault = `Metal crate missed (${metalPassed})! Every metal crate must be pushed.`;
    if (tel.fault) return;
    if (metalPushed >= 2 && cardboardPassed >= 2) {
      if (programReads(rungs, 'I0.4')) tel.done = true;
      else tel.note = 'Use the Inductive Metal Sensor (I0.4).';
    }
  },
  status: (tel) =>
    tel.done
      ? `Perfect sort! Metal: ${tel.sort.metalPushed} pushed, Cardboard: ${tel.sort.cardboardPassed} passed.`
      : withNote(tel, `Metal sorted: ${tel.sort.metalPushed}/2 • Cardboard passed: ${tel.sort.cardboardPassed}/2`),
};

// Mission 7: a live PID with SP=65 holds the level for 6 s without a break.
const pidHold: MissionRule = {
  observe: ({ tel, snap, rungs, dt }) => {
    const level = (snap.analogInputs[0] ?? 0) / 10;
    const register = (tag?: string) =>
      tag && /^D\d+$/.test(tag) ? snap.dataRegisters[Number(tag.slice(1))] : undefined;
    const pid = rungs
      .filter((r) => !r.disabled)
      .flatMap((r) => r.outputs)
      .find((o) => o.type === 'PID' && o.target === 'QW0' && snap.energizedIds.has(o.id));

    tel.note = '';
    if (!pid || !programHas(rungs, 'SCALE')) {
      tel.note = 'Use SCALE (→D0) and a PID (→QW0) whose rung is energized.';
    } else if (Math.abs((pid.pidSpTag ? register(pid.pidSpTag) ?? 0 : pid.pidSp ?? 65) - 65) > 0.01) {
      tel.note = 'Set the PID setpoint to SP=65.';
    } else if (Math.abs((register(pid.srcA ?? 'D0') ?? -100) - level) > 3) {
      tel.note = 'The PID input (PV) must be the tank level in %, scaled from IW0.';
    } else if (
      snap.outputs[0] ||
      Math.abs((snap.pidStates[pid.id]?.output ?? -100) - snap.analogOutputs[0]) > 0.5
    ) {
      tel.note = 'Only the PID may drive the pump (keep Q0.0 OFF).';
    }
    const inBand = Math.abs(level - 65) <= 4 && snap.analogOutputs[0] > 0;
    tel.stableMs = !tel.note && inBand ? tel.stableMs + dt : 0;
    if (tel.stableMs >= 6000) tel.done = true;
  },
  status: (tel, snap) => {
    const level = ((snap.analogInputs[0] ?? 0) / 10).toFixed(1);
    const stable = (tel.stableMs / 1000).toFixed(1);
    return tel.done
      ? `PID locked at ${level}% for ${stable}s!`
      : withNote(tel, `Level: ${level}% (target 61–69%) • Stable: ${stable}s / 6.0s`);
  },
};

const PHASE_NAMES = ['N/S green', 'N/S yellow', 'E/W green', 'E/W yellow'];
/** Lamps Q0.0..Q0.5 (NS red, yellow, green, EW red, yellow, green) in each phase. */
const PHASE_LAMPS = ['001100', '010100', '100001', '100010'];
const ALL_RED = '100100';

// Mission 8: one full, safe N/S -> E/W -> N/S cycle driven by timers.
const trafficCycle: MissionRule = {
  observe: ({ tel, snap, rungs, dt }) => {
    const lamps = snap.outputs.slice(0, 6).map(Number).join('');
    const phase = PHASE_LAMPS.indexOf(lamps);
    // A lamp mismatch of a few scans is only rung order, not a real conflict
    tel.stableMs = phase < 0 && lamps !== ALL_RED ? tel.stableMs + dt : 0;
    if (tel.stableMs > 150) {
      const lit = [0, 1, 2, 3, 4, 5].filter((i) => snap.outputs[i]).map((i) => `Q0.${i}`);
      tel.fault =
        snap.outputs[2] && snap.outputs[5]
          ? 'CONFLICT! NS Green (Q0.2) & EW Green (Q0.5) were ON together!'
          : `Invalid lights after ${PHASE_NAMES[tel.phase] ?? 'RUN'}: ${lit.join(' + ') || 'all OFF'}. Each road needs exactly one lamp, and one road must be red.`;
      return;
    }
    if (phase < 0 || phase === tel.phase) return;
    if (tel.phase >= 0) {
      if (phase !== (tel.phase + 1) % 4) {
        tel.fault = `Wrong order: ${PHASE_NAMES[tel.phase]} → ${PHASE_NAMES[phase]}.`;
        return;
      }
      tel.count = byHand(tel) ? 0 : tel.count + 1;
    }
    tel.phase = phase;
    const timers = rungs.reduce(
      (n, r) => n + (r.disabled ? 0 : r.outputs.filter((o) => ['TON', 'TOF', 'TP', 'RTO'].includes(o.type)).length),
      0
    );
    if (tel.count >= 4 && timers >= 2) tel.done = true;
  },
  status: (tel) =>
    tel.done
      ? 'Full N/S → E/W → N/S cycle verified with zero conflicts!'
      : `Phase: ${PHASE_NAMES[tel.phase] ?? 'waiting'} • Safe changes: ${Math.min(tel.count, 4)}/4`,
};

// Mission 9: solved from the diagnosis buttons (see diagnoseFault).
const faultLab: MissionRule = {
  observe: () => undefined,
  status: (tel) => {
    if (tel.done) return 'Fault accurately diagnosed and cleared!';
    return tel.clock > 0
      ? 'Hidden fault active! Inspect Timing Scope & Force Debug, then choose the fault.'
      : 'Press RUN to begin inspecting live signals.';
  },
};

export const MISSION_RULES: Record<string, MissionRule> = {
  'mission-1': sealIn,
  'mission-2': delayStop,
  'mission-3': batchCount,
  'mission-4': hysteresis,
  'mission-5': safeGate,
  'mission-6': metalSort,
  'mission-7': pidHold,
  'mission-8': trafficCycle,
  'mission-9': faultLab,
};
