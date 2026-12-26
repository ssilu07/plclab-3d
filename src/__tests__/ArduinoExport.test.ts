import { describe, expect, it } from 'vitest';
import { CHALLENGE_MISSIONS, DEMO_PROJECTS } from '../data/PLCProjects';
import { exportLadderToArduinoCpp } from '../engine/ArduinoCodeExporter';
import type { ConditionElement, LadderRung, OutputInstruction } from '../engine/PLCScanEngine';

const rung = (inputChain: ConditionElement[], outputs: OutputInstruction[]): LadderRung => ({
  id: 'r',
  comment: '',
  inputChain,
  outputs,
});
const exportRungs = (rungs: LadderRung[]) => exportLadderToArduinoCpp(rungs, 'Test');

/** `3f` or `0.5.0f`, but not `1e-5f`. */
const INVALID_FLOAT = /(?<![\w.]|e-)\d+f\b|\d+\.\d+\.\d+f/;

function pinNumbers(code: string): number[] {
  return [...code.matchAll(/const uint8_t PIN_\w+ = (A?)(\d+);/g)].map(
    ([, analog, n]) => Number(n) + (analog ? 14 : 0)
  );
}

const programs = [
  ...DEMO_PROJECTS.map((d) => ({ id: d.id, rungs: d.rungs })),
  ...CHALLENGE_MISSIONS.map((m) => ({ id: m.id, rungs: m.starterRungs })),
];

describe('Arduino export', () => {
  it.each(programs)('$id has valid float literals and no shared pins', ({ rungs }) => {
    const code = exportRungs(rungs);
    expect(code).not.toMatch(INVALID_FLOAT);
    const pins = pinNumbers(code);
    expect(new Set(pins).size).toBe(pins.length);
  });

  it('writes whole and fractional parameters as valid C++ floats', () => {
    const code = exportRungs([
      rung([], [
        { id: 'p', type: 'PID', target: 'QW0', srcA: 'D0', pidKp: 3, pidKi: 0.4, pidKd: 0, pidOutMax: 99.5 },
        { id: 'l', type: 'LIMIT', target: 'D1', srcA: 'D0', limitMin: 0.5, limitMax: 10 },
        { id: 's', type: 'SCALE', target: 'D2', srcA: 'IW0', scaleOutMin: -2.5, scaleOutMax: 7 },
      ]),
    ]);
    expect(code).toContain('3.0f, 0.4f, 0.0f, 0.0f, 99.5f, dt)');
    expect(code).toContain('constrain((float)(D0), 0.5f, 10.0f)');
    expect(code).toContain('0.0f, 1000.0f, -2.5f, 7.0f)');
    expect(code).not.toMatch(INVALID_FLOAT);
  });

  it('keeps analog inputs off the pins used by Q0.4 and Q0.5', () => {
    const code = exportRungs([
      rung([], [
        { id: 'a', type: 'OTE', target: 'Q0.4' },
        { id: 'b', type: 'OTE', target: 'Q0.5' },
        { id: 'c', type: 'MOVE', target: 'D0', srcA: 'IW0' },
        { id: 'd', type: 'MOVE', target: 'D1', srcA: 'IW1' },
      ]),
    ]);
    expect(code).toContain('PIN_Q_4 = 14;');
    expect(code).toContain('PIN_Q_5 = 15;');
    expect(code).toContain('PIN_IW0 = A4;');
    expect(code).toContain('PIN_IW1 = A5;');
    expect(code).toContain('IW0 = (analogRead(PIN_IW0)');
  });

  it('drives QW0 and QW1 on PWM pins the program does not use', () => {
    const code = exportRungs([
      rung([{ kind: 'element', id: 'i', type: 'NO', tag: 'I0.7' }], [
        { id: 'a', type: 'MOVE', target: 'QW0', srcA: '50' },
        { id: 'b', type: 'MOVE', target: 'QW1', srcA: '25' },
      ]),
    ]);
    // Pin 9 belongs to I0.7, so the outputs take the next free PWM pins
    expect(code).toContain('PIN_I_7 = 9;');
    expect(code).toContain('PIN_QW0 = 6;');
    expect(code).toContain('PIN_QW1 = 5;');
    expect(code).toContain('analogWrite(PIN_QW0, (int)(constrain(QW0, 0.0f, 100.0f)');
    expect(code).toContain('analogWrite(PIN_QW1, (int)(constrain(QW1, 0.0f, 100.0f)');
    expect(code).not.toMatch(/PIN_I_[34]\b/);
  });

  it('warns instead of sharing a pin when the board is full', () => {
    const contacts = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (i) => ({ kind: 'element', id: `i${i}`, type: 'NO', tag: `I0.${i}` }) as ConditionElement
    );
    const code = exportRungs([
      rung(contacts, [
        { id: 'a', type: 'OTE', target: 'Q0.0' },
        { id: 'b', type: 'OTE', target: 'Q0.1' },
        { id: 'c', type: 'MOVE', target: 'QW0', srcA: '50' },
      ]),
    ]);
    expect(code).toContain('#warning "No free pin for QW0');
    expect(code).not.toContain('PIN_QW0');
  });

  it('evaluates edge contacts on every scan, before any short-circuit', () => {
    const code = exportRungs([
      rung(
        [
          { kind: 'element', id: 'a', type: 'NO', tag: 'I0.0' },
          { kind: 'element', id: 'b', type: 'P_TRIG', tag: 'I0.1' },
          { kind: 'element', id: 'c', type: 'N_TRIG', tag: 'I0.2' },
        ],
        [{ id: 'o', type: 'OTE', target: 'Q0.0' }]
      ),
    ]);
    const edge = code.indexOf('bool edge_0 = risingEdge(I_1, prevEdge[0]);');
    const power = code.indexOf('bool rung1_power = I_0 && edge_0 && edge_1;');
    expect(edge).toBeGreaterThan(-1);
    expect(power).toBeGreaterThan(edge);
    expect(code).toContain('bool edge_1 = fallingEdge(I_2, prevEdge[1]);');
  });

  it('declares timers and counters that are only read', () => {
    const code = exportRungs([
      rung(
        [
          { kind: 'element', id: 'a', type: 'NO', tag: 'T5.DN' },
          { kind: 'element', id: 'b', type: 'CMP', tag: 'I0.0', cmpLeft: 'C3.CV', cmpOp: '>=', cmpRight: 1 },
        ],
        [{ id: 'o', type: 'OTE', target: 'Q0.0' }]
      ),
    ]);
    expect(code).toContain('bool T5_DN = false');
    expect(code).toContain('C3_CV = 0;');
  });
});
