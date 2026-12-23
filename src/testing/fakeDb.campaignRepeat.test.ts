// The stand-in database's new campaign (#1607), like public.create_campaign in 20261225080000_db_1607_requests_seen.sql:
// the same request sent again gives back the campaign it made. The real database's test:
// supabase/tests/db-1607-requests-seen.test.ts. Invented content.
import { describe, expect, it } from 'vitest';
import { createCampaign } from '../core/campaignCommands.ts';
import type { CurrentUser } from '../core/commands.ts';
import { taggedDb } from '../core/eventTags.ts';
import { createFakeDb } from './fakeDb.ts';

const world = () => {
  const stand = createFakeDb();
  const gm = stand.addPerson('gm@echo.example', 'Priya');
  stand.signInAs(gm);
  const send = async (requestId: string, name = 'The Late Echo') => {
    const done = await createCampaign.run(taggedDb(stand.db, { type: 'campaign.create', level: 'simple', requestId }), { id: gm } as CurrentUser, { name });
    if (!done.ok) throw new Error(done.message);
    return done.value;
  };
  return { stand, send };
};

describe("the stand-in's new campaign", () => {
  // Purpose: a request sent again after a lost answer makes no second campaign, and answers with the first.
  it('sent twice under one request id is made once', async () => {
    const { stand, send } = world();
    const first = await send('request-1');
    expect(await send('request-1')).toBe(first);
    expect(stand.tables.campaigns).toHaveLength(1);
  });

  // Purpose: two requests of the same name are two campaigns: only the request id marks a repeat.
  it('sent under two request ids is made twice', async () => {
    const { stand, send } = world();
    expect(await send('request-1')).not.toBe(await send('request-2'));
    expect(stand.tables.campaigns).toHaveLength(2);
  });
});
