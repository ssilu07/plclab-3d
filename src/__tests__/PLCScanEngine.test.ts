import { describe, expect, it } from 'vitest';
import { PLCScanEngine, type LadderRung } from '../engine/PLCScanEngine';
import { buildCrossReference, detectCoilConflicts } from '../engine/ladderDiagnostics';

describe('PLCScanEngine', () => {
  it('reads a tap that is shorter than one scan exactly once', () => {
    const engine = new PLCScanEngine([
      {
        id: 'r1',
        inputChain: [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' }],
        outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
      },
    ]);
    const tap = () => {
      engine.setManualInput(0, true);
      engine.setManualInput(0, false);
    };
    engine.setRunning(true);
    tap();
    expect(engine.step(25).outputs[0]).toBe(true);
    expect(engine.step(25).outputs[0]).toBe(false);

    // A normal press ends with its release, not one scan later
    engine.setManualInput(0, true);
    expect(engine.step(25).outputs[0]).toBe(true);
    expect(engine.step(25).outputs[0]).toBe(true);
    engine.setManualInput(0, false);
    expect(engine.step(25).outputs[0]).toBe(false);

    // Nothing stays pressed when the PLC stops before reading the tap
    tap();
    engine.setRunning(false);
    expect(engine.getSnapshot().manualInputs[0]).toBe(false);
    tap();
    engine.setRunning(true);
    expect(engine.step(25).outputs[0]).toBe(false);
  });

  it('executes a classic Start/Stop seal-in latch', () => {
    const rungs: LadderRung[] = [
      {
        id: 'r1',
        inputChain: [
          {
            kind: 'branch',
            id: 'b1',
            branches: [
              [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' }],
              [{ kind: 'element', id: 'e2', type: 'NO', tag: 'Q0.0' }],
            ],
          },
          { kind: 'element', id: 'e3', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
      },
    ];
    const engine = new PLCScanEngine(rungs);
    engine.setRunning(true);

    // Initially off
    expect(engine.step(25).outputs[0]).toBe(false);

    // Press Start (I0.0)
    engine.setManualInput(0, true);
    expect(engine.step(25).outputs[0]).toBe(true);

    // Release Start — stays latched via Q0.0
    engine.setManualInput(0, false);
    expect(engine.step(25).outputs[0]).toBe(true);

    // Press Stop (I0.1) — breaks seal-in
    engine.setManualInput(1, true);
    expect(engine.step(25).outputs[0]).toBe(false);
  });

  it('triggers P_TRIG on rising edge and N_TRIG on falling edge', () => {
    const rungs: LadderRung[] = [
      {
        id: 'r1',
        inputChain: [{ kind: 'element', id: 'p1', type: 'P_TRIG', tag: 'I0.0' }],
        outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'r2',
        inputChain: [{ kind: 'element', id: 'n1', type: 'N_TRIG', tag: 'I0.0' }],
        outputs: [{ id: 'o2', type: 'OTE', target: 'Q0.1' }],
      },
    ];
    const engine = new PLCScanEngine(rungs);
    engine.setRunning(true);

    engine.setManualInput(0, false);
    let snap = engine.step(25);
    expect(snap.outputs[0]).toBe(false);
    expect(snap.outputs[1]).toBe(false);

    // Rising edge: Q0.0 pulses for 1 scan
    engine.setManualInput(0, true);
    snap = engine.step(25);
    expect(snap.outputs[0]).toBe(true);
    expect(snap.outputs[1]).toBe(false);

    // Held high: both false
    snap = engine.step(25);
    expect(snap.outputs[0]).toBe(false);
    expect(snap.outputs[1]).toBe(false);

    // Falling edge: Q0.1 pulses for 1 scan
    engine.setManualInput(0, false);
    snap = engine.step(25);
    expect(snap.outputs[0]).toBe(false);
    expect(snap.outputs[1]).toBe(true);

    // Remains low: both false
    snap = engine.step(25);
    expect(snap.outputs[0]).toBe(false);
    expect(snap.outputs[1]).toBe(false);
  });

  it('handles TON, TOF, TP, and retentive RTO timers + RES', () => {
    const rungs: LadderRung[] = [
      {
        id: 'r1',
        inputChain: [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' }],
        outputs: [{ id: 'o1', type: 'TON', target: 'T0', preset: 100 }],
      },
      {
        id: 'r2',
        inputChain: [{ kind: 'element', id: 'e2', type: 'NO', tag: 'I0.1' }],
        outputs: [{ id: 'o2', type: 'RTO', target: 'T1', preset: 100 }],
      },
      {
        id: 'r3',
        inputChain: [{ kind: 'element', id: 'e3', type: 'NO', tag: 'I0.2' }],
        outputs: [{ id: 'o3', type: 'RES', target: 'T1' }],
      },
      {
        id: 'r4',
        inputChain: [{ kind: 'element', id: 'e4', type: 'NO', tag: 'I0.3' }],
        outputs: [{ id: 'o4', type: 'TOF', target: 'T2', preset: 100 }],
      },
      {
        id: 'r5',
        inputChain: [{ kind: 'element', id: 'e5', type: 'NO', tag: 'I0.4' }],
        outputs: [{ id: 'o5', type: 'TP', target: 'T3', preset: 100 }],
      },
    ];
    const engine = new PLCScanEngine(rungs);
    engine.setRunning(true);

    // Run RTO for 60ms, then drop I0.1 — ET must be retained!
    engine.setManualInput(0, true);
    engine.setManualInput(1, true);
    engine.setManualInput(3, true);
    engine.setManualInput(4, true);
    let snap = engine.step(60);
    expect(snap.timers.T0.et).toBe(60);
    expect(snap.timers.T0.dn).toBe(false);
    expect(snap.timers.T1.et).toBe(60);
    expect(snap.timers.T2.dn).toBe(true);
    expect(snap.timers.T3.dn).toBe(true);

    // Drop inputs: TON resets, RTO retains 60ms, TOF starts off-delay, TP finishes pulse
    engine.setManualInput(0, false);
    engine.setManualInput(1, false);
    engine.setManualInput(3, false);
    engine.setManualInput(4, false);
    snap = engine.step(50);
    expect(snap.timers.T0.et).toBe(0);
    expect(snap.timers.T1.et).toBe(60);
    expect(snap.timers.T1.dn).toBe(false);
    expect(snap.timers.T2.dn).toBe(true);
    expect(snap.timers.T3.dn).toBe(false);

    // Re-enable RTO for another 50ms -> reaches 100ms DN
    engine.setManualInput(1, true);
    snap = engine.step(50);
    expect(snap.timers.T1.et).toBe(100);
    expect(snap.timers.T1.dn).toBe(true);

    // Reset RTO via RES
    engine.setManualInput(1, false);
    engine.setManualInput(2, true);
    snap = engine.step(25);
    expect(snap.timers.T1.et).toBe(0);
    expect(snap.timers.T1.dn).toBe(false);
  });

  it('handles CTU, CTD, RES, CMP, MOVE, MATH, SCALE, LIMIT, and PID', () => {
    const rungs: LadderRung[] = [
      {
        id: 'r1',
        inputChain: [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' }],
        outputs: [{ id: 'o1', type: 'CTU', target: 'C0', preset: 2 }],
      },
      {
        id: 'r2',
        inputChain: [{ kind: 'element', id: 'e2', type: 'NO', tag: 'I0.1' }],
        outputs: [{ id: 'o2', type: 'CTD', target: 'C0', preset: 2 }],
      },
      {
        id: 'r3',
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
          { id: 'o4', type: 'MOVE', target: 'D1', srcA: 'D0' },
          { id: 'o5', type: 'MATH', target: 'D2', mathOp: 'ADD', srcA: 'D1', srcB: '50' },
          { id: 'o6', type: 'LIMIT', target: 'D3', srcA: 'D2', limitMin: 0, limitMax: 80 },
          {
            id: 'o7',
            type: 'PID',
            target: 'QW0',
            srcA: 'D0',
            pidSp: 70,
            pidKp: 2,
            pidKi: 0.2,
            pidKd: 0,
            pidOutMin: 0,
            pidOutMax: 100,
          },
        ],
      },
      {
        id: 'r4',
        inputChain: [{ kind: 'element', id: 'cmp1', type: 'CMP', tag: 'I0.0', cmpLeft: 'D0', cmpOp: '>=', cmpRight: 40 }],
        outputs: [{ id: 'o8', type: 'OTE', target: 'Q0.0' }],
      },
    ];

    const engine = new PLCScanEngine(rungs);
    engine.setRunning(true);
    engine.setSensorAnalogInputs([500, 0, 0, 0]);

    // Pulse CTU twice
    engine.setManualInput(0, true);
    engine.step(25);
    engine.setManualInput(0, false);
    engine.step(25);
    engine.setManualInput(0, true);
    let snap = engine.step(25);
    expect(snap.counters.C0.cv).toBe(2);
    expect(snap.counters.C0.dn).toBe(true);

    // Check analog/math/limit/PID/CMP results
    expect(snap.dataRegisters[0]).toBeCloseTo(50, 1); // SCALE 500 -> 50
    expect(snap.dataRegisters[1]).toBeCloseTo(50, 1); // MOVE
    expect(snap.dataRegisters[2]).toBeCloseTo(100, 1); // MATH + 50
    expect(snap.dataRegisters[3]).toBeCloseTo(80, 1); // LIMIT clamped to 80
    expect(snap.analogOutputs[0]).toBeGreaterThan(0); // PID driving up toward SP=70
    expect(snap.outputs[0]).toBe(true); // CMP D0 >= 40

    // Pulse CTD once
    engine.setManualInput(1, true);
    snap = engine.step(25);
    expect(snap.counters.C0.cv).toBe(1);
    expect(snap.counters.C0.dn).toBe(false);
  });

  it('supports force overrides, fault injection, disabled rung bypass, and stepOnce()', () => {
    const rungs: LadderRung[] = [
      {
        id: 'r1',
        inputChain: [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.2' }],
        outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'r2',
        disabled: true,
        inputChain: [],
        outputs: [{ id: 'o2', type: 'OTE', target: 'Q0.1' }],
      },
    ];

    const engine = new PLCScanEngine(rungs);
    // Single-step while paused (running === false)
    engine.setSensorInputs([false, false, true, false, false, false, false, false]);
    let snap = engine.stepOnce(25);
    expect(snap.running).toBe(false);
    expect(snap.scanCount).toBe(1);
    expect(snap.outputs[0]).toBe(true);
    expect(snap.outputs[1]).toBe(false); // Disabled rung bypassed

    // Fault I0_2_OPEN forces sensor signal LOW
    engine.setActiveFaults(['I0_2_OPEN']);
    snap = engine.stepOnce(25);
    expect(snap.scanCount).toBe(2);
    expect(snap.inputs[2]).toBe(false);
    expect(snap.outputs[0]).toBe(false);

    // Force ON overrides field fault
    engine.setForceMode(2, 'FORCE_ON');
    snap = engine.stepOnce(25);
    expect(snap.inputs[2]).toBe(true);
    expect(snap.outputs[0]).toBe(true);
  });

  it('detects double-coil conflicts and builds tag cross-reference', () => {
    const rungs: LadderRung[] = [
      {
        id: 'r1',
        inputChain: [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' }],
        outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'r2',
        inputChain: [{ kind: 'element', id: 'e2', type: 'NO', tag: 'I0.1' }],
        outputs: [{ id: 'o2', type: 'OTE', target: 'Q0.0' }],
      },
    ];
    const diag = detectCoilConflicts(rungs);
    expect(diag.conflicts).toHaveLength(1);
    expect(diag.conflicts[0].kind).toBe('DOUBLE_OTE');
    expect(diag.conflicts[0].tag).toBe('Q0.0');

    const xref = buildCrossReference(rungs);
    expect(xref['Q0.0']).toHaveLength(2);
    expect(xref['I0.0'][0].role).toBe('READ');
  });
});
