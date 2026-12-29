// @vitest-environment jsdom
// Whether the person who makes a character is still in the campaign (#2453; StillIn.tsx). Invented names.
//   Purpose: a removal and its Undo close together make two asks. When the older one is answered last, the page stays
//   as the newer one says. An ask with no answer changes nothing.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { listenToCampaign } from '../core/storeTicks.ts';
import type { Db } from '../core/supabase.ts';
import { StillIn } from './StillIn.tsx';

vi.mock('../core/currentUser.ts', () => ({ loadCurrentUser: vi.fn() }));
vi.mock('../core/storeTicks.ts', async (original) => ({ ...(await original<typeof import('../core/storeTicks.ts')>()), listenToCampaign: vi.fn() }));

const isIn: CurrentUser = { id: 'sam', roles: { heron: 'player' } };
const isOut: CurrentUser = { id: 'sam', roles: {} };
let answers: { give: (user: CurrentUser) => void; fail: () => void }[];
let back: () => void;

beforeEach(() => {
  answers = [];
  vi.mocked(loadCurrentUser).mockImplementation(() => new Promise((give, fail) => answers.push({ give, fail: () => fail(new Error('no line')) })));
  vi.mocked(listenToCampaign).mockImplementation((_db, _campaign, _ticked, returned) => {
    back = returned;
    return () => undefined;
  });
  render(
    <StillIn db={{} as Db} user={isIn} campaignId="heron" onGo={() => undefined}>
      <p>Your scores</p>
    </StillIn>,
  );
});
afterEach(cleanup);

it('an older answer that comes last does not replace the newer one', async () => {
  back();
  back();
  await act(async () => answers[1]!.give(isIn));
  await act(async () => answers[0]!.give(isOut));
  expect(screen.getByText('Your scores')).toBeTruthy();
});

it('the newest answer empties the page, and a failed ask after it changes nothing', async () => {
  back();
  await act(async () => answers[0]!.give(isOut));
  expect(screen.getByText('You can no longer see this.')).toBeTruthy();
  back();
  await act(async () => answers[1]!.fail());
  expect(screen.getByText('You can no longer see this.')).toBeTruthy();
});
