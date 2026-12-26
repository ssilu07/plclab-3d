import { describe, expect, it } from 'vitest';
import { placeCard } from '../components/Tutorial';
import { DEMO_PROJECTS } from '../data/PLCProjects';
import {
  DIALOG_CLOSE_SELECTOR,
  RUN_SELECTOR,
  TUTORIAL_STEPS,
  TUTORIAL_TEXT,
  tutorialView,
} from '../data/tutorial';
import { PLCScanEngine, type LadderRung } from '../engine/PLCScanEngine';

const DEVANAGARI = /[\u0900-\u097F]/;
const NO_DIALOG = { open: false, hasTarget: false };

describe('Hands-on tutorial', () => {
  it('is done step by step by doing exactly what the hand shows', () => {
    let rungs: LadderRung[] = structuredClone(DEMO_PROJECTS[0].rungs);
    const engine = new PLCScanEngine(rungs);
    const setProgram = (next: LadderRung[]) => {
      rungs = next;
      engine.setProgram(next);
    };
    const newRung = (tag: 'I0.0' | 'I0.3', target: 'Q0.0' | 'Q0.2'): LadderRung => ({
      id: 'mine',
      comment: '',
      inputChain: [{ kind: 'element', id: 'c', type: 'NO', tag }],
      outputs: [{ id: 'o', type: 'OTE', target }],
    });
    const press = (index: number) => () => engine.setManualInput(index, true);
    const actions: Record<string, () => void> = {
      run: () => engine.setRunning(true),
      start: press(0),
      stop: press(1),
      'add-rung': () => setProgram([...rungs, newRung('I0.0', 'Q0.0')]),
      contact: () => setProgram([rungs[0], newRung('I0.3', 'Q0.0')]),
      coil: () => setProgram([rungs[0], newRung('I0.3', 'Q0.2')]),
      test: press(3),
    };
    const targets: Record<string, string> = {
      latch: '[data-node="e2"]',
      contact: '[data-node="c"]',
      coil: '[data-node="o"]',
    };
    const scan = () => (engine.isRunning() ? engine.step(25) : engine.getSnapshot());

    for (const step of TUTORIAL_STEPS) {
      const before = scan();
      if (targets[step.id]) expect(step.target(rungs)).toBe(targets[step.id]);
      if (!step.done) {
        expect(before.outputs[0], 'belt stays latched').toBe(true);
        continue;
      }
      expect(step.done(before, rungs), `${step.id} must wait for the learner`).toBe(false);
      actions[step.id]();
      expect(step.done(scan(), rungs), step.id).toBe(true);
      for (let i = 0; i < 4; i++) engine.setManualInput(i, false);
    }
  });

  it('leads back when the learner stops the PLC or opens a wrong window', () => {
    const rungs = DEMO_PROJECTS[0].rungs;
    const snap = new PLCScanEngine(rungs).getSnapshot();
    const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;
    expect(tutorialView(step('stop'), snap, rungs, NO_DIALOG).selector).toBe(RUN_SELECTOR);
    expect(tutorialView(step('contact'), snap, rungs, { open: true, hasTarget: true }).selector).toBe('[data-tag="I0.3"]');
    expect(tutorialView(step('coil'), snap, rungs, { open: true, hasTarget: false }).selector).toBe(DIALOG_CLOSE_SELECTOR);
  });

  it('has every text in English and Hindi', () => {
    const texts = [...TUTORIAL_STEPS.flatMap((s) => [s.title, s.body, s.praise]), ...Object.values(TUTORIAL_TEXT)];
    for (const text of texts) {
      expect(text.hi).toMatch(DEVANAGARI);
      expect(text.en).not.toMatch(DEVANAGARI);
    }
  });

  it('keeps the card on screen and off the target on phone and desktop', () => {
    const card = { width: 330, height: 130 };
    for (const view of [
      { width: 360, height: 640 },
      { width: 740, height: 360 },
      { width: 1280, height: 800 },
    ]) {
      for (const [x, y] of [[0.05, 0.02], [0.7, 0.02], [0.1, 0.45], [0.75, 0.5], [0.4, 0.85]]) {
        const target = { left: view.width * x, top: view.height * y, width: 80, height: 34 };
        const hand = target.top + target.height + 58 < view.height ? 'below' : 'above';
        const p = placeCard(target, card, view, hand);
        const where = `${view.width}x${view.height} ${x},${y}`;
        expect(p.left >= 0 && p.left + card.width <= view.width, where).toBe(true);
        expect(p.top >= 0 && p.top + card.height <= view.height, where).toBe(true);
        const apart =
          p.left >= target.left + target.width ||
          p.left + card.width <= target.left ||
          p.top >= target.top + target.height ||
          p.top + card.height <= target.top;
        expect(apart, where).toBe(true);
      }
    }
  });
});
