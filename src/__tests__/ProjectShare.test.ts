import { describe, expect, it } from 'vitest';
import {
  decodeProjectFromHash,
  encodeProjectToHash,
  parseProjectJsonText,
} from '../engine/ProjectShare';
import type { LadderRung } from '../engine/PLCScanEngine';

const validScenes = ['conveyor', 'tank', 'gate', 'traffic', 'cabinet'];

const sampleRungs: LadderRung[] = [
  {
    id: 'r1',
    comment: 'Motor latch',
    disabled: false,
    inputChain: [{ kind: 'element', id: 'e1', type: 'NO', tag: 'I0.0' }],
    outputs: [{ id: 'o1', type: 'OTE', target: 'Q0.0' }],
  },
];

describe('ProjectShare', () => {
  it('round-trips a project through #p= URL hash', () => {
    const hash = encodeProjectToHash('tank', sampleRungs, 'PID Tank');
    expect(hash.startsWith('#p=')).toBe(true);

    const decoded = decodeProjectFromHash(hash, validScenes);
    expect(decoded).not.toBeNull();
    expect(decoded?.sceneId).toBe('tank');
    expect(decoded?.title).toBe('PID Tank');
    expect(decoded?.rungs).toHaveLength(1);
    expect(decoded?.rungs[0].comment).toBe('Motor latch');
  });

  it('returns null for invalid hashes or unknown scenes', () => {
    expect(decodeProjectFromHash('', validScenes)).toBeNull();
    expect(decodeProjectFromHash('#notp=abc', validScenes)).toBeNull();
    expect(decodeProjectFromHash('#p=%%%invalid%%%', validScenes)).toBeNull();

    const hash = encodeProjectToHash('tank', sampleRungs);
    expect(decodeProjectFromHash(hash, ['conveyor'])).toBeNull();
  });

  it('validates imported JSON text properly', () => {
    const ok = parseProjectJsonText(
      JSON.stringify({ v: 2, sceneId: 'gate', title: 'Gate', rungs: sampleRungs }),
      validScenes
    );
    expect(ok?.sceneId).toBe('gate');

    expect(parseProjectJsonText('not json', validScenes)).toBeNull();
    expect(
      parseProjectJsonText(JSON.stringify({ v: 2, sceneId: 'unknown', rungs: [] }), validScenes)
    ).toBeNull();
  });
});
