// Who reads a patch (look-back reviews of #437, approved by Francis 2026-11-10; hard rule 5): the app's mirror of
// private.player_facing_entry and private.patch_open_to_me, used by the fake database. Invented content only.
import { describe, expect, it } from 'vitest';
import { playerFacingEntry } from './packFile.ts';

describe('who reads a patch (hard rule 5)', () => {
  // Purpose: a patch that changes a rules set's GM-only section (its monsters, magic items, procedures or GM
  // reference) is the GM's alone, while a patch on an open section of a rules set still reaches players.
  it("a patch on a rules set's monsters is the GM's; one on its encumbrance is everyone's", () => {
    expect(playerFacingEntry('patch', { byOption: 'mire-depth=deep', match: { kind: 'rulesSet' }, change: { 'encumbrance.maxLoadCoin': { delta: 100 } } })).toBe(true);
    for (const head of ['monsters', 'magicItems', 'procedures', 'gmReference']) {
      expect(playerFacingEntry('patch', { byOption: 'mire-depth=deep', match: { kind: 'rulesSet' }, change: { [`${head}.bog-lurker.hd`]: { delta: 1 } } }), head).toBe(false);
    }
    // Written with stray spaces, as the app trims them before applying it.
    expect(playerFacingEntry('patch', { byOption: 'mire-depth=deep', match: { kind: 'rulesSet' }, change: { ' monsters.bog-lurker.hd ': { delta: 1 } } })).toBe(false);
  });

  // Purpose: a patch that rewrites an entry's own list of GM-only fields is the GM's alone.
  it("a patch that changes an entry's gmOnly list is the GM's", () => {
    expect(playerFacingEntry('patch', { byOption: 'mire-depth=deep', match: { kind: 'item', category: 'gear' }, change: { gmOnly: ['cost'] } })).toBe(false);
  });

  // Purpose: a patch naming items reaches a player only when the player may read every one of them; a patch on a
  // whole category names no item and stays the players'.
  it('a patch naming an item the reader may not read is the GM’s; a category patch is everyone’s', () => {
    const facing = playerFacingEntry as (kind: string, data: unknown, targets?: unknown) => boolean;
    const targets = { itemReadable: (id: string) => id !== 'cursed-blade', hiddenKeys: () => [] as string[], namesUnknownTarget: () => false };
    expect(facing('patch', { byOption: 'mire-metals=bronze', match: { kind: 'item', ids: ['bog-lantern'] }, change: { cost: { delta: 1 } } }, targets)).toBe(true);
    expect(facing('patch', { byOption: 'mire-metals=bronze', match: { kind: 'item', ids: ['bog-lantern', 'cursed-blade'] }, change: { cost: { delta: 1 } } }, targets)).toBe(false);
    expect(facing('patch', { byOption: 'mire-metals=bronze', match: { kind: 'item', ids: ['cursed-blade'] }, option: null }, targets)).toBe(false);
    expect(facing('patch', { byOption: 'mire-metals=bronze', match: { kind: 'item', category: 'weapon' }, change: { cost: { delta: 1 } } }, targets)).toBe(true);
  });

  // Purpose: a patch that changes a field an entry it matches keeps GM-only is the GM's alone (the safe reading: the
  // patch's figure would tell players the hidden field is there), while one on an open field reaches players.
  it('a patch on a field a matched entry keeps GM-only is the GM’s; one on an open field is everyone’s', () => {
    const facing = playerFacingEntry as (kind: string, data: unknown, targets?: unknown) => boolean;
    const targets = { itemReadable: () => true, hiddenKeys: () => ['curse'], namesUnknownTarget: () => false };
    expect(facing('patch', { byOption: 'mire-metals=bronze', match: { kind: 'item', ids: ['eel-lamp'] }, change: { 'curse.words': 'Smells of mud' } }, targets)).toBe(false);
    expect(facing('patch', { byOption: 'mire-metals=bronze', match: { kind: 'item', ids: ['eel-lamp'] }, change: { cost: { delta: 1 } } }, targets)).toBe(true);
  });

  // Purpose (review of PR 1629, E1): a patch naming a spell that is gone is the GM's alone, as nothing is left to say
  // which of its fields were secret; one naming a spell still there, or no spell by id, is everyone's.
  it('a patch naming an entry that is gone is the GM’s; one whose entry is there is everyone’s', () => {
    const facing = playerFacingEntry as (kind: string, data: unknown, targets?: unknown) => boolean;
    const targets = { itemReadable: () => true, hiddenKeys: () => [] as string[], namesUnknownTarget: (match: { ids: string[] }) => match.ids.includes('pike-call') };
    const on = (ids?: string[]) => facing('patch', { match: { kind: 'spell', ...(ids ? { ids } : {}) }, change: { notes: 'It calls pike' } }, targets);
    expect(on(['pike-call'])).toBe(false);
    expect(on(['reed-light', 'pike-call'])).toBe(false);
    expect(on(['reed-light'])).toBe(true);
    expect(on()).toBe(true);
  });

  // Purpose (review of PR 1629, E2): an item the reader may read still counts as readable once its entry is gone (they
  // know it), so the patch naming it asks both: gone is the GM's, there is everyone's.
  it('a patch naming a readable item that is gone is the GM’s; one whose item is there is everyone’s', () => {
    const facing = playerFacingEntry as (kind: string, data: unknown, targets?: unknown) => boolean;
    const targets = { itemReadable: () => true, hiddenKeys: () => [] as string[], namesUnknownTarget: (match: { ids: string[] }) => match.ids.includes('tench-comb') };
    const on = (ids?: string[]) => facing('patch', { match: { kind: 'item', ...(ids ? { ids } : { category: 'gear' }) }, change: { notes: 'It calls tench' } }, targets);
    expect(on(['tench-comb'])).toBe(false);
    expect(on(['reed-lamp', 'tench-comb'])).toBe(false);
    expect(on(['reed-lamp'])).toBe(true);
    expect(on()).toBe(true);
  });

  // Purpose (G-70): when a matched item hides one labelled field ("fields.Where"), a patch changing that field, or the
  // whole fields block, is the GM's; a patch on another of its fields still reaches players.
  it('a patch on the one hidden field of an item is the GM’s; one on another of its fields is everyone’s', () => {
    const facing = playerFacingEntry as (kind: string, data: unknown, targets?: unknown) => boolean;
    const targets = { itemReadable: () => true, hiddenKeys: () => ['fields.Where'], namesUnknownTarget: () => false };
    const on = (change: Record<string, unknown>) => facing('patch', { byOption: 'mire-metals=bronze', match: { kind: 'item', ids: ['eel-psalter'] }, change }, targets);
    expect(on({ 'fields.Where': 'In the hut' })).toBe(false);
    expect(on({ ' fields . Where ': 'In the hut' })).toBe(false);
    expect(on({ fields: { Where: 'In the hut' } })).toBe(false);
    expect(on({ 'fields.Pages': '214' })).toBe(true);
    expect(on({ cost: { delta: 1 } })).toBe(true);
  });
});
