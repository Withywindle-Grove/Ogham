// The shared P1-like character's burden heads (FX2-5, #746; fx2-15, fx2-17; page 72, frames 72-A1, A2, A2b and P1),
// used by layoutP1Character.ts: `burdennames`, `burdenown` and `burden999`. The Fen sample's coin levels with no names
// (200, 400, 600 and 800 coins, the second labelled only by its limit) and 412 coins carried; `burdennames` takes the
// names from a homebrew pack above it, "Reed Marches homebrew" (Unburdened, Light load, Burdened, Overloaded), so the
// tile reads "Burdened" and the pop-up says where the names came from; `burdenown` gives the Fen sample's own heading,
// "Load", and its own names (Fleet, Laden, Weighed down, Staggering); `burden999`, the homebrew's names over levels of
// 400, 600, 800 and 1,600 coins, 999 carried: "Overloaded". Invented names and numbers.
import type { FakeWorld } from './fakeDb.ts';

/** The homebrew pack's names for the burden's levels (FX2-5; `burdennames`, `burden999`). Invented. */
export const P1_BORROWED_LEVELS = ['Unburdened', 'Light load', 'Burdened', 'Overloaded'];
/** The Fen sample's own heading and names (FX2-5; `burdenown`). Invented. */
export const P1_OWN_LEVELS = ['Fleet', 'Laden', 'Weighed down', 'Staggering'];

/** The Fen sample's coin levels for the burden's heads (FX2-5): none named, the second labelled only by its limit. */
function burdenLevels(head: string): Record<string, unknown> {
  const maxes = head === 'burden999' ? [400, 600, 800, 1600] : [200, 400, 600, 800];
  const speeds = ['120 paces', '90 paces', '60 paces', '30 paces'];
  return {
    mode: 'coin',
    coin: { coinsPerUnit: 1, maxLoadCoin: maxes[3], tiers: maxes.map((max, i) => ({ max, movement: speeds[i], ...(i === 1 ? { label: `Up to ${max} coins` } : {}) })), overMax: "Can't move" },
    ...(head === 'burdenown' ? { heading: 'Load', levelNames: P1_OWN_LEVELS } : {}),
  };
}

/** The burden's heads (`burdennames`, `burdenown`, `burden999`): the Fen sample's levels, the homebrew pack above it
 * that names them (not for `burdenown`), and a sack of eel-traps so 412 coins are carried, as frames 72-A1 and A2 draw
 * it, or 999 for `burden999` (72-P1). Made after the fixture's entries, so the Fen sample's rules set is patched here. */
export function addBurden(
  world: FakeWorld,
  { gm, campaign, head, entry, line }: {
    gm: string;
    campaign: string;
    head: string;
    entry: (packId: string, kind: string, data: Record<string, unknown>) => unknown;
    line: (id: string, name: string, extra: Record<string, unknown>) => unknown;
  },
) {
  if (head !== 'burdennames' && head !== 'burdenown' && head !== 'burden999') return;
  const rules = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === 'fen-rules')!;
  const data = rules.data as Record<string, unknown>;
  rules.data = { ...data, encumbrance: { ...(data.encumbrance as Record<string, unknown> | undefined), ...burdenLevels(head) } };
  line('line-p1-traps', 'Sack of eel-traps', { weight_coin: head === 'burden999' ? 739 : 152 });
  if (head === 'burdenown') return;
  world.tables.packs.push({ id: 'pack-p1-brew', owner_user_id: gm, campaign_id: null, name: 'Reed Marches homebrew', version: '0.1', kind: 'homebrew', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-11-15T12:00:00Z' });
  entry('pack-p1-brew', 'rulesSet', { id: 'reed-marches-rules', name: 'Reed Marches rules', encumbrance: { levelNames: P1_BORROWED_LEVELS } });
  world.tables.campaign_packs.push({ id: 'campaign-pack-p1-brew', campaign_id: campaign, pack_id: 'pack-p1-brew', option_choices: {}, overrides: {}, priority: 3 });
}
