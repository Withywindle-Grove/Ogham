// What a hook's Send passes to send_hook (review of #848, Important 1; hard rule 5): the GM's send box starts filled
// with the hook's text and pays as loadCalls reads them (CallsToAdventure.tsx, `wordsFor`), so those two come from the
// part players may read. A field the hook's gmOnly list names is left out, as on main. Invented content only.
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadCalls } from './callsToAdventure.ts';

/** A campaign with one adventure whose one hook keeps its text, pays and giver in its hidden part, as the database splits it. */
function setUp() {
  const world = createFakeDb();
  const gmId = world.addPerson('gm@weirs.example', 'Priya');
  const campaign = world.addCampaign('The Eel Weirs', gmId);
  world.tables.packs.push({ id: 'weirs', owner_user_id: gmId, campaign_id: null, name: 'The eel weirs', kind: 'adventure', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-weirs', campaign_id: campaign, pack_id: 'weirs', option_choices: {}, priority: 1 });
  // The readable part keeps neither the hidden fields nor the list; the hidden part holds both (private.hidden_keys).
  world.tables.library_entries.push({ id: 'e-lantern', pack_id: 'weirs', kind: 'adventureHook', pack_entry_id: 'lantern', name: 'The lost lantern', data: { order: 0 } });
  world.tables.library_entry_secrets.push({
    id: 'e-lantern',
    pack_id: 'weirs',
    data: { gmOnly: ['text', 'pays', 'giver'], text: 'The Lantern Warden is the bog lurker.', pays: 'The Warden’s hoard', giver: { name: 'Marda', role: 'sluice-keeper', place: '3 The Sluice' } },
  });
  world.signInAs(gmId);
  return { world, campaign };
}

describe("a hook's send words come from the part players may read (review of #848, Important 1)", () => {
  // Purpose: when a pack hides a hook's text and pays, the words the GM's Send would pass (the hook's text and pays as
  // read) hold neither, so a player never receives them from a send the GM did not edit.
  it('leaves the hidden text and pays out of the send words', async () => {
    const { world, campaign } = setUp();
    const lantern = (await loadCalls(world.db, campaign))!.adventures[0]!.hooks[0]!;
    expect({ body: lantern.text, pays: lantern.pays }).toEqual({ body: '', pays: '' });
  });

  // Purpose: only what Send passes comes from the readable part; the giver, hidden the same way, still reads for the GM
  // on the hook's row (Francis, 9 Dec: a GM screen shows a pack's GM-only facts where such facts already show).
  it('still reads the hidden giver for the GM', async () => {
    const { world, campaign } = setUp();
    const lantern = (await loadCalls(world.db, campaign))!.adventures[0]!.hooks[0]!;
    expect(lantern.giver).toEqual({ name: 'Marda', role: 'sluice-keeper', place: '3 The Sluice' });
  });
});
