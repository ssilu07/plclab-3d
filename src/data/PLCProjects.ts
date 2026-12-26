import type { LadderRung } from '../engine/PLCScanEngine';
import type { FactorySceneId } from '../three/FactoryScenes3D';

export interface PLCProjectPreset {
  id: string;
  title: string;
  subtitle: string;
  sceneId: FactorySceneId;
  rungs: LadderRung[];
  hint?: string;
  hi: { title: string; subtitle: string; hint: string };
}

export interface PLCChallengeMission {
  id: string;
  number: number;
  title: string;
  sceneId: FactorySceneId;
  goal: string;
  hint: string;
  starterRungs: LadderRung[];
  /** Enabled rungs allowed before a star is lost (reference solution + 1). */
  maxRungs?: number;
  hi: { title: string; goal: string; hint: string };
}

export const DEMO_PROJECTS: PLCProjectPreset[] = [
  {
    id: 'demo-latch',
    title: 'Demo 1: Motor Latching (Seal-In)',
    subtitle: 'Classic industrial Start (I0.0) / Stop (I0.1) self-holding circuit',
    sceneId: 'conveyor',
    hint: 'Switch PLC to RUN, then tap I0.0 (Start) on the 3D pedestal or I/O strip. Notice Q0.0 stays latched via the parallel branch!',
    hi: {
      title: 'डेमो 1: मोटर लैचिंग (सील-इन)',
      subtitle: 'Start (I0.0) / Stop (I0.1) वाला खुद को चालू रखने वाला सर्किट',
      hint: 'RUN दबाएँ, फिर 3D पैनल या I/O पट्टी पर I0.0 (Start) दबाएँ। देखें कि पैरेलल ब्रांच की वजह से Q0.0 चालू रहता है!',
    },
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
    hi: {
      title: 'डेमो 2: बॉक्स गिनने वाला काउंटर और पुशर',
      subtitle: 'IR सेंसर (I0.2) पर CTU से 3 बॉक्स गिनें, फिर पुशर (Q0.2) चलाएँ',
      hint: 'RUN दबाएँ और I0.0 से बेल्ट चलाएँ। लाल लेज़र पार करते बॉक्स के साथ C0 को 3 तक गिनते और पुशर को चलते देखें!',
    },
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
    hi: {
      title: 'डेमो 3: ट्रैफ़िक लाइट सीक्वेंसर',
      subtitle: 'एक के बाद एक चलने वाले TON टाइमर से N/S और E/W की लाल/पीली/हरी बत्तियाँ',
      hint: 'RUN दबाएँ और देखें कि 4 TON टाइमर बत्तियाँ कैसे बदलते हैं और गाड़ियाँ सिग्नल मानती हैं। इमरजेंसी ऑल-रेड के लिए I0.1 दबाएँ।',
    },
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
    hi: {
      title: 'डेमो 4: ऑटोमैटिक पानी की टंकी',
      subtitle: 'निचले (I0.2) और ऊपरी (I0.3) फ़्लोट के बीच लेवल अपने आप बनाए रखें',
      hint: 'RUN दबाएँ और ऑटो मोड (I0.0) चालू करें। I0.1 दबाए रखकर पानी निचले फ़्लोट (22%) से नीचे लाएँ और पंप को 82% तक भरते देखें!',
    },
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
    hi: {
      title: 'डेमो 5: सुरक्षित मोटर वाला गेट',
      subtitle: 'लिमिट स्विच और फ़ोटो-आई सुरक्षा के साथ खोलने/बंद करने का इंटरलॉक',
      hint: 'RUN दबाएँ, खोलने के लिए I0.0 और बंद करने के लिए I0.1 दबाएँ। 3D में नारंगी क्रेट पर क्लिक करके फ़ोटो-आई (I0.4) रोकें और गेट को रुकते देखें!',
    },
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
    hi: {
      title: 'डेमो 6: धातु और गत्ता सॉर्टर',
      subtitle: 'IR सेंसर (I0.2) और धातु सेंसर (I0.4) से छँटाई',
      hint: 'RUN दबाएँ और I0.0 दबाएँ! धातु के क्रेट I0.4 को चालू करते हैं और Q0.2 उन्हें ढलान पर धकेलता है, गत्ते के बॉक्स सीधे निकल जाते हैं।',
    },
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
    hi: {
      title: 'डेमो 7: PID से टैंक लेवल 65% पर रखना',
      subtitle: 'SCALE IW0 (0-1000) → D0 (0-100%) + PID सेटपॉइंट 65% → QW0 VFD पंप',
      hint: 'RUN दबाएँ! SCALE IW0 को D0 में % बनाता है और PID लेवल 65.0% रखने के लिए QW0 की स्पीड बदलता है। I0.1 दबाकर लेवल गिराएँ और PID को सँभलते देखें!',
    },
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
    maxRungs: 2,
    title: 'Seal-In Motor Starter',
    sceneId: 'conveyor',
    goal: 'Wire a self-holding latch so tapping Start (I0.0) keeps Conveyor Forward (Q0.0) running after release, and tapping Stop (I0.1) turns it OFF.',
    hint: 'Add a Branch OR with NO(I0.0) and NO(Q0.0), followed in series by NC(I0.1), driving OTE(Q0.0).',
    hi: {
      title: 'सील-इन मोटर स्टार्टर',
      goal: 'ऐसा लैच बनाएँ कि Start (I0.0) दबाकर छोड़ने पर भी कन्वेयर (Q0.0) चलता रहे, और Stop (I0.1) दबाने पर बंद हो जाए।',
      hint: 'NO(I0.0) और NO(Q0.0) की OR ब्रांच लगाएँ, उसके बाद सीरीज़ में NC(I0.1), और आउटपुट OTE(Q0.0)।',
    },
    starterRungs: [
      {
        id: 'm1-r1',
        comment: 'Mission 1: Build Start/Stop Latch here',
        inputChain: [{ kind: 'element', id: 'm1-e1', type: 'NO', tag: 'I0.0' }],
        outputs: [{ id: 'm1-o1', type: 'OTE', target: 'Q0.0' }],
      },
    ],
  },
  {
    id: 'mission-2',
    number: 2,
    maxRungs: 4,
    title: '3-Second Sensor Delay Stop',
    sceneId: 'conveyor',
    goal: 'Run the conveyor (Q0.0) with I0.0, and automatically stop it 3.0 seconds (TON 3000ms) after a box hits IR Sensor (I0.2)!',
    hint: 'Latch M0.0 when I0.2 trips, feed M0.0 into TON T0 (PT=3000ms), and use NC(T0.DN) in series with the Q0.0 motor rung.',
    hi: {
      title: 'सेंसर के 3 सेकंड बाद रुकना',
      goal: 'कन्वेयर (Q0.0) को I0.0 से चलाएँ, और बॉक्स के IR सेंसर (I0.2) पर आने के ठीक 3.0 सेकंड बाद (TON 3000ms) अपने आप रोकें!',
      hint: 'I0.2 चालू होने पर M0.0 लैच करें, M0.0 से TON T0 (PT=3000ms) चलाएँ, और मोटर Q0.0 वाली Rung में सीरीज़ में NC(T0.DN) लगाएँ।',
    },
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
  },
  {
    id: 'mission-3',
    number: 3,
    maxRungs: 4,
    title: 'Batch Box Diverter (Count = 3)',
    sceneId: 'conveyor',
    goal: 'Count 3 boxes passing IR Sensor (I0.2) using CTU (PV=3), then extend the Pneumatic Pusher (Q0.2)!',
    hint: 'Use NO(I0.2) -> CTU C0 (PV=3), and NO(C0.DN) -> OTE(Q0.2).',
    hi: {
      title: 'हर 3 बॉक्स पर पुशर',
      goal: 'IR सेंसर (I0.2) से गुज़रते 3 बॉक्स CTU (PV=3) से गिनें, फिर न्यूमेटिक पुशर (Q0.2) चलाएँ!',
      hint: 'NO(I0.2) → CTU C0 (PV=3), और NO(C0.DN) → OTE(Q0.2) लगाएँ।',
    },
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
  },
  {
    id: 'mission-4',
    number: 4,
    maxRungs: 4,
    title: 'Tank Hysteresis Level Control',
    sceneId: 'tank',
    goal: 'Automatically turn Inlet Pump (Q0.0) ON when level drops below Low Float (I0.2=false) and stop it at High Float (I0.3=true).',
    hint: 'Use NC(I0.2) -> SET(Q0.0), and NO(I0.3) -> RESET(Q0.0). Hold I0.1 briefly to drain below 22% to test!',
    hi: {
      title: 'टैंक लेवल का हिस्टेरेसिस कंट्रोल',
      goal: 'लेवल निचले फ़्लोट से नीचे जाए (I0.2=false) तो पंप (Q0.0) अपने आप चले, और ऊपरी फ़्लोट (I0.3=true) पर रुक जाए।',
      hint: 'NC(I0.2) → SET(Q0.0) और NO(I0.3) → RESET(Q0.0) लगाएँ। जाँचने के लिए I0.1 दबाकर लेवल 22% से नीचे लाएँ!',
    },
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
  },
  {
    id: 'mission-5',
    number: 5,
    maxRungs: 3,
    title: 'Safe Interlocked Factory Gate',
    sceneId: 'gate',
    goal: 'Open gate (Q0.0) to Opened Limit (I0.2), and close gate (Q0.1) while blocking Q0.1 if Safety Photo-Eye (I0.4) detects an obstacle.',
    hint: 'Latch the Close Motor (Q0.1) from I0.1 with NC(I0.3) and NC(I0.4) in series, then click the orange 3D crate while closing!',
    hi: {
      title: 'सुरक्षित इंटरलॉक वाला गेट',
      goal: 'गेट को पूरा खुलने की लिमिट (I0.2) तक खोलें (Q0.0), और बंद करते समय (Q0.1) फ़ोटो-आई (I0.4) को रुकावट दिखे तो Q0.1 रोक दें।',
      hint: 'I0.1 से Close मोटर (Q0.1) लैच करें और सीरीज़ में NC(I0.3) और NC(I0.4) लगाएँ, फिर गेट बंद होते समय नारंगी 3D क्रेट पर क्लिक करें!',
    },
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
  },
  {
    id: 'mission-6',
    number: 6,
    maxRungs: 5,
    title: 'Sort Only Metal Crates',
    sceneId: 'conveyor',
    goal: 'Use Inductive Metal Sensor (I0.4) and IR Sensor (I0.2) so Pusher (Q0.2) diverts ONLY metallic crates (>=2) while cardboard boxes pass straight through (>=2)!',
    hint: 'Latch M0.0 on P_TRIG(I0.4), then when M0.0 && I0.2 are true, trigger TP T0 (650ms) -> Q0.2 and RESET M0.0.',
    hi: {
      title: 'सिर्फ़ धातु के क्रेट छाँटें',
      goal: 'धातु सेंसर (I0.4) और IR सेंसर (I0.2) से पुशर (Q0.2) सिर्फ़ धातु के क्रेट (>=2) हटाए, और गत्ते के बॉक्स (>=2) सीधे निकल जाएँ!',
      hint: 'P_TRIG(I0.4) पर M0.0 लैच करें, फिर M0.0 && I0.2 दोनों चालू हों तो TP T0 (650ms) → Q0.2 चलाएँ और M0.0 को RESET करें।',
    },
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
  },
  {
    id: 'mission-7',
    number: 7,
    maxRungs: 3,
    title: 'PID Tank Level Hold (65%)',
    sceneId: 'tank',
    goal: 'Use SCALE (IW0 → D0) and PID (SP=65, PV=D0 → QW0) to hold the Tank Level stably at 65% ± 4% for 6 seconds.',
    hint: 'SCALE already maps IW0 [0..1000] to D0 [0..100]. Add an unconditional PID rung with SP=65, PV=D0, Kp=3.6, Ki=0.55, Kd=0.3 targeting QW0.',
    hi: {
      title: 'PID से टैंक लेवल (65%)',
      goal: 'SCALE (IW0 → D0) और PID (SP=65, PV=D0 → QW0) से टैंक का लेवल 6 सेकंड तक 65% ± 4% पर बनाए रखें।',
      hint: 'SCALE पहले से IW0 [0..1000] को D0 [0..100] में बदलता है। अब बिना शर्त वाली PID Rung जोड़ें: SP=65, PV=D0, Kp=3.6, Ki=0.55, Kd=0.3, आउटपुट QW0।',
    },
    starterRungs: [
      {
        id: 'm7-r1',
        comment: 'Level IW0 scaled into D0 (0..100%). Next: add a PID rung driving QW0',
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
    ],
  },
  {
    id: 'mission-8',
    number: 8,
    maxRungs: 11,
    title: 'Smart Traffic Light Sequencer',
    sceneId: 'traffic',
    goal: 'Run a full safe cycle with cascading TON timers: N/S green → N/S yellow → E/W green → E/W yellow → repeat, with the other road always red.',
    hint: 'The N/S half is done. Add T1.DN → TON T2 (4000ms), T2.DN → TON T3 (1500ms), then Q0.5 (E/W Green) = T1.DN AND NOT T2.DN, and Q0.4 (E/W Yellow) = T2.DN AND NOT T3.DN.',
    hi: {
      title: 'स्मार्ट ट्रैफ़िक लाइट सीक्वेंसर',
      goal: 'एक के बाद एक TON टाइमर से पूरा सुरक्षित चक्र चलाएँ: N/S हरी → N/S पीली → E/W हरी → E/W पीली → फिर से, और दूसरी सड़क हमेशा लाल रहे।',
      hint: 'N/S वाला हिस्सा बना हुआ है। T1.DN → TON T2 (4000ms) और T2.DN → TON T3 (1500ms) जोड़ें, फिर Q0.5 (E/W हरी) = T1.DN AND NOT T2.DN, और Q0.4 (E/W पीली) = T2.DN AND NOT T3.DN।',
    },
    starterRungs: [
      {
        id: 'm8-r1',
        comment: 'Phase 1 Timer: N/S Green (4.0s)',
        inputChain: [{ kind: 'element', id: 'm8-e1', type: 'NC', tag: 'T3.DN' }],
        outputs: [{ id: 'm8-o1', type: 'TON', target: 'T0', preset: 4000 }],
      },
      {
        id: 'm8-r2',
        comment: 'Phase 2 Timer: N/S Yellow (1.5s). Next: add E/W timers T2 & T3',
        inputChain: [{ kind: 'element', id: 'm8-e2', type: 'NO', tag: 'T0.DN' }],
        outputs: [{ id: 'm8-o2', type: 'TON', target: 'T1', preset: 1500 }],
      },
      {
        id: 'm8-r5',
        comment: 'N/S Green (Q0.2)',
        inputChain: [{ kind: 'element', id: 'm8-e5', type: 'NC', tag: 'T0.DN' }],
        outputs: [{ id: 'm8-o5', type: 'OTE', target: 'Q0.2' }],
      },
      {
        id: 'm8-r6',
        comment: 'N/S Yellow (Q0.1)',
        inputChain: [
          { kind: 'element', id: 'm8-e6', type: 'NO', tag: 'T0.DN' },
          { kind: 'element', id: 'm8-e7', type: 'NC', tag: 'T1.DN' },
        ],
        outputs: [{ id: 'm8-o6', type: 'OTE', target: 'Q0.1' }],
      },
      {
        id: 'm8-r7',
        comment: 'N/S Red (Q0.0)',
        inputChain: [{ kind: 'element', id: 'm8-e8', type: 'NO', tag: 'T1.DN' }],
        outputs: [{ id: 'm8-o7', type: 'OTE', target: 'Q0.0' }],
      },
      {
        id: 'm8-r8',
        comment: 'E/W Red (Q0.3). Next: add E/W Green (Q0.5) and E/W Yellow (Q0.4)',
        inputChain: [{ kind: 'element', id: 'm8-e9', type: 'NC', tag: 'T1.DN' }],
        outputs: [{ id: 'm8-o8', type: 'OTE', target: 'Q0.3' }],
      },
    ],
  },
  {
    id: 'mission-9',
    number: 9,
    title: 'Fault Diagnostics Lab',
    sceneId: 'conveyor',
    goal: 'A hidden field fault has been injected! Use the Timing Scope, Force Debug, and live 3D inspection to identify the faulty device and select it below.',
    hint: 'Compare PLC coils (green) vs 3D behavior, and watch I0.1, I0.2, I0.4 traces in the Timing Scope while running the conveyor.',
    hi: {
      title: 'फ़ॉल्ट पहचान लैब',
      goal: 'मशीन में एक छिपा हुआ फ़ॉल्ट डाला गया है! टाइमिंग स्कोप, Force Debug और 3D व्यू से खराब डिवाइस पहचानें और नीचे चुनें।',
      hint: 'PLC कॉइल (हरी) की तुलना 3D मशीन से करें, और कन्वेयर चलाते हुए टाइमिंग स्कोप में I0.1, I0.2, I0.4 देखें।',
    },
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
