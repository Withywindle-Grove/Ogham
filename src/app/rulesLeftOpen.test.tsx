// @vitest-environment jsdom
// Rules whose book prefers no choice (`noDefault`), after the start (docs/specs/pick-before-start.md, PB3; brl-2 and
// brl-5; ticket #2546). No screen calls a choice of such a rule "the book's default" or "changed", and Reset leaves it.
// Each test puts it beside a rule with a default, which reads as before. The pack is the invented
// scripts/fixtures/pick-1-river-setting: "Who boards first" is left open, "Reed songs" has the default Off.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import riverFixture from '../../scripts/fixtures/pick-1-river-setting.fixture.json?raw';
import { loadCurrentUser } from '../core/currentUser.ts';
import { readOptions, type Choices } from '../modules/library/options.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import type { RuleSource } from '../modules/library/ruleGroups.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { RuleChoiceSheet } from '../ui/ruleRows.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { OptionalRules } from './OptionalRules.tsx';
import { AT_DEFAULTS_WORDS, RulesForCampaign } from './RulesForCampaign.tsx';
import { SettingRulesPack } from './SettingRulesPack.tsx';
import { setupText } from './setupText.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const river = (() => {
  const read = readPackJson(riverFixture);
  if (!read.ok) throw new Error(read.message);
  return read.pack.entries;
})();
const rules = readOptions(river);
const RESET = "Reset to the books' defaults";

let world: FakeWorld;
let campaignId: string;

beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  const gm = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(gm);
  campaignId = world.addCampaign('The Mire Road', gm);
  world.tables.packs.push({ id: 'pack-river', owner_user_id: gm, campaign_id: null, name: 'River', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-12-01T12:00:00Z' });
  for (const { packEntryId, name, data } of river.filter((e) => e.kind === 'option')) {
    world.tables.library_entries.push({ id: `e-${packEntryId}`, pack_id: 'pack-river', kind: 'option', pack_entry_id: packEntryId, name, data: { ...data, changeLater: 'warn' } });
  }
});

afterEach(cleanup);

const campaign = (): OpenCampaign => ({ id: campaignId, name: 'The Mire Road', role: 'gm', line: null });
const stored = () => world.tables.campaign_packs[0]!.option_choices as Choices;

/** The GM's Rules for this campaign with the River pack's group open, these choices stored. */
async function openRules(choices: Choices) {
  world.tables.campaign_packs.push({ id: 'link-river', campaign_id: campaignId, pack_id: 'pack-river', pack_name: 'River', option_choices: choices, priority: 1 });
  const user = await loadCurrentUser(world.db);
  if (!user) throw new Error('not signed in');
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        <RulesForCampaign db={world.db} user={user} campaign={campaign()} />
      </CampaignLog>
    </ToastHost>,
  );
  const tapper = userEvent.setup();
  await tapper.click(await screen.findByRole('button', { name: /^Optional rules: River/ }));
  return tapper;
}
const row = (name: string) => screen.getByRole('group', { name });

describe('Rules for this campaign', () => {
  // Purpose: a rule left open never says "changed" and is not counted, while a rule with a default says both.
  it('counts and marks only the rule that has a default', async () => {
    await openRules({ 'ferry-order': 'lots', 'lost-current': 'secret', 'reed-songs': 'on' });
    expect(screen.getByRole('button', { name: /^Optional rules: River/ }).textContent).toContain('4 rules, 1 changed');
    expect(row('Who boards first').textContent).not.toMatch(/changed|the book:/);
    expect(row('Reed songs').textContent).toContain('changed (the book: Off)');
  });

  // Purpose: the ⓘ names the book's default only for a rule that has one.
  it("says the book's default in the ⓘ of a rule with a default only", async () => {
    const tapper = await openRules({});
    await tapper.click(within(row('What fits in the hold')).getByRole('button', { name: 'About What fits in the hold' }));
    const open = await screen.findByRole('dialog', { name: 'What fits in the hold' });
    expect(within(open).getByText('Count the baskets')).toBeTruthy();
    expect(open.textContent).not.toContain('default');
    await tapper.click(within(open).getByRole('button', { name: 'Close' }));
    await tapper.click(within(row('Reed songs')).getByRole('button', { name: 'About Reed songs' }));
    expect((await screen.findByRole('dialog', { name: 'Reed songs' })).textContent).toContain("Off, the book's default");
  });

  // Purpose: the list of choices behind the ▾ takes the same mark.
  it("says the book's default in the list of choices only where there is one", () => {
    const [hold, , , songs] = rules;
    const sheet = (rule: (typeof rules)[number], defaultChoice: string | undefined) => (
      <RuleChoiceSheet name={rule.name} choices={rule.choices} current={rule.choices[0]!.id} defaultChoice={defaultChoice} onChoose={() => {}} onClose={() => {}} />
    );
    const { rerender } = render(sheet(hold!, undefined));
    expect(screen.getByRole('dialog').textContent).not.toContain('default');
    rerender(sheet(songs!, 'off'));
    expect(screen.getByRole('dialog').textContent).toContain("Off, the book's default");
  });

  // Purpose: Reset puts a rule with a default back and asks about that one alone; the rule left open stays as picked, unnamed.
  it('leaves an open rule as picked on Reset, and does not name it', async () => {
    const tapper = await openRules({ 'ferry-order': 'lots', 'reed-songs': 'on' });
    await tapper.click(screen.getByRole('button', { name: RESET }));
    const question = await screen.findByRole('dialog', { name: `${RESET}?` });
    expect(question.textContent).toContain('Reed songs');
    expect(question.textContent).not.toContain('Who boards first');
    await tapper.click(within(question).getByRole('button', { name: /^Reset/ }));
    await waitFor(() => expect(stored()['reed-songs']).toBe('off'));
    expect(stored()['ferry-order']).toBe('lots');
  });

  // Purpose: with only open rules moved there is nothing to reset: it says so, and writes nothing.
  it('says there is nothing to reset when only open rules were picked', async () => {
    const tapper = await openRules({ 'ferry-order': 'lots', 'lost-current': 'secret' });
    await tapper.click(screen.getByRole('button', { name: RESET }));
    expect(await screen.findByText(AT_DEFAULTS_WORDS)).toBeTruthy();
    expect(world.tables.events.some((e) => e.type === 'rules.setOptions')).toBe(false);
  });
});

describe('Copy the set-up', () => {
  const source = (choices: Choices): RuleSource => ({ packId: 'river', name: 'River', shortName: 'River', kind: 'setting', rules, choices });
  const text = (choices: Choices, otherWay?: { ruleIds: string[]; words: string }) =>
    setupText({ campaignName: 'The Mire Road', packs: [], appGroups: [], fixedLevel: 1, sources: [source(choices)], otherWay }).split('\n\n').slice(3).join('\n\n').trim();

  // Purpose: an open rule stands with its choice under words of its own, never as changed from the book or as the book has it.
  it('lists the open rules with their choices, apart from the changed ones and the rest', () => {
    expect(text({ 'ferry-order': 'lots', 'reed-songs': 'on' })).toBe(
      ['Optional rules changed from the book', '- Reed songs: On', '', 'Optional rules the book leaves open', '- What fits in the hold: Count the baskets', '- Who boards first: Draw lots', '- Losing the current: The crew is told at once'].join('\n'),
    );
  });

  // Purpose: an open rule stays under those words also when the campaign counts load another way (#2100).
  it('keeps an open rule there when the campaign counts load another way', () => {
    const said = text({}, { ruleIds: ['hold-room'], words: 'By hand' });
    expect(said).toContain('Optional rules changed from the book\n- None');
    expect(said).toContain('Optional rules the book leaves open\n- What fits in the hold: By hand');
    expect(said).toContain('Optional rules as the book has them\n- Reed songs: Off');
  });
});

describe("a pack's rules under Setting rules", () => {
  // Purpose: the count and "changed from default" leave out an open rule, also one whose load is counted another way.
  it('says changed from default only for a rule that has one', async () => {
    const user = (await loadCurrentUser(world.db))!;
    const link = { id: 'link-river', packId: 'pack-river', name: 'River', version: '0.1', optionChoices: { 'ferry-order': 'lots', 'reed-songs': 'on' } };
    render(
      <SettingRulesPack
        db={world.db}
        user={user}
        campaign={campaign()}
        link={link as unknown as Parameters<typeof SettingRulesPack>[0]['link']}
        otherWay={{ ruleIds: ['hold-room'], words: 'By hand' }}
        entries={river.map((e) => ({ ...e, id: `e-${e.packEntryId}`, packId: 'pack-river' })) as unknown as Parameters<typeof SettingRulesPack>[0]['entries']}
        attached={[]}
        own={undefined}
        busy={false}
        run={async () => true}
        layouts={{ offer: null, onOffer: () => {}, onUse: () => {}, onCancel: () => {} }}
        fieldsVersion={0}
        onUpdateFile={() => {}}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Optional rules, 1 changed' }));
    const said = within(screen.getByRole('group', { name: 'Optional rules for River' })).getAllByRole('listitem').map((li) => li.textContent);
    expect(said).toEqual(['What fits in the hold By hand', 'Who boards first Draw lots', 'Losing the current The crew is told at once', 'Reed songs On, changed from default']);
  });
});

describe('adding a pack to a running campaign', () => {
  // Purpose: an open rule has no "Default: …" line, it is not counted, and Use all defaults leaves it as picked.
  it('marks, counts and puts back only the rules that have a default', async () => {
    const onChange = vi.fn();
    render(<OptionalRules options={rules} choices={{ 'ferry-order': 'lots', 'reed-songs': 'on' }} attaching onChange={onChange} />);
    expect(row('Who boards first').textContent).not.toMatch(/default/i);
    expect(row('Reed songs').textContent).toContain('Default: Off');
    expect(screen.getByText('1 choice changed from the defaults')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Use all defaults' }));
    expect(onChange).toHaveBeenCalledWith({ 'hold-room': 'baskets', 'ferry-order': 'lots', 'lost-current': 'told', 'reed-songs': 'off' });
  });

  // Purpose: the question before Use all defaults names only the rule it changes.
  it('does not name an open rule in the question', async () => {
    const asksFirst = rules.map((r) => ({ ...r, changeLater: 'warn' as const }));
    render(<OptionalRules options={asksFirst} choices={{ 'ferry-order': 'lots', 'reed-songs': 'on' }} attaching={false} onChange={() => {}} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Use all defaults' }));
    const question = screen.getByRole('alertdialog', { name: 'Use all defaults?' });
    expect(question.textContent).toContain('This changes Reed songs.');
    expect(question.textContent).not.toContain('Who boards first');
  });
});
