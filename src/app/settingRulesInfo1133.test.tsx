// @vitest-environment jsdom
// #1133 C, group a (Francis, 2026-12-19: "take your advice" on the list's rows R3-29 and R4-18): the GM's
// Add more setting rules and its optional rules step. Invented names only. What it checks:
//   * Add more setting rules: where they come from opens from the ⓘ beside the heading, not from a line on the screen;
//   * the optional rules step: Add to this campaign and Cancel draw their icons at the left of their words.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { ChooseOptions, SettingRulesAdd } from './SettingRulesAdd.tsx';

afterEach(cleanup);

const FROM = 'From your library, or import a JSON or Markdown file. Newer additions sit on top, under any homebrew.';

describe('#1133 C, group a', () => {
  // Purpose (R4-18): Add more setting rules says where they come from only from the ⓘ beside its heading.
  it('opens where the setting rules come from from the ⓘ beside Add more setting rules', async () => {
    const user = userEvent.setup();
    render(<SettingRulesAdd notYetAttached={[]} busy={false} onAdd={() => {}} onFile={() => {}} />);
    expect(screen.getByText('Add more setting rules')).toBeTruthy();
    expect(screen.queryByText(FROM)).toBeNull();
    await user.click(screen.getByRole('button', { name: FROM }));
    expect(within(screen.getByRole('dialog', { name: 'Add more setting rules' })).getByText(FROM)).toBeTruthy();
  });

  // Purpose (R3-29): the optional rules step's two buttons each draw their icon at the left of their words.
  it('draws Add to this campaign and Cancel with their icons', () => {
    render(
      <ChooseOptions
        choosing={{ packId: 'fen', name: 'Fen Rules', entries: [], options: [], choices: {}, imported: false }}
        busy={false}
        problem={null}
        onChange={() => {}}
        onAdd={() => {}}
        onCancel={() => {}}
      />,
    );
    for (const name of ['Add to this campaign', 'Cancel']) {
      expect(screen.getByRole('button', { name }).firstElementChild?.tagName.toLowerCase()).toBe('svg');
    }
  });
});
