import { describe, expect, it } from 'vitest';
import { CHALLENGE_MISSIONS, DEMO_PROJECTS } from '../data/PLCProjects';
import { createMissionTelemetry, evaluateMission, updateMissionTelemetry } from '../engine/missionProgress';
import { PLCScanEngine, type LadderRung } from '../engine/PLCScanEngine';
import { TRANSLATIONS, localized } from '../i18n/translations';

const DEVANAGARI = /[\u0900-\u097F]/;

describe('Hindi content', () => {
  it('covers every mission and demo text without changing the program', () => {
    for (const m of CHALLENGE_MISSIONS) {
      const hi = localized(m, 'hi');
      for (const text of [hi.title, hi.goal, hi.hint]) expect(text).toMatch(DEVANAGARI);
      expect(hi.starterRungs).toBe(m.starterRungs);
      expect(localized(m, 'en')).toBe(m);
    }
    for (const d of DEMO_PROJECTS) {
      const hi = localized(d, 'hi');
      for (const text of [hi.title, hi.subtitle, hi.hint]) expect(text).toMatch(DEVANAGARI);
      expect(hi.rungs).toBe(d.rungs);
    }
  });

  it('names the same I/O addresses in both languages', () => {
    const tags = (text: string) =>
      [...new Set(text.match(/\b(?:[IQM]0\.\d|[IQ]W\d|D\d|[TC]\d)\b/g) ?? [])].sort();
    for (const m of CHALLENGE_MISSIONS) {
      expect(tags(m.hi.goal), m.id).toEqual(tags(m.goal));
      expect(tags(m.hi.hint), m.id).toEqual(tags(m.hint));
    }
  });

  it('has a symptom for every fault in both languages', () => {
    expect(Object.keys(TRANSLATIONS.hi.faultSymptoms)).toEqual(Object.keys(TRANSLATIONS.hi.faultTitles));
    expect(Object.keys(TRANSLATIONS.en.faultSymptoms)).toEqual(Object.keys(TRANSLATIONS.en.faultTitles));
  });

  it('shows mission status, including an earlier mistake, in the chosen language', () => {
    for (const m of CHALLENGE_MISSIONS) {
      const snap = new PLCScanEngine(m.starterRungs).getSnapshot();
      const tel = createMissionTelemetry(m.id);
      expect(evaluateMission(m, snap, tel, m.starterRungs, 'hi').statusText).toMatch(DEVANAGARI);
      expect(evaluateMission(m, snap, tel, m.starterRungs).statusText).not.toMatch(DEVANAGARI);
    }

    // A motor that runs without Start leaves a note that must follow a language switch
    const always: LadderRung[] = [
      {
        id: 'r1',
        comment: '',
        inputChain: [{ kind: 'element', id: 'e1', type: 'NC', tag: 'I0.0' }],
        outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
      },
    ];
    const engine = new PLCScanEngine(always);
    const tel = createMissionTelemetry('mission-1');
    let prev = engine.getSnapshot();
    updateMissionTelemetry(tel, prev, prev, always); // at rest
    engine.setRunning(true);
    const snap = engine.step(25);
    updateMissionTelemetry(tel, prev, snap, always);
    prev = snap;
    const read = (locale: 'en' | 'hi') =>
      evaluateMission(CHALLENGE_MISSIONS[0], prev, tel, always, locale).statusText;
    expect(read('en')).toContain('without Start');
    expect(read('hi')).toContain('बिना Start');
  });
});
