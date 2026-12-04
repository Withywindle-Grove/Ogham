// How the real-pack tests stack a pack on the packs it needs. Invented packs only (no game content).
import { describe, expect, it } from 'vitest';
import { stackOf, type StackedPack } from './realPackStacks.ts';

const pack = (id: string, ...requires: string[]): StackedPack => ({ id, label: id, kind: 'homebrew', requires, entries: [] });

describe('stackOf', () => {
  // Purpose: an overlay is read with the packs it needs, theirs too, each once, itself on top; one that isn't here is left out.
  it('puts a pack on the packs it needs', () => {
    const packs = [pack('fen-rules'), pack('fen-zine', 'fen-rules'), pack('fen-tables', 'fen-rules', 'fen-zine', 'gone'), pack('moss-rules')];
    expect(stackOf(packs[2]!, packs).map((p) => p.id)).toEqual(['fen-tables', 'fen-rules', 'fen-zine']);
    expect(stackOf(packs[3]!, packs).map((p) => p.id)).toEqual(['moss-rules']);
  });
});
