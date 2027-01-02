// @vitest-environment jsdom
// The optional rules' rows (06 Components: Optional rules list; ruling tf-2, tf-3, tf-5, 2026-11-03). Invented rules.
//   * up to 3 short choices are a segmented control, the description behind ⓘ; 4, or a long label, the ▾ button
//     showing the current choice and its place ("3 of 4"), opening the choices' pop-up;
//   * "changed (the book: …)" shows at once when a rule isn't at its default;
//   * a source group shows every rule (no Show all), the changed first; rows hold their place while it stays open and
//     re-sort when it is folded and opened again;
//   * a rule card folds to one line while a choice counts and starts open while none does or a new one waits (rc-fold).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PickMember } from '../modules/library/supplementList.ts';
import { ToastHost } from './ToastHost.tsx';
import { heldOrder, PickListRow, RuleClashCallout, RuleKeyCard, RulePresetPreview, RuleRow, RuleSourceGroup, segmentLabels, switchChoices, type RuleChoice } from './ruleRows.tsx';

afterEach(cleanup);

const TIES: RuleChoice[] = [
  { id: 'again', name: 'Roll again until someone wins', short: 'Roll again', notes: 'Both sides roll once more.' },
  { id: 'same', name: 'Both sides act at the same time', short: 'Same time' },
  { id: 'party', name: 'The party acts first', short: 'Party wins' },
];

describe('segment labels (tf-3)', () => {
  it('2 or 3 choices with short labels (or short names) are segments; 4, or a long label without short, are not', () => {
    expect(segmentLabels(TIES)).toEqual(['Roll again', 'Same time', 'Party wins']);
    expect(segmentLabels([{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }])).toEqual(['On', 'Off']);
    expect(segmentLabels([...TIES, { id: 'gm', name: 'GM', short: 'GM' }])).toBeNull();
    expect(segmentLabels([{ id: 'a', name: 'Ascending armour class' }, { id: 'd', name: 'Descending' }])).toBeNull();
    expect(segmentLabels([{ id: 'only', name: 'Only' }])).toBeNull();
  });
});

describe('a rule row', () => {
  it('3 short choices: a segmented control; the description waits behind ⓘ with each choice in words', async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    render(<RuleRow name="Initiative ties" about="What happens when initiative rolls tie." source="Fen Rules, can change at any time" choices={TIES} current="again" defaultChoice="again" onChoose={onChoose} />);
    const segments = within(screen.getByRole('group', { name: 'Choose Initiative ties' }));
    expect(segments.getAllByRole('button').map((b) => b.textContent)).toEqual(['Roll again', 'Same time', 'Party wins']);
    expect(segments.getByRole('button', { name: 'Roll again' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('What happens when initiative rolls tie.')).toBeNull();
    await user.click(segments.getByRole('button', { name: 'Same time' }));
    expect(onChoose).toHaveBeenCalledWith('same');
    await user.click(screen.getByRole('button', { name: 'About Initiative ties' }));
    const about = within(screen.getByRole('dialog', { name: 'Initiative ties' }));
    expect(about.getByText('What happens when initiative rolls tie.')).toBeTruthy();
    expect(about.getByText('Both sides act at the same time')).toBeTruthy();
  });

  // Purpose: the ▾ button says the chosen way's own place among them, not always the first (57-3), to a screen reader too.
  it('4 choices: the ▾ button with the current choice and "3 of 4", opening the pop-up; the description stays on the row', async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    const four = [...TIES, { id: 'gm', name: 'The GM decides', short: 'GM decides' }];
    render(<RuleRow name="Initiative ties" about="What happens when initiative rolls tie." source="Fen Rules" choices={four} current="party" defaultChoice="again" onChoose={onChoose} />);
    expect(screen.getByText('What happens when initiative rolls tie.')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Initiative ties: The party acts first, 3 of 4. Change' });
    expect(button.textContent).toBe('The party acts first3 of 4▾');
    await user.click(button);
    await user.click(within(screen.getByRole('dialog', { name: 'Initiative ties' })).getByRole('button', { name: /^The GM decides/ }));
    expect(onChoose).toHaveBeenCalledWith('gm');
  });

  // Purpose (#552; 62-5): over the ▾ button the description and the page make one run of words, so a phone can set them on
  // one line: a space between them, and a full stop (drawn on a phone only) where the description ends without a mark.
  it.each([
    ['What happens when rolls tie.', 'What happens when rolls tie. p. 9', 0],
    ['What happens when rolls tie', 'What happens when rolls tie. p. 9', 1],
  ])('the description and the page are one run of words: %s', (about, words, stops) => {
    render(<RuleRow name="Initiative ties" about={about} source="p. 9" choices={[...TIES, { id: 'gm', name: 'The GM decides' }]} current="again" defaultChoice="again" onChoose={() => undefined} />);
    expect(screen.getByText('p. 9').parentElement?.textContent).toBe(words);
    expect(document.querySelectorAll('.rule-row__stop')).toHaveLength(stops);
  });

  it('a long label without short: the ▾ button with "1 of 2"', () => {
    render(<RuleRow name="Armour class" source="Fen Rules" choices={[{ id: 'asc', name: 'Ascending armour class' }, { id: 'desc', name: 'Descending' }]} current="asc" defaultChoice="asc" onChoose={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Armour class: Ascending armour class, 1 of 2. Change' })).toBeTruthy();
  });

  // Purpose: in a setting's chapter a rule the app cannot play says so first, its link last, with no comma to wrap (57-3).
  it('run by hand in a chapter: the words first, the link last', () => {
    render(<RuleRow chapter="phone" name="Two callings at once" source="" choices={[{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }]} current="off" defaultChoice="off" onChoose={() => undefined} manual />);
    expect(screen.getByRole('button', { name: 'Run by hand ›' }).parentElement?.textContent).toBe('The app cannot play it yet. Run by hand ›');
  });

  it('says "changed (the book: …)" when the rule is not at its default, and nothing when it is', () => {
    const { rerender } = render(<RuleRow name="Initiative ties" source="Fen Rules" choices={TIES} current="same" defaultChoice="again" onChoose={() => undefined} />);
    expect(screen.getByRole('group', { name: 'Initiative ties' }).textContent).toContain('Fen Rules, changed (the book: Roll again until someone wins)');
    rerender(<RuleRow name="Initiative ties" source="Fen Rules" choices={TIES} current="again" defaultChoice="again" onChoose={() => undefined} />);
    expect(screen.queryByText('changed')).toBeNull();
  });
});

// sp-14 (C-2 A, ruled at sitting B, 2026-11-30): a two-state rule is the bare Switch beside its ⓘ; segments stay for
// three choices or more, and for two named ways.
describe('a two-state rule is the Switch (sp-14)', () => {
  const ON_OFF: RuleChoice[] = [
    { id: 'off', name: 'Off', notes: 'Lanterns burn as long as the night lasts.' },
    { id: 'on', name: 'On', notes: 'A lantern needs a flask of oil each night.' },
  ];

  // Purpose: only exactly two choices from one pack, one reading on and the other off (by id or name, yes/no too, in
  // either order) are two-state; two named ways, three choices, or two packs' choices are not.
  it('knows a two-state rule by its words, in either order', () => {
    expect(switchChoices(ON_OFF)).toEqual({ on: 'on', off: 'off' });
    expect(switchChoices([{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }])).toEqual({ on: 'on', off: 'off' });
    expect(switchChoices([{ id: 'n', name: 'No' }, { id: 'y', name: 'Yes' }])).toEqual({ on: 'y', off: 'n' });
    expect(switchChoices([{ id: 'yes', name: 'Allowed' }, { id: 'no', name: 'Not allowed' }])).toEqual({ on: 'yes', off: 'no' });
    // By id or name, as ruled (C-2 A): an id alone decides, whatever the names say; one choice that reads both ways does not.
    expect(switchChoices([{ id: 'off', name: 'Dark roads' }, { id: 'on', name: 'Lamps lit' }])).toEqual({ on: 'on', off: 'off' });
    expect(switchChoices([{ id: 'on', name: 'Off' }, { id: 'off', name: 'On' }])).toBeNull();
    expect(switchChoices([{ id: 'off', name: 'Off' }, { id: 'lifted', name: 'Lifted' }])).toBeNull();
    expect(switchChoices([{ id: 'asc', name: 'Ascending' }, { id: 'desc', name: 'Descending' }])).toBeNull();
    expect(switchChoices([...ON_OFF, { id: 'half', name: 'Half' }])).toBeNull();
    expect(switchChoices([{ id: 'on', name: 'On', pack: 'Fen Rules' }, { id: 'off', name: 'Off', pack: 'Reed Zine' }])).toBeNull();
  });

  // Purpose: an on/off rule shows the bare Switch read with the rule's name and its state, not two segments; the
  // description waits behind ⓘ with each choice's notes.
  it('draws the bare Switch named by its row, the description behind ⓘ', async () => {
    const user = userEvent.setup();
    render(<RuleRow name="Lanterns need oil" about="Whether a lantern burns oil." source="Fen Rules, p. 12" choices={ON_OFF} current="off" defaultChoice="off" onChoose={vi.fn()} />);
    const toggle = screen.getByRole('switch', { name: 'Lanterns need oil' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(toggle.querySelector('[data-mark]')?.getAttribute('data-mark')).toBe('cross');
    expect(screen.queryByRole('group', { name: 'Choose Lanterns need oil' })).toBeNull();
    expect(screen.queryByText('Whether a lantern burns oil.')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About Lanterns need oil' }));
    const about = within(screen.getByRole('dialog', { name: 'Lanterns need oil' }));
    expect(about.getByText('Whether a lantern burns oil.')).toBeTruthy();
    expect(about.getByText(/A lantern needs a flask of oil each night/)).toBeTruthy();
  });

  // Purpose: a tap on the Switch chooses the other state, both ways, by the choices' ids.
  it('saves on a tap, on and off', async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<RuleRow name="Slow healing" source="Fen Rules" choices={[{ id: 'y', name: 'Yes' }, { id: 'n', name: 'No' }]} current="n" defaultChoice="n" onChoose={onChoose} />);
    await user.click(screen.getByRole('switch', { name: 'Slow healing' }));
    expect(onChoose).toHaveBeenLastCalledWith('y');
    rerender(<RuleRow name="Slow healing" source="Fen Rules" choices={[{ id: 'y', name: 'Yes' }, { id: 'n', name: 'No' }]} current="y" defaultChoice="n" onChoose={onChoose} />);
    const toggle = screen.getByRole('switch', { name: 'Slow healing' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.querySelector('[data-mark]')?.getAttribute('data-mark')).toBe('tick');
    await user.click(toggle);
    expect(onChoose).toHaveBeenLastCalledWith('n');
  });

  // Purpose: a switched rule away from its default still says "changed (the book: …)" as built.
  it('says "changed (the book: Off)" when on against the book', () => {
    render(<RuleRow name="Lanterns need oil" source="Fen Rules" choices={ON_OFF} current="on" defaultChoice="off" onChoose={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Lanterns need oil' }).textContent).toContain('Fen Rules, changed (the book: Off)');
  });

  // Purpose: a locked two-state rule's Switch stays tappable and says why, choosing nothing (never disabled); the why
  // comes with the row's control, so the pop-up from the button points at it (page 92 part 2, ⚑ 10).
  it('a blocked Switch says why with its control and changes nothing', async () => {
    const onChoose = vi.fn();
    const onBlocked = vi.fn();
    const user = userEvent.setup();
    render(<RuleRow name="Lanterns need oil" source="Fen Rules" choices={ON_OFF} current="off" defaultChoice="off" onChoose={onChoose} blocked="Locked once the campaign starts." onBlocked={onBlocked} />);
    const toggle = screen.getByRole('switch', { name: 'Lanterns need oil' });
    expect(toggle.hasAttribute('disabled')).toBe(false);
    await user.click(toggle);
    expect(onBlocked).toHaveBeenCalledWith('Locked once the campaign starts.', toggle.closest('.rule-row__control'));
    expect(onChoose).not.toHaveBeenCalled();
  });

  // Purpose: three choices keep their segments, and two named ways keep theirs, with no Switch.
  it('three choices and two named ways keep segments', () => {
    render(<RuleRow name="Initiative ties" source="Fen Rules" choices={TIES} current="again" defaultChoice="again" onChoose={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Choose Initiative ties' })).toBeTruthy();
    cleanup();
    render(<RuleRow name="Armour" source="Fen Rules" choices={[{ id: 'asc', name: 'Ascending' }, { id: 'desc', name: 'Descending' }]} current="asc" defaultChoice="asc" onChoose={vi.fn()} />);
    expect(within(screen.getByRole('group', { name: 'Choose Armour' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Ascending', 'Descending']);
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

/** Three on/off rules in one group, the GM toggling them. */
function Group() {
  const [values, setValues] = useState<Record<string, string>>({ oil: 'off', heal: 'on', reroll: 'off' });
  const [open, setOpen] = useState(true);
  const names: Record<string, string> = { oil: 'Lanterns need oil', heal: 'Slow healing', reroll: 'Re-roll hit points' };
  const rows = Object.keys(names).map((id) => ({
    id,
    changed: values[id] !== 'off',
    row: (
      <RuleRow
        key={id}
        name={names[id]!}
        source="Fen Rules"
        choices={[{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }]}
        current={values[id]!}
        defaultChoice="off"
        onChoose={(choice) => setValues((v) => ({ ...v, [id]: choice }))}
      />
    ),
  }));
  return <RuleSourceGroup title="Fen Rules" count="3 rules" open={open} onToggle={() => setOpen((o) => !o)} rows={rows} />;
}

describe('a source group (tf-2, tf-5)', () => {
  const order = () => [...document.querySelectorAll('.rule-row')].map((r) => r.getAttribute('aria-label'));

  it('toggling a rule leaves every row where it was until the group is folded and opened again', async () => {
    const user = userEvent.setup();
    render(<Group />);
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(order()).toEqual(['Slow healing', 'Lanterns need oil', 'Re-roll hit points']);
    await user.click(screen.getByRole('switch', { name: 'Re-roll hit points' }));
    await user.click(screen.getByRole('switch', { name: 'Slow healing' }));
    expect(order()).toEqual(['Slow healing', 'Lanterns need oil', 'Re-roll hit points']);
    expect(within(screen.getByRole('group', { name: 'Re-roll hit points' })).getByText('changed')).toBeTruthy();
    const head = screen.getByRole('button', { name: /^Fen Rules/ });
    await user.click(head);
    await user.click(head);
    expect(order()).toEqual(['Re-roll hit points', 'Lanterns need oil', 'Slow healing']);
  });

  it('held order: kept ids in place, gone ones dropped, new ones at the end', () => {
    const rows = [
      { id: 'a', changed: false, row: null },
      { id: 'b', changed: true, row: null },
      { id: 'c', changed: false, row: null },
    ];
    expect(heldOrder(rows, null)).toEqual(['b', 'a', 'c']);
    expect(heldOrder(rows, ['c', 'x', 'a'])).toEqual(['c', 'a', 'b']);
  });
});

// of-1: an overlay's option that extends a base option is one row, its choices labelled with each pack.
describe('a rule another pack extends (of-1)', () => {
  const CARRY: RuleChoice[] = [
    { id: 'none', name: 'Not tracked', short: 'Not tracked', pack: 'Fen Rules' },
    { id: 'coin', name: 'By coin weight', short: 'Coin weight', pack: 'Fen Rules' },
    { id: 'slot', name: 'Reed slots', short: 'Reed slots', pack: 'Reed zine', notes: 'Count reed bundles.' },
  ];

  // Purpose: three short choices from two packs aren't segments (the pack labels would be lost): the row is the ▾
  // button, and the current choice from the overlay names its pack.
  it('is never a segmented control, and names the pack of an overlay choice in use', () => {
    expect(segmentLabels(CARRY)).toBeNull();
    render(<RuleRow name="Carrying" source="Fen Rules" choices={CARRY} current="slot" defaultChoice="none" onChoose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Carrying: Reed slots, Reed zine, 3 of 3. Change' })).toBeTruthy();
  });

  // Purpose: the choices pop-up shows each pack's name with its choices under it, and one tap on the overlay's
  // choice chooses it for the base option.
  it("lists each pack's choices under its name; a tap chooses", async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    render(<RuleRow name="Carrying" source="Fen Rules" choices={CARRY} current="none" defaultChoice="none" onChoose={onChoose} />);
    await user.click(screen.getByRole('button', { name: 'Carrying: Not tracked, 1 of 3. Change' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Carrying' }));
    expect(within(sheet.getByRole('group', { name: 'Fen Rules' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Fen Rules, Not tracked', 'Fen Rules, By coin weight']);
    await user.click(within(sheet.getByRole('group', { name: 'Reed zine' })).getByRole('button', { name: 'Reed zine, Reed slots' }));
    expect(onChoose).toHaveBeenCalledWith('slot');
  });

  // Purpose: a rule whose choices all come from one pack shows no pack names (as before).
  it('shows no pack names for a rule no other pack extends', async () => {
    const user = userEvent.setup();
    const four = [...TIES, { id: 'gm', name: 'The GM decides', short: 'GM decides' }];
    render(<RuleRow name="Initiative ties" source="Fen Rules" choices={four} current="again" defaultChoice="again" onChoose={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /^Initiative ties: / }));
    expect(within(screen.getByRole('dialog', { name: 'Initiative ties' })).queryByRole('group', { name: 'Fen Rules' })).toBeNull();
  });
});

// rc-fold (Francis, 2026-11-20: "it takes up too much screen real estate and never closes"): a rule card folds as the
// groups around it do, to one line naming the topic and the choice that counts with its pack.
describe('a rule card folds (rc-fold)', () => {
  const packs = (ticked: string | null, onPick = vi.fn()) => [
    { label: 'Fen Rules', choices: TIES.slice(0, 2), ticked, onPick },
    { label: 'Reed Zine', choices: [{ id: 'gm', name: 'The GM decides' }], ticked: null, onPick },
  ];

  // Purpose: with a choice in force the card shows one folded line, naming the topic, the choice and its pack, and
  // none of the choices, and no box (Francis's fix 1, 2026-11-20: a plain row like the groups above).
  it('is folded to one line while a choice counts, without its box', () => {
    const { container } = render(<RuleKeyCard topic="initiative ties" packs={packs('again')} />);
    const line = screen.getByRole('button', { name: 'Initiative ties, Roll again until someone wins (Fen Rules)' });
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(line.textContent).toBe('▸Initiative ties, Roll again until someone wins (Fen Rules)');
    expect(screen.queryByRole('group', { name: 'Choice for initiative ties' })).toBeNull();
    expect(screen.queryByText(/packs offer it/i)).toBeNull();
    expect(container.querySelector('.creation-callout')).toBeNull();
  });

  // Purpose: a tap on the folded line opens the card's box without the topic again (fix 2) and without "Two packs offer
  // it; one choice counts." (behind the ⓘ beside the line since #1133 C, R4-30), then every pack's every choice; a pick
  // inside doesn't fold it; a second tap closes it.
  it('opens on a tap, showing every choice, and closes again', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<RuleKeyCard topic="initiative ties" packs={packs('again', onPick)} />);
    await user.click(screen.getByRole('button', { name: /^Initiative ties, / }));
    const box = screen.getByRole('group', { name: 'Choice for initiative ties' });
    const card = within(box);
    expect(box.querySelector('.creation-callout__text')).toBeNull();
    expect(box.textContent).not.toMatch(/packs offer it/i);
    expect(box.textContent).not.toMatch(/initiative ties/i);
    expect(card.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Fen Rules, Roll again until someone wins',
      'Fen Rules, Both sides act at the same time',
      'Reed Zine, The GM decides',
    ]);
    const gm = card.getByRole('button', { name: 'Reed Zine, The GM decides' });
    await user.click(gm);
    // The tapped button comes with the pick, for a refusal's pop-up from the button (page 92 part 2, ⚑ 10).
    expect(onPick).toHaveBeenCalledWith('gm', gm);
    expect(screen.getByRole('group', { name: 'Choice for initiative ties' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Initiative ties, / }));
    expect(screen.queryByRole('group', { name: 'Choice for initiative ties' })).toBeNull();
  });

  // Purpose: with no choice in force the card starts open (the GM has something to pick), its line saying so, and
  // the GM can still fold it.
  it('is open while no choice counts', async () => {
    const user = userEvent.setup();
    render(<RuleKeyCard topic="initiative ties" packs={packs(null)} />);
    const line = screen.getByRole('button', { name: 'Initiative ties, nothing picked yet' });
    expect(line.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('group', { name: 'Choice for initiative ties' })).toBeTruthy();
    await user.click(line);
    expect(screen.queryByRole('group', { name: 'Choice for initiative ties' })).toBeNull();
  });

  // Purpose: where the GM is meant to pick (the new campaign's step, fix 3) the card starts open even with a choice in
  // force, and still folds.
  it('starts open where the GM is meant to pick', async () => {
    const user = userEvent.setup();
    render(<RuleKeyCard topic="initiative ties" packs={packs('again')} startOpen />);
    const line = screen.getByRole('button', { name: 'Initiative ties, Roll again until someone wins (Fen Rules)' });
    expect(line.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('group', { name: 'Choice for initiative ties' })).toBeTruthy();
    await user.click(line);
    expect(screen.queryByRole('group', { name: 'Choice for initiative ties' })).toBeNull();
  });

  // Purpose: a "New choice for <topic>" waiting for the GM's confirm starts open with every offer; its line names the
  // choice that counts now with its pack, and folds it.
  it('the New choice card is open while it waits, and folds', async () => {
    const user = userEvent.setup();
    const offers = [
      { label: 'Reed Zine, The GM decides', onOpen: vi.fn() },
      { label: 'Fen Rules, Roll again until someone wins', onOpen: vi.fn() },
    ];
    render(<RuleClashCallout title="New choice for initiative ties" topic="initiative ties" now={{ pack: 'Fen Rules', choice: 'Roll again until someone wins' }} offers={offers} />);
    const line = screen.getByRole('button', { name: 'New choice for initiative ties, Roll again until someone wins (Fen Rules)' });
    expect(line.getAttribute('aria-expanded')).toBe('true');
    const box = screen.getByRole('group', { name: 'New choice for initiative ties' });
    const card = within(box);
    // The line stands behind the ⓘ beside the card's line (#1133 C, R4-30), not in the box.
    expect(box.textContent).not.toMatch(/packs offer it/i);
    expect(card.getAllByRole('button').map((b) => b.textContent)).toEqual(['Reed Zine, The GM decides', 'Fen Rules, Roll again until someone wins']);
    expect(card.getByText('Now: Fen Rules, Roll again until someone wins (on top).')).toBeTruthy();
    await user.click(line);
    expect(screen.queryByRole('group', { name: 'New choice for initiative ties' })).toBeNull();
  });
});

describe('a pick list (C3; 56-2)', () => {
  const KIN: PickMember[] = [
    { id: 'lantern', name: 'Lantern Warden', source: 'Reed Zine 3', about: 'Keeps the lamps on the causeway.', allowed: false },
    { id: 'mire', name: 'Mire-dancer', source: 'Reed Zine 3', about: '', allowed: false },
    { id: 'stone', name: 'Stone-sleeper', source: 'Reed Zine 4', about: '', allowed: false },
    { id: 'toad', name: 'Toad-speaker', source: 'Reed Zine 4', about: '', allowed: true },
  ];

  // Purpose (#449; 60-7): the row names the first two members off and in use, in the list's order; from the third on one
  // last line counts the rest, so the row stays short. A member allowed is never among them.
  it.each([
    [2, ['Kin 1 is off and used by 1 character', 'Kin 2 is off and used by 1 character']],
    [3, ['Kin 1 is off and used by 1 character', 'Kin 2 is off and used by 1 character', 'and 1 more off and in use']],
    [5, ['Kin 1 is off and used by 1 character', 'Kin 2 is off and used by 1 character', 'and 3 more off and in use']],
  ])('%i members off and in use: at most two lines, then the rest counted', (off, lines) => {
    const members: PickMember[] = Array.from({ length: 6 }, (_, n) => ({ id: `k${n + 1}`, name: `Kin ${n + 1}`, source: '', about: '', allowed: n >= off, usedBy: ['Wren'] }));
    render(<PickListRow name="Kin-classes" members={members} onChange={() => true} />);
    expect([...document.querySelectorAll('.rule-row__used')].map((l) => l.textContent)).toEqual(lines);
  });

  let told: string[] = [];

  /** The row over a list kept as its caller keeps it: each change saved at once, the members following. */
  function Kept({ onSave = () => true, blocked }: { onSave?: (ids: readonly string[], allowed: boolean) => boolean | Promise<boolean>; blocked?: string }) {
    const [allowed, setAllowed] = useState(KIN.filter((m) => m.allowed).map((m) => m.id));
    return (
      <PickListRow
        name="Kin-classes"
        members={KIN.map((m) => ({ ...m, allowed: allowed.includes(m.id) }))}
        blocked={blocked}
        onBlocked={(why) => told.push(why)}
        onChange={(ids, on) => {
          const ok = onSave(ids, on);
          if (ok === true) setAllowed((now) => (on ? [...now, ...ids.filter((id) => !now.includes(id))] : now.filter((id) => !ids.includes(id))));
          return ok;
        }}
      />
    );
  }

  function renderList(props: Parameters<typeof Kept>[0] = {}) {
    told = [];
    const user = userEvent.setup();
    render(
      <ToastHost>
        <Kept {...props} />
      </ToastHost>,
    );
    return user;
  }

  const openList = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: /^Kin-classes: / }));
    return within(screen.getByRole('dialog', { name: 'Kin-classes' }));
  };

  // Purpose: the row says the list's state on its button ("1 of 4 allowed ▾"), and a screen reader hears it with the
  // list's name; the pop-up's head says it again and is read out as it changes; each switch is read with its member's
  // name and state (US 41).
  it('says its state on the row and at the head, to a screen reader too', async () => {
    const user = renderList();
    const button = screen.getByRole('button', { name: 'Kin-classes: 1 of 4 allowed. Change' });
    expect(button.textContent).toBe('1 of 4 allowed▾');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    const sheet = await openList(user);
    expect(sheet.getByText('1 of 4 allowed').getAttribute('aria-live')).toBe('polite');
    expect(sheet.getAllByRole('switch').map((s) => `${s.getAttribute('aria-label')} ${s.getAttribute('aria-checked')}`)).toEqual([
      'Lantern Warden false',
      'Mire-dancer false',
      'Stone-sleeper false',
      'Toad-speaker true',
    ]);
    await user.click(sheet.getByRole('switch', { name: 'Mire-dancer' }));
    expect(sheet.getByText('2 of 4 allowed')).toBeTruthy();
  });

  // Purpose: Allow all and Allow none switch every member at once, each as one save of the members it moves, and the
  // count follows; a tap with nothing to move saves nothing (the button is never disabled).
  it('allows all and none, each one save', async () => {
    const calls: [readonly string[], boolean][] = [];
    const user = renderList({
      onSave: (ids, on) => {
        calls.push([ids, on]);
        return true;
      },
    });
    const sheet = await openList(user);
    await user.click(sheet.getByRole('button', { name: 'Allow all 4' }));
    expect(sheet.getByText('4 of 4 allowed')).toBeTruthy();
    expect(sheet.getAllByRole('switch').every((s) => s.getAttribute('aria-checked') === 'true')).toBe(true);
    await user.click(sheet.getByRole('button', { name: 'Allow all 4' }));
    await user.click(sheet.getByRole('button', { name: 'Allow none' }));
    expect(sheet.getByText('0 of 4 allowed')).toBeTruthy();
    expect(calls).toEqual([
      [['lantern', 'mire', 'stone'], true],
      [['lantern', 'mire', 'stone', 'toad'], false],
    ]);
  });

  // Purpose (#1133 C, R3-23): Allow all and Allow none each draw their icon (the tick, the cancel) at the left of their words.
  it('draws Allow all and Allow none with their icons', async () => {
    const user = renderList({ onSave: () => true });
    const sheet = await openList(user);
    for (const name of ['Allow all 4', 'Allow none']) {
      expect(sheet.getByRole('button', { name }).firstElementChild?.tagName.toLowerCase()).toBe('svg');
    }
  });

  // Purpose: three switches, then closing, give no toast (an on/off control, page 92 part 2, 92-6): the row's count
  // says it and the row glows once; closing a visit that changed nothing leaves the row unlit.
  it('three switches then close: no toast; the count changes and the row glows once', async () => {
    const user = renderList();
    const sheet = await openList(user);
    for (const name of ['Lantern Warden', 'Mire-dancer', 'Stone-sleeper']) await user.click(sheet.getByRole('switch', { name }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Kin-classes: 4 of 4 allowed. Change' })).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByText(/^Allowed/)).toBeNull();
    const row = screen.getByRole('group', { name: 'Kin-classes' });
    expect(row.classList.contains('reveal-glow')).toBe(true);
    await waitFor(() => expect(row.classList.contains('reveal-glow')).toBe(false), { timeout: 2000 });
    const again = await openList(user);
    await user.click(again.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('group', { name: 'Kin-classes' }).classList.contains('reveal-glow')).toBe(false);
  });

  // Purpose: a switch that fails to save goes back, so the screen never says what is not stored (US 36).
  it('puts a switch back when its save fails', async () => {
    const user = renderList({ onSave: () => Promise.resolve(false) });
    const sheet = await openList(user);
    await user.click(sheet.getByRole('switch', { name: 'Lantern Warden' }));
    await waitFor(() => expect(sheet.getByRole('switch', { name: 'Lantern Warden' }).getAttribute('aria-checked')).toBe('false'));
    expect(sheet.getByText('1 of 4 allowed')).toBeTruthy();
  });

  // Purpose: a member's ⓘ opens what it is, over the list (only a member with words to show has one); a blocked list
  // (a retired campaign) says why on a tap and opens nothing (never disabled).
  it("opens a member's ⓘ, and a blocked list says why", async () => {
    const user = renderList();
    await openList(user);
    await user.click(screen.getByRole('button', { name: 'About Lantern Warden' }));
    expect(within(screen.getByRole('dialog', { name: 'Lantern Warden' })).getByText('Keeps the lamps on the causeway.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'About Mire-dancer' })).toBeNull();
    cleanup();
    const again = renderList({ blocked: 'This campaign is retired.' });
    await again.click(screen.getByRole('button', { name: /^Kin-classes: / }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(told).toEqual(['This campaign is retired.']);
  });
});

describe('#1133 C, group a: the rule cards and the presets pop-up', () => {
  const two = [
    { label: 'Fen Rules', ticked: 'again', onPick: vi.fn(), choices: [{ id: 'again', name: 'Roll again' }] },
    { label: 'Reed Zine', ticked: null, onPick: vi.fn(), choices: [{ id: 'gm', name: 'The GM decides' }] },
  ];

  // Purpose (R4-30): a rule two packs offer says "Two packs offer it; one choice counts." only from the ⓘ beside its
  // line, folded or open.
  it('opens "Two packs offer it" from the ⓘ beside a rule card’s line', async () => {
    const user = userEvent.setup();
    render(<RuleKeyCard topic="initiative ties" packs={two} />);
    expect(screen.queryByText(/packs offer it/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Two packs offer it; one choice counts.' }));
    expect(within(screen.getByRole('dialog', { name: 'Initiative ties' })).getByText('Two packs offer it; one choice counts.')).toBeTruthy();
  });

  // Purpose (R4-30): the New choice card's "… one choice counts for the campaign" opens from its ⓘ, not its box.
  it('opens the New choice card’s line from its ⓘ', async () => {
    const user = userEvent.setup();
    const offers = [
      { label: 'Reed Zine, The GM decides', onOpen: vi.fn() },
      { label: 'Fen Rules, Roll again', onOpen: vi.fn() },
    ];
    render(<RuleClashCallout title="New choice for initiative ties" topic="initiative ties" now={{ pack: 'Fen Rules', choice: 'Roll again' }} offers={offers} />);
    expect(screen.queryByText(/packs offer it/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Two packs offer it; one choice counts for the campaign.' }));
    expect(screen.getByRole('dialog', { name: 'New choice for initiative ties' }).textContent).toContain('Two packs offer it; one choice counts for the campaign.');
  });

  // Purpose (R3-24): the presets pop-up's Use and Not now draw their icons at the left of their words.
  it('draws the presets pop-up’s Use and Not now with their icons', () => {
    render(<RulePresetPreview name="Marsh rules" moves={[{ name: 'Lantern oil', from: 'Off', to: 'On' }]} onUse={() => {}} onClose={() => {}} />);
    for (const name of ['Use Marsh rules', 'Not now']) {
      expect(screen.getByRole('button', { name }).firstElementChild?.tagName.toLowerCase()).toBe('svg');
    }
  });
});
