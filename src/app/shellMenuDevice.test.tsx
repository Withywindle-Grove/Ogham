// @vitest-environment jsdom
// Purpose: a screen's own device rows (the GM's "Fold the header when idle" switch, FB-14) show in the drawer's foot
// only, where Francis approved them from a picture (19 Dec 2026), and never in a ⋯ menu, which closes on a switch tap
// (delta review of PR 1381, finding 1). Invented names.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CampaignMenuProvider, ShellMenuItems } from './shellMenu.tsx';

afterEach(cleanup);

describe("the ⋯ menu's This device section inside a campaign", () => {
  it("shows the theme and text size but not the screen's own device rows", () => {
    render(
      <CampaignMenuProvider device={<button type="button">Lantern Warden device row</button>}>
        <ShellMenuItems />
      </CampaignMenuProvider>,
    );
    expect(screen.getByText('This device')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lantern Warden device row' })).toBeNull();
  });
});
