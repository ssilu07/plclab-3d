import type { LadderRung, PLCSnapshot } from '../engine/PLCScanEngine';
import { msg, type Msg } from '../i18n/translations';

/** One "do it yourself" step: the hand points at `target` until `done` is true. */
export interface TutorialStep {
  id: string;
  title: Msg;
  body: Msg;
  /** Shown for `praiseMs` after the step, so the learner can watch the result. */
  praise: Msg;
  praiseMs: number;
  /** CSS selector of the control to press. */
  target: (rungs: LadderRung[]) => string;
  /** Selector inside an editor dialog; any other open dialog has to be closed first. */
  dialogTarget?: string;
  dialogBody?: Msg;
  /** Points back at RUN while the PLC is stopped. */
  needsRun?: boolean;
  /** Missing for a step that is only read; it gets a Next button instead. */
  done?: (snap: PLCSnapshot, rungs: LadderRung[]) => boolean;
}

export const RUN_SELECTOR = '#tour-run-btn';
export const DIALOG_CLOSE_SELECTOR = '[data-tour="close-inspector"]';

const inputButton = (address: string) => `[data-input="${address}"]`;
/** Contact and coil windows list the same addresses, so each has its own attribute. */
const contactTag = (address: string) => `[data-tag="${address}"]`;
const coilTag = (address: string) => `[data-coil-tag="${address}"]`;
const node = (id: string | undefined) => `[data-node="${id ?? ''}"]`;
const lastRung = (rungs: LadderRung[]) => rungs[rungs.length - 1];

const lastContact = (rungs: LadderRung[]) => {
  const first = lastRung(rungs)?.inputChain[0];
  return first?.kind === 'element' ? first : undefined;
};

/** Runs on Demo 1 (motor latch), and ends with the learner's own second rung. */
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'run',
    title: msg('Switch the PLC on', 'PLC चालू करें'),
    body: msg(
      'Tap RUN. The PLC starts reading your program, 40 times every second.',
      'हरा "चलाएँ" (RUN) बटन दबाएँ। PLC आपका प्रोग्राम पढ़ना शुरू करेगा, हर सेकंड 40 बार।'
    ),
    praise: msg('The PLC is running!', 'PLC चालू हो गया!'),
    praiseMs: 1100,
    target: () => RUN_SELECTOR,
    done: (snap) => snap.running,
  },
  {
    id: 'start',
    title: msg('Press the Start button', 'Start बटन दबाएँ'),
    body: msg(
      'I0.0 is the Start button of the machine. "I" means Input: a signal going into the PLC.',
      'I0.0 मशीन का Start बटन है। "I" यानी Input: जो सिग्नल PLC के अंदर जाता है।'
    ),
    praise: msg('The belt is moving! Look at the 3D machine.', 'बेल्ट चल पड़ी! 3D मशीन देखें।'),
    praiseMs: 2600,
    needsRun: true,
    target: () => inputButton('I0.0'),
    done: (snap) => snap.running && snap.outputs[0],
  },
  {
    id: 'latch',
    title: msg('Why is it still running?', 'यह अब भी क्यों चल रही है?'),
    body: msg(
      'You let go of Start, but the belt did not stop. Green shows where power flows: Q0.0 (the motor) keeps itself on. This is called a latch.',
      'आपने Start छोड़ दिया, फिर भी बेल्ट नहीं रुकी। हरा रंग बताता है कि पावर कहाँ बह रही है: Q0.0 (मोटर) खुद को चालू रखता है। इसे लैच कहते हैं।'
    ),
    praise: msg('Got it!', 'समझ गए!'),
    praiseMs: 0,
    target: (rungs) => {
      const branch = rungs[0]?.inputChain[0];
      const seal = branch?.kind === 'branch' ? branch.branches[1]?.[0] : undefined;
      return node(seal?.id);
    },
  },
  {
    id: 'stop',
    title: msg('Now stop the belt', 'अब बेल्ट रोकें'),
    body: msg(
      'Press I0.1, the Stop button. It cuts the power path.',
      'I0.1 यानी Stop बटन दबाएँ। यह पावर का रास्ता काट देता है।'
    ),
    praise: msg('Stopped! You can control the machine now.', 'रुक गई! अब मशीन आपके कंट्रोल में है।'),
    praiseMs: 1800,
    needsRun: true,
    target: () => inputButton('I0.1'),
    done: (snap) => snap.running && !snap.outputs[0],
  },
  {
    id: 'add-rung',
    title: msg('Write your own program', 'अपना प्रोग्राम बनाएँ'),
    body: msg(
      'Let us make a button that fires the pusher. Tap Add Rung: a rung is one line of the program.',
      'अब पुशर चलाने वाला बटन बनाते हैं। "Rung जोड़ें" दबाएँ: एक Rung यानी प्रोग्राम की एक लाइन।'
    ),
    praise: msg('Your first rung!', 'आपका पहला Rung!'),
    praiseMs: 900,
    target: () => '[data-tour="add-rung"]',
    done: (_snap, rungs) => rungs.length > 1,
  },
  {
    id: 'contact',
    title: msg('Choose the button', 'बटन चुनें'),
    body: msg(
      'Left side = the condition. Open this contact and choose I0.3 (Manual).',
      'बायाँ हिस्सा = शर्त। यह कॉन्टैक्ट खोलें और I0.3 (Manual) चुनें।'
    ),
    praise: msg('Right button!', 'सही बटन!'),
    praiseMs: 700,
    target: (rungs) => node(lastContact(rungs)?.id),
    dialogTarget: contactTag('I0.3'),
    dialogBody: msg('Tap I0.3 in the list.', 'सूची में I0.3 दबाएँ।'),
    done: (_snap, rungs) => lastContact(rungs)?.tag === 'I0.3',
  },
  {
    id: 'coil',
    title: msg('Choose the machine part', 'मशीन का हिस्सा चुनें'),
    body: msg(
      'Right side = the result. Open this coil and choose Q0.2 (Pusher). "Q" means Output.',
      'दायाँ हिस्सा = नतीजा। यह कॉइल खोलें और Q0.2 (Pusher) चुनें। "Q" यानी Output.'
    ),
    praise: msg('The program is ready!', 'प्रोग्राम तैयार है!'),
    praiseMs: 900,
    target: (rungs) => node(lastRung(rungs)?.outputs[0]?.id),
    dialogTarget: coilTag('Q0.2'),
    dialogBody: msg('Tap Q0.2, the Pneumatic Pusher.', 'Q0.2 यानी Pneumatic Pusher दबाएँ।'),
    done: (_snap, rungs) => lastRung(rungs)?.outputs[0]?.target === 'Q0.2',
  },
  {
    id: 'test',
    title: msg('Test your program', 'अपना प्रोग्राम चलाएँ'),
    body: msg(
      'Press and hold I0.3, and watch the pusher in the 3D view.',
      'I0.3 दबाकर रखें और 3D में पुशर को देखें।'
    ),
    praise: msg('It works! You programmed that.', 'चल गया! यह आपने प्रोग्राम किया है।'),
    praiseMs: 2200,
    needsRun: true,
    target: () => inputButton('I0.3'),
    done: (snap) => snap.running && snap.outputs[2],
  },
];

/** Step 0 is the welcome card, 1..n are TUTORIAL_STEPS, then comes the finish card. */
export const TUTORIAL_FINISH = TUTORIAL_STEPS.length + 1;

export const TUTORIAL_TEXT = {
  welcomeTitle: msg('Welcome to PLCLab 3D!', 'PLCLab 3D में स्वागत है!'),
  welcomeBody: msg(
    'A PLC is the small computer that runs factory machines. Follow the hand: in about 2 minutes you will run a conveyor belt and write your own program.',
    'PLC वह छोटा कंप्यूटर है जो फ़ैक्टरी की मशीनें चलाता है। हाथ के निशान के साथ चलें: करीब 2 मिनट में आप कन्वेयर बेल्ट चलाएँगे और अपना प्रोग्राम बनाएँगे।'
  ),
  begin: msg('Start learning', 'सीखना शुरू करें'),
  skip: msg('Skip', 'छोड़ें'),
  next: msg('Next', 'आगे'),
  runFirstTitle: msg('RUN first', 'पहले PLC चलाएँ'),
  runFirstBody: msg('The PLC is stopped. Tap RUN to continue.', 'PLC रुका हुआ है। आगे बढ़ने के लिए "चलाएँ" (RUN) दबाएँ।'),
  closeTitle: msg('Close this window', 'अब यह विंडो बंद करें'),
  closeBody: msg('Your choice is already saved. Tap Done.', 'आपकी पसंद सेव हो चुकी है। "Done" दबाएँ।'),
  finishTitle: msg('Well done! You made your first PLC program.', 'शाबाश! आपने अपना पहला PLC प्रोग्राम बना लिया।'),
  finishBody: msg(
    'Remember: I = input, Q = output, green = power is flowing. The 🏆 button has 9 missions with stars.',
    'याद रखें: I = इनपुट, Q = आउटपुट, हरा = पावर बह रही है। 🏆 बटन में स्टार वाले 9 मिशन हैं।'
  ),
  playMission: msg('Play Mission 1', 'मिशन 1 खेलें'),
  explore: msg('Explore on my own', 'खुद से देखें'),
  backToProgram: msg('Back to my program', 'मेरे प्रोग्राम पर वापस'),
} satisfies Record<string, Msg>;

export interface TutorialView {
  selector: string;
  title: Msg;
  body: Msg;
}

/** Where the hand points now; it corrects itself when the learner goes off the path. */
export function tutorialView(
  step: TutorialStep,
  snap: PLCSnapshot,
  rungs: LadderRung[],
  dialog: { open: boolean; hasTarget: boolean }
): TutorialView {
  if (dialog.open) {
    return dialog.hasTarget && step.dialogTarget
      ? { selector: step.dialogTarget, title: step.title, body: step.dialogBody ?? step.body }
      : { selector: DIALOG_CLOSE_SELECTOR, title: TUTORIAL_TEXT.closeTitle, body: TUTORIAL_TEXT.closeBody };
  }
  if (step.needsRun && !snap.running) {
    return { selector: RUN_SELECTOR, title: TUTORIAL_TEXT.runFirstTitle, body: TUTORIAL_TEXT.runFirstBody };
  }
  return { selector: step.target(rungs), title: step.title, body: step.body };
}
