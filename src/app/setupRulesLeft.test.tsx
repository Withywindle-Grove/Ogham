// @vitest-environment jsdom
// A new campaign's step 3 with a shared topic that its winning pack leaves open (docs/specs/pick-before-start.md, PB1;
// ticket #2545). Invented packs only: River leaves the topic open (`noDefault`), Delta has a default for it.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readOptions, type Choices } from '../modules/library/options.ts';
import type { RuleSource } from '../modules/library/ruleGroups.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { SetupRulesStep } from './SetupRulesStep.tsx';

afterEach(cleanup);

const source = (packId: string, data: Record<string, unknown>, choices: Choices): RuleSource => ({
  packId,
  name: `${packId} rules`,
  shortName: packId,
  kind: 'setting',
  rules: readOptions([{ kind: 'option', packEntryId: `${packId}-hold`, name: `${packId} hold`, data: { ruleKey: 'hold', default: 'count', choices: [{ id: 'count', name: 'Count' }, { id: 'weigh', name: 'Weigh' }], ...data } }]),
  choices,
});
const nothing = () => undefined;
const show = (riverChoices: Choices) =>
  render(
    <ToastHost>
      <SetupRulesStep
        sources={[source('Delta', {}, { 'Delta-hold': 'count' }), source('River', { noDefault: true }, riverChoices)]}
        noPacks={false}
        onChoices={nothing}
        onReset={nothing}
        onBack={nothing}
        onCreate={nothing}
        busy={false}
        counter={{ at: 3, of: 3 }}
      />
    </ToastHost>,
  );

describe('a shared topic left open', () => {
  // Purpose: while nothing is picked for the topic, the other pack's row says so; it never names the default as a decision.
  it("says on the other pack's row that nothing is picked yet", () => {
    show({});
    expect(screen.getByText('Decided above: nothing picked yet')).toBeTruthy();
  });

  // Purpose: once a choice is stored, also one that equals the default, the other pack's row names it.
  it('names the choice once it is stored', () => {
    show({ 'River-hold': 'count' });
    expect(screen.getByText('Decided above: River, Count')).toBeTruthy();
  });
});
