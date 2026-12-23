import { describe, expect, it } from 'vitest';
import { exportLadderToArduinoCpp } from '../engine/ArduinoCodeExporter';
import { exportLadderToStructuredText } from '../engine/StructuredTextExporter';
import type { LadderRung } from '../engine/PLCScanEngine';

const sampleRungs: LadderRung[] = [
  {
    id: 'r1',
    comment: 'Rising and falling edge contacts',
    inputChain: [
      { kind: 'element', id: 'e1', type: 'P_TRIG', tag: 'I0.0' },
      { kind: 'element', id: 'e2', type: 'N_TRIG', tag: 'I0.1' },
    ],
    outputs: [
      { id: 'o1', type: 'OTE', target: 'Q0.0' },
      { id: 'o2', type: 'RTO', target: 'T0', preset: 2500 },
    ],
  },
  {
    id: 'r2',
    comment: 'Scale, Limit, and PID',
    inputChain: [],
    outputs: [
      {
        id: 'o3',
        type: 'SCALE',
        target: 'D0',
        srcA: 'IW0',
        scaleInMin: 0,
        scaleInMax: 1000,
        scaleOutMin: 0,
        scaleOutMax: 100,
      },
      { id: 'o4', type: 'LIMIT', target: 'D1', srcA: 'D0', limitMin: 10, limitMax: 90 },
      {
        id: 'o5',
        type: 'PID',
        target: 'QW0',
        srcA: 'D1',
        pidSp: 65,
        pidKp: 3.5,
        pidKi: 0.4,
        pidKd: 0.2,
      },
    ],
  },
  {
    id: 'r3',
    comment: 'Bypassed test rung',
    disabled: true,
    inputChain: [{ kind: 'element', id: 'e3', type: 'NO', tag: 'I0.2' }],
    outputs: [{ id: 'o6', type: 'OTE', target: 'Q0.7' }],
  },
];

describe('Exporters', () => {
  it('generates valid Arduino C++ including N_TRIG, RTO, LIMIT, and bypassed rung comment', () => {
    const code = exportLadderToArduinoCpp(sampleRungs, 'Test Project');
    expect(code).toContain('risingEdge');
    expect(code).toContain('fallingEdge');
    expect(code).toContain('updateRTO');
    expect(code).toContain('scaleClamp');
    expect(code).toContain('constrain((float)(D0), 10.0f, 90.0f)');
    expect(code).toContain('updatePID');
    expect(code).toContain('[BYPASSED]');
    expect(code).not.toContain('Q_7 = rung3_power;');
  });

  it('generates valid IEC 61131-3 Structured Text including F_TRIG, RTO, LIMIT, and bypassed comment', () => {
    const st = exportLadderToStructuredText(sampleRungs, 'Test Project');
    expect(st).toContain('PROGRAM PLCLab_Main');
    expect(st).toContain('R_TRIG_0 : R_TRIG;');
    expect(st).toContain('F_TRIG_0 : F_TRIG;');
    expect(st).toContain('T0 : RTO;');
    expect(st).toContain('LIMIT(10.0, D0, 90.0)');
    expect(st).toContain('PID_0(');
    expect(st).toContain('[BYPASSED]');
    expect(st).toContain('END_PROGRAM');
  });
});
