import type { LadderRung, PLCSnapshot } from '../engine/PLCScanEngine';
import type { FactorySceneId } from '../three/FactoryScenes3D';

export interface PLCProjectPreset {
  id: string;
  title: string;
  subtitle: string;
  sceneId: FactorySceneId;
  rungs: LadderRung[];
  hint?: string;
}

export interface ChallengeTelemetry {
  sawMotorOnWithButtonReleased: boolean;
  sawMotorStoppedByEStop: boolean;
  sawSensorTriggeredWhileRunning: boolean;
  sawTimerDoneStopMotor: boolean;
  sawCounterReachedTargetAndPushed: boolean;
  sawPumpFillOnLow: boolean;
  sawPumpStopOnHigh: boolean;
  sawGateOpenedToLimit: boolean;
  sawGateCloseBlockedByPhotoEye: boolean;
  metalCratesSorted: number;
  cardboardCratesPassed: number;
  cardboardCratesWronglyPushed: number;
  elapsedRunSeconds: number;
  pidStableSeconds: number;
  sawTrafficNsGreen: boolean;
  sawTrafficEwGreen: boolean;
  trafficConflictDetected: boolean;
  injectedMissionFault: string | null;
  diagnosedMissionFaultCorrectly: boolean;
}

export interface PLCChallengeMission {
  id: string;
  number: number;
  title: string;
  sceneId: FactorySceneId;
  goal: string;
  hint: string;
  starterRungs: LadderRung[];
  checkCompleted: (snap: PLCSnapshot, telemetry: ChallengeTelemetry, rungs: LadderRung[]) => {
    passed: boolean;
    stars: 1 | 2 | 3;
    statusText: string;
  };
}

export const INITIAL_TELEMETRY: ChallengeTelemetry = {
  sawMotorOnWithButtonReleased: false,
  sawMotorStoppedByEStop: false,
  sawSensorTriggeredWhileRunning: false,
  sawTimerDoneStopMotor: false,
  sawCounterReachedTargetAndPushed: false,
  sawPumpFillOnLow: false,
  sawPumpStopOnHigh: false,
  sawGateOpenedToLimit: false,
  sawGateCloseBlockedByPhotoEye: false,
  metalCratesSorted: 0,
  cardboardCratesPassed: 0,
  cardboardCratesWronglyPushed: 0,
  elapsedRunSeconds: 0,
  pidStableSeconds: 0,
  sawTrafficNsGreen: false,
  sawTrafficEwGreen: false,
  trafficConflictDetected: false,
  injectedMissionFault: null,
  diagnosedMissionFaultCorrectly: false,
};

export const DEMO_PROJECTS: PLCProjectPreset[] = [
  {
    id: 'demo-latch',
    title: 'Demo 1: Motor Latching (Seal-In)',
    subtitle: 'Classic industrial Start (I0.0) / Stop (I0.1) self-holding circuit',
    sceneId: 'conveyor',
    hint: 'Switch PLC to RUN, then tap I0.0 (Start) on the 3D pedestal or I/O strip. Notice Q0.0 stays latched via the parallel branch!',
    rungs: [
      {
        id: 'r1',
        comment: 'Start/Stop Seal-In Latch for Conveyor Motor & Beacon',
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
        outputs: [
          { id: 'o1', type: 'OTE', target: 'Q0.0' },
          { id: 'o2', type: 'OTE', target: 'Q0.3' },
        ],
      },
    ],
  },
  {
    id: 'demo-counter',
    title: 'Demo 2: Auto Box Counter & Pusher',
    subtitle: 'Count 3 boxes with CTU on IR Sensor (I0.2), then fire Pusher (Q0.2)',
    sceneId: 'conveyor',
    hint: 'Press RUN and tap I0.0 to start the belt. Watch C0 count up to 3 as boxes cross the red laser, firing the pneumatic diverter!',
    rungs: [
      {
        id: 'r1',
        comment: 'Conveyor Run Latch (Start I0.0 / Stop I0.1)',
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
      {
        id: 'r2',
        comment: 'Count boxes passing IR Proximity Sensor I0.2',
        inputChain: [{ kind: 'element', id: 'e4', type: 'NO', tag: 'I0.2' }],
        outputs: [{ id: 'o2', type: 'CTU', target: 'C0', preset: 3 }],
      },
      {
        id: 'r3',
        comment: 'Fire Pneumatic Pusher Q0.2 for 800ms when C0.DN is true',
        inputChain: [{ kind: 'element', id: 'e5', type: 'NO', tag: 'C0.DN' }],
        outputs: [
          { id: 'o3', type: 'OTE', target: 'Q0.2' },
          { id: 'o4', type: 'TON', target: 'T0', preset: 800 },
        ],
      },
      {
        id: 'r4',
        comment: 'Reset Counter C0 once push timer T0 finishes',
        inputChain: [{ kind: 'element', id: 'e6', type: 'NO', tag: 'T0.DN' }],
        outputs: [{ id: 'o5', type: 'RES', target: 'C0' }],
      },
    ],
  },
  {
    id: 'demo-traffic',
    title: 'Demo 3: Traffic Light Sequencer',
    subtitle: 'Cascading TON timers driving NS & EW Red/Yellow/Green phases',
    sceneId: 'traffic',
    hint: 'Press RUN and watch the 4 cascading TON timers cycle N/S and E/W lights while 3D vehicles obey the signals. Toggle I0.1 for All-Red Emergency.',
    rungs: [
      {
        id: 'r1',
        comment: 'Phase 1 Timer: N/S Green (4.0s)',
        inputChain: [
          { kind: 'element', id: 'e1', type: 'NC', tag: 'T3.DN' },
          { kind: 'element', id: 'e2', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o1', type: 'TON', target: 'T0', preset: 4000 }],
      },
      {
        id: 'r2',
        comment: 'Phase 2 Timer: N/S Yellow (1.5s)',
        inputChain: [
          { kind: 'element', id: 'e3', type: 'NO', tag: 'T0.DN' },
          { kind: 'element', id: 'e4', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o2', type: 'TON', target: 'T1', preset: 1500 }],
      },
      {
        id: 'r3',
        comment: 'Phase 3 Timer: E/W Green (4.0s)',
        inputChain: [
          { kind: 'element', id: 'e5', type: 'NO', tag: 'T1.DN' },
          { kind: 'element', id: 'e6', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o3', type: 'TON', target: 'T2', preset: 4000 }],
      },
      {
        id: 'r4',
        comment: 'Phase 4 Timer: E/W Yellow (1.5s)',
        inputChain: [
          { kind: 'element', id: 'e7', type: 'NO', tag: 'T2.DN' },
          { kind: 'element', id: 'e8', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o4', type: 'TON', target: 'T3', preset: 1500 }],
      },
      {
        id: 'r5',
        comment: 'N/S Green Lamp (Q0.2)',
        inputChain: [
          { kind: 'element', id: 'e9', type: 'NC', tag: 'T0.DN' },
          { kind: 'element', id: 'e10', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o5', type: 'OTE', target: 'Q0.2' }],
      },
      {
        id: 'r6',
        comment: 'N/S Yellow Lamp (Q0.1)',
        inputChain: [
          { kind: 'element', id: 'e11', type: 'NO', tag: 'T0.DN' },
          { kind: 'element', id: 'e12', type: 'NC', tag: 'T1.DN' },
          { kind: 'element', id: 'e13', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o6', type: 'OTE', target: 'Q0.1' }],
      },
      {
        id: 'r7',
        comment: 'N/S Red Lamp (Q0.0)',
        inputChain: [
          {
            kind: 'branch',
            id: 'b1',
            branches: [
              [{ kind: 'element', id: 'e14', type: 'NO', tag: 'T1.DN' }],
              [{ kind: 'element', id: 'e15', type: 'NO', tag: 'I0.1' }],
            ],
          },
        ],
        outputs: [{ id: 'o7', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'r8',
        comment: 'E/W Red Lamp (Q0.3)',
        inputChain: [
          {
            kind: 'branch',
            id: 'b2',
            branches: [
              [{ kind: 'element', id: 'e16', type: 'NC', tag: 'T1.DN' }],
              [{ kind: 'element', id: 'e17', type: 'NO', tag: 'I0.1' }],
            ],
          },
        ],
        outputs: [{ id: 'o8', type: 'OTE', target: 'Q0.3' }],
      },
      {
        id: 'r9',
        comment: 'E/W Green Lamp (Q0.5)',
        inputChain: [
          { kind: 'element', id: 'e18', type: 'NO', tag: 'T1.DN' },
          { kind: 'element', id: 'e19', type: 'NC', tag: 'T2.DN' },
          { kind: 'element', id: 'e20', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o9', type: 'OTE', target: 'Q0.5' }],
      },
      {
        id: 'r10',
        comment: 'E/W Yellow Lamp (Q0.4)',
        inputChain: [
          { kind: 'element', id: 'e21', type: 'NO', tag: 'T2.DN' },
          { kind: 'element', id: 'e22', type: 'NC', tag: 'T3.DN' },
          { kind: 'element', id: 'e23', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o10', type: 'OTE', target: 'Q0.4' }],
      },
    ],
  },
  {
    id: 'demo-tank',
    title: 'Demo 4: Auto Water Tank Controller',
    subtitle: 'Maintain level automatically between Low (I0.2) & High (I0.3) floats',
    sceneId: 'tank',
    hint: 'Press RUN and enable Auto Mode (I0.0). Hold I0.1 to drain water below the Low Float (22%) and watch the pump kick in up to 82%!',
    rungs: [
      {
        id: 'r1',
        comment: 'Latch Inlet Pump Q0.0 when Auto Mode ON & Low Float dry',
        inputChain: [
          { kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' },
          { kind: 'element', id: 'e2', type: 'NC', tag: 'I0.2' },
        ],
        outputs: [{ id: 'o1', type: 'SET', target: 'Q0.0' }],
      },
      {
        id: 'r2',
        comment: 'Unlatch Pump Q0.0 when High Float reached or Auto OFF',
        inputChain: [
          {
            kind: 'branch',
            id: 'b1',
            branches: [
              [{ kind: 'element', id: 'e3', type: 'NO', tag: 'I0.3' }],
              [{ kind: 'element', id: 'e4', type: 'NC', tag: 'I0.0' }],
            ],
          },
        ],
        outputs: [{ id: 'o2', type: 'RESET', target: 'Q0.0' }],
      },
      {
        id: 'r3',
        comment: 'Manual Drain Solenoid Valve (I0.1 -> Q0.1)',
        inputChain: [{ kind: 'element', id: 'e5', type: 'NO', tag: 'I0.1' }],
        outputs: [{ id: 'o3', type: 'OTE', target: 'Q0.1' }],
      },
      {
        id: 'r4',
        comment: 'Overflow Alarm if High Float active while Pump still energized',
        inputChain: [
          { kind: 'element', id: 'e6', type: 'NO', tag: 'I0.3' },
          { kind: 'element', id: 'e7', type: 'NO', tag: 'Q0.0' },
        ],
        outputs: [{ id: 'o4', type: 'OTE', target: 'Q0.2' }],
      },
    ],
  },
  {
    id: 'demo-gate',
    title: 'Demo 5: Safe Motorized Gate',
    subtitle: 'Open/Close interlocking with Limit Switches & Photo-Eye safety',
    sceneId: 'gate',
    hint: 'Press RUN, tap I0.0 to Open or I0.1 to Close. Click the orange crate in 3D to block the Photo-Eye (I0.4) and watch closing halt!',
    rungs: [
      {
        id: 'r1',
        comment: 'Latch Gate Open Motor Q0.0 until Opened Limit I0.2',
        inputChain: [
          {
            kind: 'branch',
            id: 'b1',
            branches: [
              [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' }],
              [{ kind: 'element', id: 'e2', type: 'NO', tag: 'Q0.0' }],
            ],
          },
          { kind: 'element', id: 'e3', type: 'NC', tag: 'I0.2' },
          { kind: 'element', id: 'e4', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'r2',
        comment: 'Latch Gate Close Motor Q0.1 with Photo-Eye Safety Interlock I0.4',
        inputChain: [
          {
            kind: 'branch',
            id: 'b2',
            branches: [
              [{ kind: 'element', id: 'e5', type: 'NO', tag: 'I0.1' }],
              [{ kind: 'element', id: 'e6', type: 'NO', tag: 'Q0.1' }],
            ],
          },
          { kind: 'element', id: 'e7', type: 'NC', tag: 'I0.3' },
          { kind: 'element', id: 'e8', type: 'NC', tag: 'I0.0' },
          { kind: 'element', id: 'e9', type: 'NC', tag: 'I0.4' },
        ],
        outputs: [{ id: 'o2', type: 'OTE', target: 'Q0.1' }],
      },
      {
        id: 'r3',
        comment: 'Warning Beacon Q0.2 whenever gate is moving',
        inputChain: [
          {
            kind: 'branch',
            id: 'b3',
            branches: [
              [{ kind: 'element', id: 'e10', type: 'NO', tag: 'Q0.0' }],
              [{ kind: 'element', id: 'e11', type: 'NO', tag: 'Q0.1' }],
            ],
          },
        ],
        outputs: [{ id: 'o3', type: 'OTE', target: 'Q0.2' }],
      },
    ],
  },
  {
    id: 'demo-metal-sorter',
    title: 'Demo 6: Metal vs Cardboard Auto-Sorter',
    subtitle: 'Dual-sensor sorting using IR Optical (I0.2) + Inductive Metal Coil (I0.4)',
    sceneId: 'conveyor',
    hint: 'Press RUN and tap I0.0! Metal crates trigger I0.4 (cyan coil) and get pushed down the chute by Q0.2, while cardboard passes straight through.',
    rungs: [
      {
        id: 'r1',
        comment: 'Conveyor Forward Latch (Start I0.0 / Stop I0.1)',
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
      {
        id: 'r2',
        comment: 'Latch Metal Crate Flag M0.0 when Inductive Sensor I0.4 triggers',
        inputChain: [{ kind: 'element', id: 'e4', type: 'P_TRIG', tag: 'I0.4' }],
        outputs: [{ id: 'o2', type: 'SET', target: 'M0.0' }],
      },
      {
        id: 'r3',
        comment: 'When Metal Flag M0.0 reaches IR Sensor I0.2, pulse T0 (650ms) & reset M0.0',
        inputChain: [
          { kind: 'element', id: 'e5', type: 'NO', tag: 'M0.0' },
          { kind: 'element', id: 'e6', type: 'NO', tag: 'I0.2' },
        ],
        outputs: [
          { id: 'o3', type: 'TP', target: 'T0', preset: 650 },
          { id: 'o4', type: 'RESET', target: 'M0.0' },
        ],
      },
      {
        id: 'r4',
        comment: 'Drive Pneumatic Pusher Q0.2 during TP T0 pulse',
        inputChain: [{ kind: 'element', id: 'e7', type: 'NO', tag: 'T0.DN' }],
        outputs: [{ id: 'o5', type: 'OTE', target: 'Q0.2' }],
      },
    ],
  },
  {
    id: 'demo-pid-tank',
    title: 'Demo 7: PID Closed-Loop Tank Level Hold (65%)',
    subtitle: 'SCALE IW0 (0-1000) -> D0 (0-100%) + PID Setpoint 65% -> QW0 VFD Pump',
    sceneId: 'tank',
    hint: 'Press RUN! Watch SCALE convert IW0 to % in D0, and PID smoothly modulate QW0 pump speed to hold 65.0%. Hold I0.1 to disturb & watch PID recover!',
    rungs: [
      {
        id: 'r1',
        comment: 'Scale raw Tank Level IW0 (0..1000) into Process Variable D0 (0..100%)',
        inputChain: [],
        outputs: [
          {
            id: 'o1',
            type: 'SCALE',
            target: 'D0',
            srcA: 'IW0',
            scaleInMin: 0,
            scaleInMax: 1000,
            scaleOutMin: 0,
            scaleOutMax: 100,
          },
        ],
      },
      {
        id: 'r2',
        comment: 'Closed-Loop PID regulating Tank Level D0 at SP=65% via VFD Pump QW0',
        inputChain: [],
        outputs: [
          {
            id: 'o2',
            type: 'PID',
            target: 'QW0',
            srcA: 'D0',
            pidSp: 65,
            pidKp: 3.6,
            pidKi: 0.55,
            pidKd: 0.3,
            pidOutMin: 0,
            pidOutMax: 100,
          },
        ],
      },
      {
        id: 'r3',
        comment: 'Manual Disturbance Drain Valve (Hold I0.1 to test PID recovery)',
        inputChain: [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.1' }],
        outputs: [{ id: 'o3', type: 'OTE', target: 'Q0.1' }],
      },
    ],
  },
];

export const CHALLENGE_MISSIONS: PLCChallengeMission[] = [
  {
    id: 'mission-1',
    number: 1,
    title: 'Seal-In Motor Starter',
    sceneId: 'conveyor',
    goal: 'Wire a self-holding latch so tapping Start (I0.0) keeps Conveyor Forward (Q0.0) running after release, and tapping Stop (I0.1) turns it OFF.',
    hint: 'Add a Branch OR with NO(I0.0) and NO(Q0.0), followed in series by NC(I0.1), driving OTE(Q0.0).',
    starterRungs: [
      {
        id: 'm1-r1',
        comment: 'Mission 1: Build Start/Stop Latch here',
        inputChain: [{ kind: 'element', id: 'm1-e1', type: 'NO', tag: 'I0.0' }],
        outputs: [{ id: 'm1-o1', type: 'OTE', target: 'Q0.0' }],
      },
    ],
    checkCompleted: (snap, tel) => {
      const hasStopContact = tel.sawMotorStoppedByEStop;
      const latched = tel.sawMotorOnWithButtonReleased;
      if (latched && hasStopContact) {
        return { passed: true, stars: 3, statusText: 'Latch verified & E-Stop verified!' };
      }
      if (latched) {
        return { passed: false, stars: 2, statusText: 'Latch works! Now press I0.1 (Stop) to verify shutdown.' };
      }
      return {
        passed: false,
        stars: 1,
        statusText: snap.outputs[0]
          ? 'Motor is ON — release I0.0 to test seal-in!'
          : 'Press RUN, build the seal-in branch, and tap I0.0.',
      };
    },
  },
  {
    id: 'mission-2',
    number: 2,
    title: '3-Second Sensor Delay Stop',
    sceneId: 'conveyor',
    goal: 'Run the conveyor (Q0.0) with I0.0, and automatically stop it 3.0 seconds (TON 3000ms) after a box hits IR Sensor (I0.2)!',
    hint: 'Latch M0.0 when I0.2 trips, feed M0.0 into TON T0 (PT=3000ms), and use NC(T0.DN) in series with the Q0.0 motor rung.',
    starterRungs: [
      {
        id: 'm2-r1',
        comment: 'Rung 1: Conveyor Latch',
        inputChain: [
          {
            kind: 'branch',
            id: 'm2-b1',
            branches: [
              [{ kind: 'element', id: 'm2-e1', type: 'NO', tag: 'I0.0' }],
              [{ kind: 'element', id: 'm2-e2', type: 'NO', tag: 'Q0.0' }],
            ],
          },
          { kind: 'element', id: 'm2-e3', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'm2-o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'm2-r2',
        comment: 'Rung 2: Add 3000ms Timer triggered by I0.2',
        inputChain: [{ kind: 'element', id: 'm2-e4', type: 'NO', tag: 'I0.2' }],
        outputs: [{ id: 'm2-o2', type: 'TON', target: 'T0', preset: 3000 }],
      },
    ],
    checkCompleted: (_snap, tel, rungs) => {
      const has3sTimer = rungs.some((r) =>
        r.outputs.some((o) => o.type === 'TON' && (o.preset ?? 0) >= 2500)
      );
      if (tel.sawSensorTriggeredWhileRunning && tel.sawTimerDoneStopMotor && has3sTimer) {
        return { passed: true, stars: 3, statusText: '3s delay stop achieved cleanly!' };
      }
      if (tel.sawSensorTriggeredWhileRunning) {
        return { passed: false, stars: 2, statusText: 'Box detected! Waiting for 3s timer to stop Q0.0.' };
      }
      return {
        passed: false,
        stars: 1,
        statusText: 'Start conveyor (I0.0) and let a box trigger I0.2.',
      };
    },
  },
  {
    id: 'mission-3',
    number: 3,
    title: 'Batch Box Diverter (Count = 3)',
    sceneId: 'conveyor',
    goal: 'Count 3 boxes passing IR Sensor (I0.2) using CTU (PV=3), then extend the Pneumatic Pusher (Q0.2)!',
    hint: 'Use NO(I0.2) -> CTU C0 (PV=3), and NO(C0.DN) -> OTE(Q0.2).',
    starterRungs: [
      {
        id: 'm3-r1',
        comment: 'Conveyor Run',
        inputChain: [
          {
            kind: 'branch',
            id: 'm3-b1',
            branches: [
              [{ kind: 'element', id: 'm3-e1', type: 'NO', tag: 'I0.0' }],
              [{ kind: 'element', id: 'm3-e2', type: 'NO', tag: 'Q0.0' }],
            ],
          },
          { kind: 'element', id: 'm3-e3', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'm3-o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'm3-r2',
        comment: 'Add CTU Counter & Pusher Q0.2 logic',
        inputChain: [{ kind: 'element', id: 'm3-e4', type: 'NO', tag: 'I0.2' }],
        outputs: [{ id: 'm3-o2', type: 'CTU', target: 'C0', preset: 3 }],
      },
    ],
    checkCompleted: (snap, tel) => {
      if (tel.sawCounterReachedTargetAndPushed) {
        return { passed: true, stars: 3, statusText: '3 boxes counted & diverter fired!' };
      }
      return {
        passed: false,
        stars: 1,
        statusText: `Count: ${snap.counters.C0.cv} / ${snap.counters.C0.pv}. Fire Q0.2 when C0.DN is true.`,
      };
    },
  },
  {
    id: 'mission-4',
    number: 4,
    title: 'Tank Hysteresis Level Control',
    sceneId: 'tank',
    goal: 'Automatically turn Inlet Pump (Q0.0) ON when level drops below Low Float (I0.2=false) and stop it at High Float (I0.3=true).',
    hint: 'Use NC(I0.2) -> SET(Q0.0), and NO(I0.3) -> RESET(Q0.0). Hold I0.1 briefly to drain below 22% to test!',
    starterRungs: [
      {
        id: 'm4-r1',
        comment: 'Drain valve manual control',
        inputChain: [{ kind: 'element', id: 'm4-e1', type: 'NO', tag: 'I0.1' }],
        outputs: [{ id: 'm4-o1', type: 'OTE', target: 'Q0.1' }],
      },
      {
        id: 'm4-r2',
        comment: 'Add Pump SET / RESET rungs',
        inputChain: [{ kind: 'element', id: 'm4-e2', type: 'NC', tag: 'I0.2' }],
        outputs: [{ id: 'm4-o2', type: 'SET', target: 'Q0.0' }],
      },
    ],
    checkCompleted: (_snap, tel) => {
      if (tel.sawPumpFillOnLow && tel.sawPumpStopOnHigh) {
        return { passed: true, stars: 3, statusText: 'Tank auto-fill & high-stop verified!' };
      }
      if (tel.sawPumpFillOnLow) {
        return { passed: false, stars: 2, statusText: 'Pump filling! Waiting for High Float (I0.3) to stop pump.' };
      }
      return {
        passed: false,
        stars: 1,
        statusText: 'Drain below Low Float (I0.2) with I0.1, then let tank fill to High Float (I0.3).',
      };
    },
  },
  {
    id: 'mission-5',
    number: 5,
    title: 'Safe Interlocked Factory Gate',
    sceneId: 'gate',
    goal: 'Open gate (Q0.0) to Opened Limit (I0.2), and close gate (Q0.1) while blocking Q0.1 if Safety Photo-Eye (I0.4) detects an obstacle.',
    hint: 'Include NC(I0.4) in series on the Close Motor (Q0.1) rung, then click the orange 3D crate while closing!',
    starterRungs: [
      {
        id: 'm5-r1',
        comment: 'Open Gate Rung',
        inputChain: [
          {
            kind: 'branch',
            id: 'm5-b1',
            branches: [
              [{ kind: 'element', id: 'm5-e1', type: 'NO', tag: 'I0.0' }],
              [{ kind: 'element', id: 'm5-e2', type: 'NO', tag: 'Q0.0' }],
            ],
          },
          { kind: 'element', id: 'm5-e3', type: 'NC', tag: 'I0.2' },
        ],
        outputs: [{ id: 'm5-o1', type: 'OTE', target: 'Q0.0' }],
      },
    ],
    checkCompleted: (_snap, tel) => {
      if (tel.sawGateOpenedToLimit && tel.sawGateCloseBlockedByPhotoEye) {
        return { passed: true, stars: 3, statusText: 'Gate limits & Photo-Eye safety verified!' };
      }
      if (tel.sawGateOpenedToLimit) {
        return { passed: false, stars: 2, statusText: 'Gate opened! Now close (I0.1) and block Photo-Eye (I0.4).' };
      }
      return {
        passed: false,
        stars: 1,
        statusText: 'Open gate to I0.2, then test Photo-Eye safety interlock while closing.',
      };
    },
  },
  {
    id: 'mission-6',
    number: 6,
    title: 'Sort Only Metal Crates',
    sceneId: 'conveyor',
    goal: 'Use Inductive Metal Sensor (I0.4) and IR Sensor (I0.2) so Pusher (Q0.2) diverts ONLY metallic crates (>=2) while cardboard boxes pass straight through (>=2)!',
    hint: 'Latch M0.0 on P_TRIG(I0.4), then when M0.0 && I0.2 are true, trigger TP T0 (650ms) -> Q0.2 and RESET M0.0.',
    starterRungs: [
      {
        id: 'm6-r1',
        comment: 'Conveyor Run Latch',
        inputChain: [
          {
            kind: 'branch',
            id: 'm6-b1',
            branches: [
              [{ kind: 'element', id: 'm6-e1', type: 'NO', tag: 'I0.0' }],
              [{ kind: 'element', id: 'm6-e2', type: 'NO', tag: 'Q0.0' }],
            ],
          },
          { kind: 'element', id: 'm6-e3', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'm6-o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'm6-r2',
        comment: 'Detect Metal Crate at I0.4',
        inputChain: [{ kind: 'element', id: 'm6-e4', type: 'P_TRIG', tag: 'I0.4' }],
        outputs: [{ id: 'm6-o2', type: 'SET', target: 'M0.0' }],
      },
    ],
    checkCompleted: (_snap, tel) => {
      if (
        tel.metalCratesSorted >= 2 &&
        tel.cardboardCratesPassed >= 2 &&
        tel.cardboardCratesWronglyPushed === 0
      ) {
        return {
          passed: true,
          stars: 3,
          statusText: `Perfect sort! Metal: ${tel.metalCratesSorted} pushed, Cardboard: ${tel.cardboardCratesPassed} passed.`,
        };
      }
      if (tel.cardboardCratesWronglyPushed > 0) {
        return {
          passed: false,
          stars: 1,
          statusText: `Cardboard pushed (${tel.cardboardCratesWronglyPushed})! Only fire Q0.2 when M0.0 (I0.4) is latched.`,
        };
      }
      return {
        passed: false,
        stars: 2,
        statusText: `Metal sorted: ${tel.metalCratesSorted}/2 • Cardboard passed: ${tel.cardboardCratesPassed}/2`,
      };
    },
  },
  {
    id: 'mission-7',
    number: 7,
    title: 'PID Tank Level Hold (65%)',
    sceneId: 'tank',
    goal: 'Use SCALE (IW0 → D0) and PID (SP=65, PV=D0 → QW0) to hold the Tank Level stably at 65% ± 4% for 6 seconds.',
    hint: 'Add an unconditional SCALE rung mapping IW0 [0..1000] to D0 [0..100], and a PID rung with SP=65, PV=D0, Kp=3.6, Ki=0.55, Kd=0.3 targeting QW0.',
    starterRungs: [
      {
        id: 'm7-r1',
        comment: 'Scale raw IW0 (0..1000) into D0 (0..100%)',
        inputChain: [],
        outputs: [
          {
            id: 'm7-o1',
            type: 'SCALE',
            target: 'D0',
            srcA: 'IW0',
            scaleInMin: 0,
            scaleInMax: 1000,
            scaleOutMin: 0,
            scaleOutMax: 100,
          },
        ],
      },
      {
        id: 'm7-r2',
        comment: 'Add PID block targeting QW0 with SP=65 & PV=D0',
        inputChain: [],
        outputs: [
          {
            id: 'm7-o2',
            type: 'PID',
            target: 'QW0',
            srcA: 'D0',
            pidSp: 65,
            pidKp: 3.0,
            pidKi: 0.4,
            pidKd: 0.2,
            pidOutMin: 0,
            pidOutMax: 100,
          },
        ],
      },
    ],
    checkCompleted: (snap, tel, rungs) => {
      const hasScale = rungs.some((r) => !r.disabled && r.outputs.some((o) => o.type === 'SCALE'));
      const hasPid = rungs.some((r) => !r.disabled && r.outputs.some((o) => o.type === 'PID' && o.target === 'QW0'));
      const levelPct = (snap.analogInputs[0] ?? 0) / 10;
      if (hasScale && hasPid && tel.pidStableSeconds >= 6) {
        return {
          passed: true,
          stars: 3,
          statusText: `PID locked at ${levelPct.toFixed(1)}% for ${tel.pidStableSeconds.toFixed(1)}s!`,
        };
      }
      if (!hasScale || !hasPid) {
        return {
          passed: false,
          stars: 1,
          statusText: 'Add enabled SCALE (→D0) and PID (→QW0) blocks, then press RUN.',
        };
      }
      return {
        passed: false,
        stars: tel.pidStableSeconds >= 2 ? 2 : 1,
        statusText: `Level: ${levelPct.toFixed(1)}% (target 61–69%) • Stable: ${tel.pidStableSeconds.toFixed(1)}s / 6.0s`,
      };
    },
  },
  {
    id: 'mission-8',
    number: 8,
    title: 'Smart Traffic Light Sequencer',
    sceneId: 'traffic',
    goal: 'Cycle NS Green (Q0.2) and EW Green (Q0.5) safely using cascading TON timers with ZERO simultaneous NS+EW Green conflict.',
    hint: 'Use TON T0..T3 in sequence so Q0.2 (NS Green) runs while T0 is timing, and Q0.5 (EW Green) runs only after T1.DN and before T2.DN.',
    starterRungs: [
      {
        id: 'm8-r1',
        comment: 'Phase 1 Timer: N/S Green (4.0s)',
        inputChain: [{ kind: 'element', id: 'm8-e1', type: 'NC', tag: 'T3.DN' }],
        outputs: [{ id: 'm8-o1', type: 'TON', target: 'T0', preset: 4000 }],
      },
      {
        id: 'm8-r2',
        comment: 'Phase 2 Timer: N/S Yellow (1.5s)',
        inputChain: [{ kind: 'element', id: 'm8-e2', type: 'NO', tag: 'T0.DN' }],
        outputs: [{ id: 'm8-o2', type: 'TON', target: 'T1', preset: 1500 }],
      },
      {
        id: 'm8-r3',
        comment: 'Phase 3 Timer: E/W Green (4.0s)',
        inputChain: [{ kind: 'element', id: 'm8-e3', type: 'NO', tag: 'T1.DN' }],
        outputs: [{ id: 'm8-o3', type: 'TON', target: 'T2', preset: 4000 }],
      },
      {
        id: 'm8-r4',
        comment: 'Phase 4 Timer: E/W Yellow (1.5s)',
        inputChain: [{ kind: 'element', id: 'm8-e4', type: 'NO', tag: 'T2.DN' }],
        outputs: [{ id: 'm8-o4', type: 'TON', target: 'T3', preset: 1500 }],
      },
      {
        id: 'm8-r5',
        comment: 'N/S Green (Q0.2)',
        inputChain: [{ kind: 'element', id: 'm8-e5', type: 'NC', tag: 'T0.DN' }],
        outputs: [{ id: 'm8-o5', type: 'OTE', target: 'Q0.2' }],
      },
      {
        id: 'm8-r6',
        comment: 'E/W Green (Q0.5)',
        inputChain: [
          { kind: 'element', id: 'm8-e6', type: 'NO', tag: 'T1.DN' },
          { kind: 'element', id: 'm8-e7', type: 'NC', tag: 'T2.DN' },
        ],
        outputs: [{ id: 'm8-o6', type: 'OTE', target: 'Q0.5' }],
      },
    ],
    checkCompleted: (_snap, tel, rungs) => {
      if (tel.trafficConflictDetected) {
        return {
          passed: false,
          stars: 1,
          statusText: 'CONFLICT! NS Green (Q0.2) & EW Green (Q0.5) were ON together!',
        };
      }
      const timerCount = rungs.reduce(
        (acc, r) => acc + (r.disabled ? 0 : r.outputs.filter((o) => o.type === 'TON' || o.type === 'TOF' || o.type === 'TP').length),
        0
      );
      if (tel.sawTrafficNsGreen && tel.sawTrafficEwGreen && timerCount >= 2) {
        return {
          passed: true,
          stars: 3,
          statusText: 'Safe NS & EW green phases verified with zero conflicts!',
        };
      }
      return {
        passed: false,
        stars: tel.sawTrafficNsGreen || tel.sawTrafficEwGreen ? 2 : 1,
        statusText: `NS Green: ${tel.sawTrafficNsGreen ? 'OK' : 'Wait'} • EW Green: ${tel.sawTrafficEwGreen ? 'OK' : 'Wait'} • Conflicts: 0`,
      };
    },
  },
  {
    id: 'mission-9',
    number: 9,
    title: 'Fault Diagnostics Lab',
    sceneId: 'conveyor',
    goal: 'A hidden field fault has been injected! Use the Timing Scope, Force Debug, and live 3D inspection to identify the faulty device and select it below.',
    hint: 'Compare PLC coils (green) vs 3D behavior, and watch I0.1, I0.2, I0.4 traces in the Timing Scope while running the conveyor.',
    starterRungs: [
      {
        id: 'm9-r1',
        comment: 'Conveyor Latch (Start I0.0 / Stop I0.1)',
        inputChain: [
          {
            kind: 'branch',
            id: 'm9-b1',
            branches: [
              [{ kind: 'element', id: 'm9-e1', type: 'NO', tag: 'I0.0' }],
              [{ kind: 'element', id: 'm9-e2', type: 'NO', tag: 'Q0.0' }],
            ],
          },
          { kind: 'element', id: 'm9-e3', type: 'NC', tag: 'I0.1' },
        ],
        outputs: [{ id: 'm9-o1', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'm9-r2',
        comment: 'IR Sensor I0.2 triggers Pusher Q0.2 for testing',
        inputChain: [{ kind: 'element', id: 'm9-e4', type: 'NO', tag: 'I0.2' }],
        outputs: [{ id: 'm9-o2', type: 'OTE', target: 'Q0.2' }],
      },
    ],
    checkCompleted: (_snap, tel) => {
      if (tel.diagnosedMissionFaultCorrectly) {
        return {
          passed: true,
          stars: 3,
          statusText: 'Fault accurately diagnosed and cleared!',
        };
      }
      return {
        passed: false,
        stars: 1,
        statusText: tel.injectedMissionFault
          ? 'Hidden fault active! Inspect Timing Scope & Force Debug, then choose the fault.'
          : 'Press RUN to begin inspecting live signals.',
      };
    },
  },
];

export function buildTagCatalog(
  sceneId: FactorySceneId,
  sceneDescriptors: Record<
    FactorySceneId,
    { inputs: { address: string; label: string }[]; outputs: { address: string; label: string }[] }
  >
) {
  const desc = sceneDescriptors[sceneId];
  const inputMap = new Map(desc.inputs.map((i) => [i.address, i.label]));
  const outputMap = new Map(desc.outputs.map((o) => [o.address, o.label]));

  const groups: {
    group: string;
    items: { address: string; label: string }[];
  }[] = [
    {
      group: 'Digital Inputs (3D Scene & Panel)',
      items: Array.from({ length: 8 }, (_, i) => {
        const addr = `I0.${i}`;
        return { address: addr, label: inputMap.get(addr) || `Spare Input ${i}` };
      }),
    },
    {
      group: 'Digital Outputs (3D Actuators)',
      items: Array.from({ length: 8 }, (_, i) => {
        const addr = `Q0.${i}`;
        return { address: addr, label: outputMap.get(addr) || `Spare Output ${i}` };
      }),
    },
    {
      group: 'Internal Memory Bits',
      items: Array.from({ length: 8 }, (_, i) => ({
        address: `M0.${i}`,
        label: `Auxiliary Relay M0.${i}`,
      })),
    },
    {
      group: 'Timer Done Bits (.DN)',
      items: Array.from({ length: 8 }, (_, i) => ({
        address: `T${i}.DN`,
        label: `Timer T${i} Done`,
      })),
    },
    {
      group: 'Counter Done Bits (.DN)',
      items: Array.from({ length: 8 }, (_, i) => ({
        address: `C${i}.DN`,
        label: `Counter C${i} Done`,
      })),
    },
  ];

  const flatLabels: Record<string, string> = {};
  for (const g of groups) {
    for (const item of g.items) {
      flatLabels[item.address] = item.label;
    }
  }
  return { groups, flatLabels };
}
