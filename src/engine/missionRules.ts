import type { MissionTelemetry } from './missionProgress';
import { msg, type Msg } from '../i18n/translations';
import type { LadderNode, LadderRung, PLCSnapshot } from './PLCScanEngine';

/**
 * Pass rules for the challenge missions. Each rule watches the machine scan by
 * scan and only passes a program that behaves correctly, in the right order.
 * All times are PLC time (sum of scan deltas), the same clock the timers use.
 */
export interface MissionRule {
  observe: (o: Observation) => void;
  status: (tel: MissionTelemetry, snap: PLCSnapshot) => Msg;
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

function go(tel: MissionTelemetry, step: number, note: Msg | null = null): void {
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

const withNote = (tel: MissionTelemetry, text: Msg): Msg =>
  tel.note ? msg(`${tel.note.en} ${text.en}`, `${tel.note.hi} ${text.hi}`) : text;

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
          else go(tel, 0, msg('The motor started without Start (I0.0).', 'मोटर बिना Start (I0.0) के चल पड़ी।'));
        }
        break;
      case 2: // Start still pressed
        if (!on) go(tel, 0, stop ? null : msg('The motor is not latched: it stopped by itself.', 'मोटर लैच नहीं हुई: वह अपने आप रुक गई।'));
        else if (!start) go(tel, 3);
        break;
      case 3: // running on the latch
        if (!on) {
          if (stop && held >= 500) go(tel, 4);
          else go(tel, 0, stop ? msg('Let the motor run a moment before Stop.', 'Stop दबाने से पहले मोटर को थोड़ी देर चलने दें।') : msg('The motor is not latched: it stopped by itself.', 'मोटर लैच नहीं हुई: वह अपने आप रुक गई।'));
        } else if (overdue(tel, stop, 150)) {
          go(tel, 0, msg('Stop (I0.1) did not stop the motor.', 'Stop (I0.1) से मोटर नहीं रुकी।'));
        }
        break;
      case 4: // Stop still pressed
        if (on) go(tel, 0, msg('The motor ran again while Stop was pressed.', 'Stop दबा होने पर भी मोटर फिर चल पड़ी।'));
        else if (!stop) go(tel, 5);
        break;
      case 5: // must stay off after Stop is released
        if (on) go(tel, start || byHand(tel, 0) ? 2 : 0, start ? null : msg('The motor restarted by itself after Stop.', 'Stop के बाद मोटर अपने आप फिर चल पड़ी।'));
        else if (held >= 1000) tel.done = true;
        break;
    }
  },
  status: (tel, snap) => {
    if (tel.done) return msg('Latch and Stop verified!', 'लैच और Stop दोनों सही हैं!');
    if (tel.step >= 4) return msg('Stopped! Release I0.1: the motor must stay OFF.', 'रुक गई! अब I0.1 छोड़ें: मोटर बंद ही रहनी चाहिए।');
    if (tel.step === 3) return msg('Latch works! Now press I0.1 (Stop) to verify shutdown.', 'लैच काम कर रहा है! अब I0.1 (Stop) दबाकर देखें कि मोटर रुकती है।');
    if (tel.step === 2) return msg('Motor is ON. Release I0.0 to test the seal-in.', 'मोटर चालू है। लैच जाँचने के लिए I0.0 छोड़ें।');
    if (snap.outputs[0]) return withNote(tel, msg('The motor must stay OFF until I0.0 is pressed.', 'I0.0 दबाने तक मोटर बंद रहनी चाहिए।'));
    return withNote(tel, msg('Press RUN, build the seal-in branch, and tap I0.0.', 'लैच वाली ब्रांच बनाएँ, RUN दबाएँ और I0.0 दबाकर छोड़ें।'));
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
          } else go(tel, 0, msg('The motor started without Start (I0.0).', 'मोटर बिना Start (I0.0) के चल पड़ी।'));
        }
        break;
      case 2: {
        if (on) {
          if (box && tel.mark < 0) tel.mark = tel.clock;
          break;
        }
        const seconds = (tel.clock - tel.mark) / 1000;
        if (stop || byHand(tel, 1)) go(tel, 0, msg('You stopped it with I0.1; the timer must do it.', 'आपने इसे I0.1 से रोका; इसे टाइमर से रुकना चाहिए।'));
        else if (start || byHand(tel, 0)) go(tel, 0, msg('The motor is not latched.', 'मोटर लैच नहीं हुई।'));
        else if (tel.mark < 0) go(tel, 0, msg('The motor stopped before a box reached I0.2.', 'बॉक्स के I0.2 तक पहुँचने से पहले ही मोटर रुक गई।'));
        else if (seconds < 2.8 || seconds > 3.4) {
          go(tel, 0, msg(`It stopped ${seconds.toFixed(1)}s after the box; it must be 3.0s.`, `मोटर बॉक्स आने के ${seconds.toFixed(1)}s बाद रुकी; इसे 3.0s पर रुकना चाहिए।`));
        } else if (!programReads(rungs, 'I0.2')) go(tel, 0, msg('The delay must be triggered by I0.2.', 'देरी की शुरुआत I0.2 से होनी चाहिए।'));
        else go(tel, 3);
        break;
      }
      case 3:
        if (on) go(tel, 0, msg('The motor restarted by itself.', 'मोटर अपने आप फिर चल पड़ी।'));
        else if (tel.clock - tel.since >= 500) tel.done = true;
        break;
    }
  },
  status: (tel) => {
    if (tel.done) return msg('3s delay stop achieved cleanly!', 'मोटर ठीक 3 सेकंड बाद रुकी!');
    if (tel.step === 3) return msg('Stopped on time! Checking that it stays OFF...', 'सही समय पर रुकी! देख रहे हैं कि बंद ही रहती है...');
    if (tel.step === 2) {
      return tel.mark < 0
        ? msg('Conveyor running. Waiting for a box at I0.2.', 'कन्वेयर चल रहा है। I0.2 पर बॉक्स का इंतज़ार है।')
        : msg(`Box detected ${((tel.clock - tel.mark) / 1000).toFixed(1)}s ago. Q0.0 must stop at 3.0s.`, `बॉक्स ${((tel.clock - tel.mark) / 1000).toFixed(1)}s पहले आया। Q0.0 को 3.0s पर रुकना चाहिए।`);
    }
    return withNote(tel, msg('Reset, press RUN, start the conveyor (I0.0) and let a box trigger I0.2.', 'Reset करें, RUN दबाएँ, कन्वेयर चलाएँ (I0.0) और बॉक्स को I0.2 तक पहुँचने दें।'));
  },
};

// Mission 3: the pusher fires after exactly three boxes.
const batchCount: MissionRule = {
  observe: ({ tel, snap, rungs }) => {
    const box = snap.inputs[2];
    const push = snap.outputs[2];
    if (box && !tel.sensorWasOn) tel.count += 1;
    if (push && !tel.outputWasOn) {
      if (byHand(tel)) tel.note = msg('The pusher followed a button; it must follow the box count.', 'पुशर बटन से चला; इसे बॉक्स की गिनती से चलना चाहिए।');
      else if (tel.count !== 3) tel.note = msg(`The pusher fired after ${tel.count} box(es), not 3.`, `पुशर 3 की जगह ${tel.count} बॉक्स के बाद चला।`);
      else if (!programHas(rungs, 'CTU') || !programReads(rungs, 'I0.2')) {
        tel.note = msg('Count the boxes at I0.2 with a CTU.', 'I0.2 पर बॉक्स CTU से गिनें।');
      } else tel.done = true;
      tel.count = 0;
    }
    tel.sensorWasOn = box;
    tel.outputWasOn = push;
  },
  status: (tel) =>
    tel.done
      ? msg('3 boxes counted & diverter fired!', '3 बॉक्स गिने गए और पुशर चला!')
      : withNote(tel, msg(`Boxes at I0.2: ${tel.count} / 3. Fire Q0.2 right after the 3rd box (Reset + RUN to start over).`, `I0.2 पर बॉक्स: ${tel.count} / 3. तीसरे बॉक्स के तुरंत बाद Q0.2 चलाएँ (दोबारा शुरू करने के लिए Reset + RUN)।`)),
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
          if (aboveLow) go(tel, 0, msg('The pump started before the level fell below the Low Float.', 'पानी निचले फ़्लोट से नीचे जाने से पहले ही पंप चल पड़ा।'));
          else if (pumpedByHand(tel)) go(tel, 0, msg('The pump was started by hand.', 'पंप हाथ से चलाया गया।'));
          else go(tel, 2);
        } else if (overdue(tel, !aboveLow, REACTION_MS)) {
          go(tel, 0, msg('The pump did not start below the Low Float.', 'पानी निचले फ़्लोट से नीचे जाने पर भी पंप नहीं चला।'));
        }
        break;
      case 2: // filling, pump must hold until the high float
        if (!pump) {
          if (!high) go(tel, 0, msg('The pump stopped before the High Float.', 'ऊपरी फ़्लोट तक पहुँचने से पहले ही पंप रुक गया।'));
          else if (pumpedByHand(tel)) go(tel, 0, msg('The pump was stopped by hand.', 'पंप हाथ से रोका गया।'));
          else tel.done = true;
        } else if (overdue(tel, high, REACTION_MS)) {
          go(tel, 0, msg('The pump kept running at the High Float.', 'ऊपरी फ़्लोट पर भी पंप चलता रहा।'));
        }
        break;
    }
  },
  status: (tel) => {
    if (tel.done) return msg('Tank auto-fill & high-stop verified!', 'टैंक का अपने आप भरना और ऊपर रुकना सही है!');
    if (tel.step === 2) return msg('Pump filling! Waiting for High Float (I0.3) to stop the pump.', 'पंप भर रहा है! ऊपरी फ़्लोट (I0.3) पर इसे रुकना चाहिए।');
    if (tel.step === 1) return withNote(tel, msg('Hold I0.1 to drain below the Low Float (I0.2).', 'पानी को निचले फ़्लोट (I0.2) से नीचे लाने के लिए I0.1 दबाए रखें।'));
    return withNote(tel, msg('The pump must be OFF while the level is between the floats. Let it fill, then drain with I0.1.', 'पानी दोनों फ़्लोट के बीच हो तो पंप बंद होना चाहिए। टैंक भरने दें, फिर I0.1 से खाली करें।'));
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
      tel.fault = msg('UNSAFE! Q0.1 kept closing while the Photo-Eye (I0.4) saw an obstacle.', 'असुरक्षित! फ़ोटो-आई (I0.4) के सामने रुकावट थी, फिर भी Q0.1 गेट बंद करता रहा।');
    } else if (gate.bothMs > 200) {
      tel.fault = msg('UNSAFE! Open (Q0.0) and Close (Q0.1) were ON together.', 'असुरक्षित! Open (Q0.0) और Close (Q0.1) एक साथ चालू थे।');
    }
    if (tel.fault) return;

    // Opening: Q0.0 must drive to the limit and switch itself off there
    if (opening && !openLimit) gate.wasOpening = true;
    if (gate.wasOpening && !opening) {
      if (openLimit && !byHand(tel)) gate.openOk = true;
      gate.wasOpening = false;
    }
    if (overdue(tel, gate.wasOpening && opening && openLimit, 500)) {
      tel.note = msg('Q0.0 is still ON at the Opened Limit (I0.2).', 'गेट पूरा खुलने (I0.2) पर भी Q0.0 चालू है।');
    } else if (gate.openOk) tel.note = null;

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
    if (tel.done) return msg('Gate limits & Photo-Eye safety verified!', 'गेट की लिमिट और फ़ोटो-आई सुरक्षा सही हैं!');
    const { openOk, photoOk } = tel.gate;
    if (!openOk) {
      return withNote(tel, msg(`Open the gate (I0.0): Q0.0 must stop by itself at I0.2.${photoOk ? ' Photo-Eye OK.' : ''}`, `गेट खोलें (I0.0): Q0.0 को I0.2 पर अपने आप रुकना चाहिए।${photoOk ? ' फ़ोटो-आई सही है।' : ''}`));
    }
    return msg('Opening OK! Now close (I0.1) and click the orange crate while the gate is moving.', 'खुलना सही है! अब गेट बंद करें (I0.1) और चलते गेट के दौरान नारंगी क्रेट पर क्लिक करें।');
  },
};

// Mission 6: every metal crate pushed, every cardboard box passed.
const metalSort: MissionRule = {
  observe: ({ tel, snap, rungs }) => {
    const push = snap.outputs[2];
    if (push && !tel.outputWasOn && byHand(tel)) {
      tel.fault = msg('The pusher followed a button; it must follow the sensors.', 'पुशर बटन से चला; इसे सेंसर से चलना चाहिए।');
    }
    tel.outputWasOn = push;
    const { metalPushed, cardboardPushed, metalPassed, cardboardPassed } = tel.sort;
    if (cardboardPushed > 0) tel.fault = msg(`Cardboard pushed (${cardboardPushed})! Only fire Q0.2 for crates seen by I0.4.`, `गत्ते का बॉक्स धकेल दिया (${cardboardPushed})! Q0.2 सिर्फ़ उन क्रेट पर चलाएँ जिन्हें I0.4 पहचाने।`);
    else if (metalPassed > 0) tel.fault = msg(`Metal crate missed (${metalPassed})! Every metal crate must be pushed.`, `धातु का क्रेट छूट गया (${metalPassed})! हर धातु वाला क्रेट धकेलना है।`);
    if (tel.fault) return;
    if (metalPushed >= 2 && cardboardPassed >= 2) {
      if (programReads(rungs, 'I0.4')) tel.done = true;
      else tel.note = msg('Use the Inductive Metal Sensor (I0.4).', 'धातु वाला सेंसर (I0.4) इस्तेमाल करें।');
    }
  },
  status: (tel) =>
    tel.done
      ? msg(`Perfect sort! Metal: ${tel.sort.metalPushed} pushed, Cardboard: ${tel.sort.cardboardPassed} passed.`, `छँटाई सही है! धातु: ${tel.sort.metalPushed} धकेले, गत्ता: ${tel.sort.cardboardPassed} आगे गए।`)
      : withNote(tel, msg(`Metal sorted: ${tel.sort.metalPushed}/2 • Cardboard passed: ${tel.sort.cardboardPassed}/2`, `धातु छाँटे: ${tel.sort.metalPushed}/2 • गत्ता आगे गया: ${tel.sort.cardboardPassed}/2`)),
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

    tel.note = null;
    if (!pid || !programHas(rungs, 'SCALE')) {
      tel.note = msg('Use SCALE (→D0) and a PID (→QW0) whose rung is energized.', 'SCALE (→D0) और PID (→QW0) लगाएँ, और PID वाली Rung में पावर होनी चाहिए।');
    } else if (Math.abs((pid.pidSpTag ? register(pid.pidSpTag) ?? 0 : pid.pidSp ?? 65) - 65) > 0.01) {
      tel.note = msg('Set the PID setpoint to SP=65.', 'PID का सेटपॉइंट SP=65 रखें।');
    } else if (Math.abs((register(pid.srcA ?? 'D0') ?? -100) - level) > 3) {
      tel.note = msg('The PID input (PV) must be the tank level in %, scaled from IW0.', 'PID का इनपुट (PV) IW0 से स्केल किया हुआ टैंक लेवल (%) होना चाहिए।');
    } else if (
      snap.outputs[0] ||
      Math.abs((snap.pidStates[pid.id]?.output ?? -100) - snap.analogOutputs[0]) > 0.5
    ) {
      tel.note = msg('Only the PID may drive the pump (keep Q0.0 OFF).', 'पंप सिर्फ़ PID से चलना चाहिए (Q0.0 बंद रखें)।');
    }
    const inBand = Math.abs(level - 65) <= 4 && snap.analogOutputs[0] > 0;
    tel.stableMs = !tel.note && inBand ? tel.stableMs + dt : 0;
    if (tel.stableMs >= 6000) tel.done = true;
  },
  status: (tel, snap) => {
    const level = ((snap.analogInputs[0] ?? 0) / 10).toFixed(1);
    const stable = (tel.stableMs / 1000).toFixed(1);
    return tel.done
      ? msg(`PID locked at ${level}% for ${stable}s!`, `PID ने लेवल ${level}% पर ${stable}s तक बनाए रखा!`)
      : withNote(tel, msg(`Level: ${level}% (target 61–69%) • Stable: ${stable}s / 6.0s`, `लेवल: ${level}% (लक्ष्य 61–69%) • स्थिर: ${stable}s / 6.0s`));
  },
};

const PHASE_NAMES = [
  msg('N/S green', 'N/S हरी'),
  msg('N/S yellow', 'N/S पीली'),
  msg('E/W green', 'E/W हरी'),
  msg('E/W yellow', 'E/W पीली'),
];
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
          ? msg('CONFLICT! NS Green (Q0.2) & EW Green (Q0.5) were ON together!', 'टकराव! N/S हरी (Q0.2) और E/W हरी (Q0.5) बत्ती एक साथ जली!')
          : msg(
              `Invalid lights after ${PHASE_NAMES[tel.phase]?.en ?? 'RUN'}: ${lit.join(' + ') || 'all OFF'}. Each road needs exactly one lamp, and one road must be red.`,
              `${PHASE_NAMES[tel.phase]?.hi ?? 'RUN'} के बाद गलत बत्तियाँ: ${lit.join(' + ') || 'सब बंद'}। हर सड़क पर ठीक एक बत्ती जले, और एक सड़क लाल रहे।`
            );
      return;
    }
    if (phase < 0 || phase === tel.phase) return;
    if (tel.phase >= 0) {
      if (phase !== (tel.phase + 1) % 4) {
        const [from, to] = [PHASE_NAMES[tel.phase], PHASE_NAMES[phase]];
        tel.fault = msg(`Wrong order: ${from.en} → ${to.en}.`, `गलत क्रम: ${from.hi} → ${to.hi}।`);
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
      ? msg('Full N/S → E/W → N/S cycle verified with zero conflicts!', 'पूरा N/S → E/W → N/S चक्र बिना टकराव के चला!')
      : msg(
          `Phase: ${PHASE_NAMES[tel.phase]?.en ?? 'waiting'} • Safe changes: ${Math.min(tel.count, 4)}/4`,
          `चरण: ${PHASE_NAMES[tel.phase]?.hi ?? 'इंतज़ार'} • सुरक्षित बदलाव: ${Math.min(tel.count, 4)}/4`
        ),
};

// Mission 9: solved from the diagnosis buttons (see diagnoseFault).
const faultLab: MissionRule = {
  observe: () => undefined,
  status: (tel) => {
    if (tel.done) return msg('Fault accurately diagnosed and cleared!', 'फ़ॉल्ट सही पहचाना गया और ठीक हो गया!');
    return tel.clock > 0
      ? msg('Hidden fault active! Inspect Timing Scope & Force Debug, then choose the fault.', 'छिपा हुआ फ़ॉल्ट सक्रिय है! टाइमिंग स्कोप और Force Debug से जाँचें, फिर फ़ॉल्ट चुनें।')
      : msg('Press RUN to begin inspecting live signals.', 'लाइव सिग्नल जाँचने के लिए RUN दबाएँ।');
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
