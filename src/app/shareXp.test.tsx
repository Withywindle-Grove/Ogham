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
//   4. With nothing waiting (75-M2), the sheet says "Nothing waiting." (what fills it behind ⓘ, R4-42), keeps + XP from the GM…, and closes by its ✕ alone (tf-8), no accent.
//   5. A long name and a five-digit figure are drawn whole.
//   6. #1133 rules 3 and 4: the empty sheet's second sentence, a capped row's words and XP from the GM's line open
//      from an ⓘ, and Keep draws its tick.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { PartyXpLine } from '../modules/characters/partyXp.ts';
import { partyXpOf } from '../modules/characters/partyXpRead.ts';
import { splitOf, type SharePerson, type SplitRules } from '../modules/characters/split.ts';
import { xpSourcesOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { SharePartyXp, XpFromGm } from './SharePartyXp.tsx';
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
function Sheet({ people = PARTY, view = VIEW, onGiveOut = () => {}, onAdd = () => {}, rules = RULES }: { people?: SharePerson[]; view?: typeof VIEW; onGiveOut?: () => void; onAdd?: () => void; rules?: SplitRules }) {
  const [out, setOut] = useState<Set<string>>(new Set());
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [trainingKept, setTrainingKept] = useState<Set<string>>(new Set());
  const split = splitOf({ total: view.total, people: people.map((p) => (out.has(p.id) ? { ...p, chosen: false } : p)), rules, kept, trainingKept });
  return (
    <SharePartyXp
      db={{} as Db}
      campaignId="c"
      view={view}
      split={split}
      folk={people.map((p) => ({ id: p.id, name: p.name, portraitAssetId: null }))}
      onTryAgain={() => {}}
      onToggle={(id) => setOut((s) => new Set(s).add(id))}
      onKeep={(id) =>
        setKept((s) => {
          const next = new Set(s);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        })
      }
      onKeepTraining={(id) =>
        setTrainingKept((s) => {
          const next = new Set(s);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        })
      }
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
  // Purpose (stories 17, 19, 24, 25, 30; 75-B2 as redrawn 17 Dec, #1330): everything the frame draws, with the one
  // accent; "XP from the GM" with no "+" or "…"; Who shares's how-to and the split's sum behind ⓘ, as their names.
  it('draws the sources, Who shares, the split, the sum behind ⓘ and the foot', async () => {
    render(<Sheet />);
    const sheet = screen.getByRole('dialog', { name: 'Share party XP' });
    const sources = within(sheet).getByRole('region', { name: 'Party XP by source' });
    expect(within(sources).getAllByRole('row').map((r) => r.textContent)).toEqual(['SourceWhatXP', 'FoesBog lurker35', 'TreasureSilver chalice, counted in Brindle200', 'ExplorationThe hidden shrine20', 'All255']);
    expect(within(sheet).getByRole('button', { name: 'XP from the GM' })).toBeTruthy();
    expect(within(sheet).getByRole('heading', { name: 'Who shares' })).toBeTruthy();
    const how = 'Tap a person to leave them out or put them back. Shares follow your setting’s rules.';
    expect(within(sheet).queryByText(how)).toBeNull();
    const split = within(sheet).getByRole('region', { name: 'The split' });
    expect(within(split).getAllByRole('row').map((r) => r.textContent)).toEqual(['WhoShareBonusGets', 'Wren73+477', 'Odo7373', 'Sister Hale7373', 'Pip, half3636', 'All255+4259']);
    const sum = '3 full shares and a half: 255 ÷ 3½ = 73 a full share, 36 a half. Whole numbers, halves up.';
    expect(within(sheet).queryByText(sum)).toBeNull();
    expect(within(sheet).getByRole('button', { name: sum }).className).toBe('info-button');
    // Who shares's ⓘ holds its how-to and the setting's rules, as Rules › did.
    await userEvent.setup().click(within(sheet).getByRole('button', { name: how }));
    const rules = screen.getByRole('dialog', { name: 'How party XP is shared' });
    expect(within(rules).getByText(how)).toBeTruthy();
    expect(within(rules).getByText('A character takes a full share.')).toBeTruthy();
    expect(within(sheet).getByText('255 party XP and 4 from bonuses')).toBeTruthy();
    expect(sheet.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(within(sheet).getByRole('button', { name: 'Give out 259 XP' }).className).toContain('button-primary');
  });

  // Purpose (75-B2, M1; review of #1049, nit 1): the foot says the pot's own figure as party XP, not the shares' sum,
  // when rounding makes that one more: 255 between two full shares is 128 each, 256 shared, and the foot still says 255.
  it('says the pot’s figure in the foot when the shares round past it', () => {
    render(<Sheet people={[person('Wren'), person('Odo')]} />);
    const sheet = screen.getByRole('dialog', { name: 'Share party XP' });
    const split = within(sheet).getByRole('region', { name: 'The split' });
    expect(within(split).getAllByRole('row').at(-1)?.textContent).toBe('All256256');
    expect(within(sheet).getByText('255 party XP')).toBeTruthy();
    expect(within(sheet).queryByText(/^256 party XP/)).toBeNull();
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

  // Purpose (story 33; 75-M2; #1133 rule 4, R4-42): an empty sheet says "Nothing waiting.", what fills it opens from
  // the ⓘ beside it (gone from the face), keeps XP from the GM, and closes plainly.
  it('says nothing waits, with what fills it behind ⓘ', async () => {
    const user = userEvent.setup();
    render(<Sheet view={partyXpOf([], xpSourcesOf(RULES_SETS))} />);
    const sheet = screen.getByRole('dialog', { name: 'Share party XP' });
    expect(sheet.querySelector('.share-xp__nothing')?.textContent).toBe('Nothing waiting. ⓘ');
    expect(within(sheet).queryByText(/until the party is back in a safe place/)).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'XP from foes, finds and treasure gathers here until the party is back in a safe place.' }));
    const pop = screen.getByRole('dialog', { name: 'Where party XP comes from' });
    expect(within(pop).getByText('XP from foes, finds and treasure gathers here until the party is back in a safe place.')).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Close' }));
    expect(within(sheet).getByRole('button', { name: 'XP from the GM' })).toBeTruthy();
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

describe('where-from and the one-level cap (LU5, #828; 75-B3, 75-M1)', () => {
  const XP_LEVELS = [
    { level: 1, xp: 0 },
    { level: 3, xp: 4000 },
    { level: 4, xp: 8000 },
    { level: 5, xp: 13000 },
  ];
  const LONG = 'Bartholomew Reedwater-Finch of the Lower Fens';
  const BIG = partyXpOf([line(1, 'foes', 6000, 'The drowned king and 40 others'), line(2, 'treasure', 22000, 'The drowned hoard, counted in Brindle')], xpSourcesOf(RULES_SETS));
  const BIG_PARTY = [person('Wren', { level: 3, xp: 6380, xpLevels: XP_LEVELS, bonuses: [{ name: 'Steady hand', percent: 5 }] }), person('Odo'), person(LONG), person('Pip', { kind: 'retainer', whose: 'Odo' })];
  const CAPPED = { ...RULES, maxOneLevelPerSession: true };

  // Purpose (story 28; 75-B3; critique finding 1): a tap on a person's row, not only on the figure, opens where-from:
  // each source's part of its whole, each bonus by name with its percent, and what the person gets.
  it('opens where-from from anywhere on a row of the split', async () => {
    const user = userEvent.setup();
    render(<Sheet rules={{ ...RULES, maxOneLevelPerSession: false }} people={[person('Wren', { bonuses: [{ name: 'Steady hand', percent: 5 }] }), person('Odo'), person('Sister Hale'), person('Pip', { kind: 'retainer', whose: 'Odo' })]} />);
    await user.click(screen.getByRole('button', { name: 'Wren: where Wren’s 77 XP comes from' }));
    const pop = screen.getByRole('dialog', { name: 'Wren’s 77 XP' });
    const table = within(pop).getByRole('region', { name: 'Wren’s share' });
    expect(within(table).getAllByRole('row').map((r) => r.textContent)).toEqual(['FromXP', 'Foes: share of 3510', 'Treasure: share of 20057', 'Exploration: share of 206', 'Steady hand: +5%4', 'Wren gets77']);
  });

  // Purpose (story 29; 75-M1; #1133 rules 3 and 4, R3-45, R4-43): a share past the one-level limit reads "Capped,
  // 1,781 lost" under the name, says where it stops behind the ⓘ beside its figure (not as a line on the face), Keep
  // draws its tick, and the foot counts the loss; a long name and five-digit figures stay whole.
  it('caps a big share-out, says where it stops behind ⓘ, and what is lost', async () => {
    const user = userEvent.setup();
    render(<Sheet rules={CAPPED} people={BIG_PARTY} view={BIG} />);
    const split = screen.getByRole('region', { name: 'The split' });
    expect(within(split).getAllByRole('row').map((r) => r.textContent)).toEqual([
      'WhoShareBonusGets',
      'WrenCapped, 1,781 lost8,000+400ⓘ6,619Keep',
      'Odo8,0008,000',
      `${LONG}8,0008,000`,
      'Pip, half4,0004,000',
      'All28,000+40026,619',
    ]);
    expect(screen.queryByText('Capped: one level at a time. Wren stops at 12,999, one short of level 5.')).toBeNull();
    expect(within(split).getByRole('button', { name: /^Keep: Wren keeps/ }).querySelector('svg')).toBeTruthy();
    await user.click(within(split).getByRole('button', { name: 'Capped: one level at a time. Wren stops at 12,999, one short of level 5.' }));
    const pop = screen.getByRole('dialog', { name: 'Why it is capped' });
    expect(within(pop).getByText('Capped: one level at a time. Wren stops at 12,999, one short of level 5.')).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Close' }));
    expect(screen.getByText('28,000 party XP, 400 from bonuses, 1,781 lost')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Give out 26,619 XP' })).toBeTruthy();
  });

  // Purpose (lu-12; hard rule 10): Keep overrules the cap for this share-out, is pressed while kept, and a second tap
  // caps it again; where-from then says what was kept.
  it('keeps a capped share on Keep, and caps it again on a second tap', async () => {
    const user = userEvent.setup();
    render(<Sheet rules={CAPPED} people={BIG_PARTY} view={BIG} />);
    await user.click(screen.getByRole('button', { name: /^Keep: Wren keeps the 1,781 XP/ }));
    const kept = screen.getByRole('button', { name: /^Kept: Wren keeps 1,781 XP/ });
    expect(kept.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Give out 28,400 XP' })).toBeTruthy();
    expect(screen.queryByText(/lost/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Wren: where Wren’s 8,400 XP comes from' }));
    expect(within(screen.getByRole('dialog', { name: 'Wren’s 8,400 XP' })).getByText('Kept past the one-level limit by the GM: 1,781 XP.')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Wren’s 8,400 XP' })).getByRole('button', { name: 'Got it' }));
    await user.click(kept);
    expect(screen.getByRole('button', { name: 'Give out 26,619 XP' })).toBeTruthy();
  });

  // Purpose (LU10, lu-18, story 55): a character in training loses the share where the pack says so, shown under the
  // name; Keep overrules it for this share-out, and where-from says what was kept.
  it('shows a training loss with Keep, and keeps it on a tap', async () => {
    const user = userEvent.setup();
    render(<Sheet rules={{ ...RULES, trainingLoses: true }} people={[person('Wren', { inTraining: true }), person('Odo')]} />);
    expect(screen.getByText('In training, 128 lost')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Give out 128 XP' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Keep: Wren keeps the 128 XP training would take/ }));
    expect(screen.getByRole('button', { name: /^Kept: Wren keeps 128 XP while training/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Kept while training, 128')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Give out 256 XP' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Wren: where Wren’s 128 XP comes from' }));
    expect(within(screen.getByRole('dialog', { name: 'Wren’s 128 XP' })).getByText('Kept while training by the GM: 128 XP.')).toBeTruthy();
  });

  // Purpose (lu-12): where the pack keeps the rest (`xp.excess: kept`), nothing is capped and no Keep shows.
  it('caps nothing where the pack keeps the rest', () => {
    render(<Sheet rules={{ ...CAPPED, excess: 'kept' }} people={BIG_PARTY} view={BIG} />);
    expect(screen.queryByRole('button', { name: /^Keep/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Give out 28,400 XP' })).toBeTruthy();
  });
});

describe('XP from the GM (#1133 rule 4, R4-44)', () => {
  // Purpose (#1133 rule 4, R4-44): where the GM's XP goes is not a line on the form any more; it opens from the ⓘ.
  it('keeps where the XP goes behind ⓘ', async () => {
    const user = userEvent.setup();
    render(<XpFromGm onClose={() => {}} onAdd={() => {}} />);
    const form = screen.getByRole('dialog', { name: 'XP from the GM' });
    expect(within(form).queryByText('Joins party XP and is shared out with the rest. The log says why.')).toBeNull();
    await user.click(within(form).getByRole('button', { name: 'Joins party XP and is shared out with the rest. The log says why.' }));
    const pop = screen.getByRole('dialog', { name: 'Where this XP goes' });
    expect(within(pop).getByText('Joins party XP and is shared out with the rest. The log says why.')).toBeTruthy();
  });
});
