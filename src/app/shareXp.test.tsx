// @vitest-environment jsdom
// Share party XP, its screen half (the level-up loop, LU4, #827; Seam 3; page 75, frames 75-B1, 75-B2, 75-M2, 75-P1).
// Invented names and rules only (hard rule 2). In plain words:
//   1. The End card offers "Share party XP" only with XP waiting and the party safe (or No where no place gate holds),
//      and its line names each source that holds XP.
//   2. The sheet (75-B2): the sources' book table, + XP from the GM…, Who shares as circles saying their shares (a
//      screen reader hears the name, the share and whether it is chosen), the split's table with its All row, the sum
//      line, the foot's words and the one accent "Give out 259 XP".
//   3. A tap on a chosen circle leaves the person out; a hireling's tap says why it takes no share; with nobody chosen
//      Give out stays tappable and says why.
//   4. With nothing waiting (75-M2), the sheet says what fills it, keeps + XP from the GM…, and closes by its ✕ alone (tf-8), no accent.
//   5. A long name and a five-digit figure are drawn whole.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { PartyXpLine } from '../modules/characters/partyXp.ts';
import { partyXpOf } from '../modules/characters/partyXpRead.ts';
import { splitOf, type SharePerson } from '../modules/characters/split.ts';
import { xpSourcesOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { SharePartyXp } from './SharePartyXp.tsx';
import { offersShare, sourcesInWords } from './shareXp.ts';

afterEach(cleanup);

const RULES_SETS = [{ xp: { sources: [{ id: 'exploration', name: 'Exploration' }], retainerShare: 0.5 } }];
const line = (n: number, source: string, amount: number, what: string): PartyXpLine => ({ id: `l${n}`, campaignId: 'c', source, amount, what, from: null, sharedIn: null, removed: false, undone: false, version: 1, createdAt: `2026-12-11T05:0${n}:00Z` });
const LINES = [line(1, 'foes', 35, 'Bog lurker'), line(2, 'exploration', 20, 'The hidden shrine'), line(3, 'treasure', 200, 'Silver chalice, counted in Brindle')];
const VIEW = partyXpOf(LINES, xpSourcesOf(RULES_SETS));
const person = (id: string, extra: Partial<SharePerson> = {}): SharePerson => ({ id, name: id, kind: 'character', whose: null, hasClass: true, chosen: true, bonuses: [], xp: 0, level: 1, xpLevels: null, ...extra });
const PARTY = [person('Wren', { bonuses: [{ name: 'Prime requisite', percent: 5 }] }), person('Odo'), person('Sister Hale'), person('Pip', { kind: 'retainer', whose: 'Odo' }), person('Ash', { kind: 'hireling', chosen: false })];
const RULES = { retainerShare: 0.5, hirelingShare: 0, rounding: 'nearest' as const, maxOneLevelPerSession: false, excess: 'lost' as const };

/** The sheet over the party, its circles toggled as the GM taps them. */
function Sheet({ people = PARTY, view = VIEW, onGiveOut = () => {}, onAdd = () => {} }: { people?: SharePerson[]; view?: typeof VIEW; onGiveOut?: () => void; onAdd?: () => void }) {
  const [out, setOut] = useState<Set<string>>(new Set());
  const split = splitOf({ total: view.total, people: people.map((p) => (out.has(p.id) ? { ...p, chosen: false } : p)), rules: RULES });
  return (
    <SharePartyXp
      db={{} as Db}
      campaignId="c"
      view={view}
      split={split}
      folk={people.map((p) => ({ id: p.id, name: p.name, portraitAssetId: null }))}
      onTryAgain={() => {}}
      onToggle={(id) => setOut((s) => new Set(s).add(id))}
      onAdd={onAdd}
      onGiveOut={onGiveOut}
      onClose={() => {}}
    />
  );
}

const setting = (gates: unknown[] | null): CampaignSetting => ({ rulesSets: gates ? [{ levelUp: { gates } }] : [], choices: {} }) as unknown as CampaignSetting;

describe('the End card’s Share party XP row (75-B1)', () => {
  // Purpose (lu-8, lu-14): nothing is offered before the party is safe, or at 0; No still offers it where no place gate holds.
  it('is offered only with XP waiting and the party safe', () => {
    const gated = setting([{ kind: 'place' }]);
    expect(offersShare(255, true, gated)).toBe(true);
    expect(offersShare(0, true, gated)).toBe(false);
    expect(offersShare(255, null, gated)).toBe(false);
    expect(offersShare(255, false, gated)).toBe(false);
    expect(offersShare(255, false, setting(null))).toBe(true);
    // A place gate under an option that is off holds nothing.
    expect(offersShare(255, false, setting([{ kind: 'place', option: 'safe-xp' }]))).toBe(true);
  });

  // Purpose (75-B1): the row's line names each source that holds XP, in the pack's order.
  it('says its sources in words', () => {
    expect(sourcesInWords(VIEW)).toBe('Foes 35, treasure 200, exploration 20');
  });
});

describe('the Share party XP sheet (75-B2, M2, P1)', () => {
  // Purpose (stories 17, 19, 24, 25, 30; 75-B2): everything the frame draws, with the one accent.
  it('draws the sources, Who shares, the split, the sum and the foot', () => {
    render(<Sheet />);
    const sheet = screen.getByRole('dialog', { name: 'Share party XP' });
    const sources = within(sheet).getByRole('region', { name: 'Party XP by source' });
    expect(within(sources).getAllByRole('row').map((r) => r.textContent)).toEqual(['SourceWhatXP', 'FoesBog lurker35', 'TreasureSilver chalice, counted in Brindle200', 'ExplorationThe hidden shrine20', 'All255']);
    expect(within(sheet).getByRole('button', { name: '+ XP from the GM…' })).toBeTruthy();
    expect(within(sheet).getByRole('heading', { name: 'Who shares' })).toBeTruthy();
    const split = within(sheet).getByRole('region', { name: 'The split' });
    expect(within(split).getAllByRole('row').map((r) => r.textContent)).toEqual(['WhoShareBonusGets', 'Wren73+477', 'Odo7373', 'Sister Hale7373', 'Pip, half3636', 'All255+4259']);
    expect(within(sheet).getByText('3 full shares and a half: 255 ÷ 3½ = 73 a full share, 36 a half. Whole numbers, halves up.')).toBeTruthy();
    expect(within(sheet).getByText('255 party XP and 4 from bonuses')).toBeTruthy();
    expect(sheet.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(within(sheet).getByRole('button', { name: 'Give out 259 XP' }).className).toContain('button-primary');
  });

  // Purpose (story 84): a screen reader hears each circle's name, its share, and whether it is chosen.
  it('names each circle with its share, pressed when chosen', () => {
    render(<Sheet />);
    const wren = screen.getByRole('button', { name: 'Wren, Full share' });
    expect(wren.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Pip, Half share, Odo’s retainer' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Ash, No share: a hireling' }).getAttribute('aria-pressed')).toBe('false');
  });

  // Purpose (story 23): a tap leaves a person out and the split follows; a hireling's tap says why, never nothing.
  it('leaves a person out on a tap, and explains a hireling', async () => {
    const user = userEvent.setup();
    render(<Sheet />);
    await user.click(screen.getByRole('button', { name: 'Sister Hale, Full share' }));
    expect(screen.getByRole('button', { name: 'Sister Hale, Full share' }).getAttribute('aria-pressed')).toBe('false');
    // 255 over 2½: Wren 102 and 5 from her bonus, Odo 102, Pip 51.
    expect(screen.getByRole('button', { name: 'Give out 260 XP' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'The split' })).queryByText('Sister Hale')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ash, No share: a hireling' }));
    expect(screen.getByRole('dialog', { name: 'Ash takes no share' }).textContent).toContain('Ash is a hireling, so takes no share of party XP.');
  });

  // Purpose (hard rule 10): with nobody chosen, Give out stays tappable and says why, and nothing is given.
  it('keeps Give out tappable with nobody chosen, and says why', async () => {
    const user = userEvent.setup();
    const onGiveOut = vi.fn();
    render(<Sheet people={[person('Wren', { chosen: false }), person('Ash', { kind: 'hireling', chosen: false })]} onGiveOut={onGiveOut} />);
    expect(screen.getByText('Nobody shares yet. Tap a person to put them in.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Give out 0 XP' }));
    expect(screen.getByRole('dialog', { name: 'Nobody shares yet' })).toBeTruthy();
    expect(onGiveOut).not.toHaveBeenCalled();
  });

  // Purpose (story 33; 75-M2): an empty sheet says what fills it, keeps + XP from the GM…, and closes plainly.
  it('says what fills it when nothing waits', () => {
    render(<Sheet view={partyXpOf([], xpSourcesOf(RULES_SETS))} />);
    const sheet = screen.getByRole('dialog', { name: 'Share party XP' });
    expect(within(sheet).getByText('Nothing waiting. XP from foes, finds and treasure gathers here until the party is back in a safe place.')).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: '+ XP from the GM…' })).toBeTruthy();
    expect(within(sheet).getByText('Nothing to give out')).toBeTruthy();
    // Closed by the bar's ✕ alone: every Close is the ✕ part (tf-8), so the foot has no Close of its own.
    expect(within(sheet).getAllByRole('button', { name: 'Close' })).toHaveLength(1);
    expect(sheet.querySelectorAll('.button-primary')).toHaveLength(0);
    expect(within(sheet).queryByRole('heading', { name: 'Who shares' })).toBeNull();
  });

  // Purpose (story 86): a long name and a five-digit figure are drawn whole.
  it('draws a long name and five-digit figures whole', () => {
    const long = 'Wren of the Lantern Wardens of the Far Reed Marches';
    render(<Sheet people={[person(long)]} view={partyXpOf([line(1, 'foes', 99999, 'The drowned king')], xpSourcesOf(RULES_SETS))} />);
    expect(screen.getByRole('button', { name: `${long}, Full share` }).textContent).toContain(long);
    expect(screen.getByRole('button', { name: 'Give out 99,999 XP' })).toBeTruthy();
  });
});
