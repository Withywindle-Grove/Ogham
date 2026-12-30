// The fake database leaves out a rules set an option switches off, as the database does (#1994;
// supabase/migrations/20261226000000_fix_1994_rules_set_option_off.sql; its own test is
// supabase/tests/fix-1994-rules-set-option-off.test.ts). Invented content only.
import { describe, expect, it } from 'vitest';
import { createFakeDb } from './fakeDb.ts';

describe('the fake database and a rules set an option switches off', () => {
  // Purpose: while the option of the higher pack's rules set is off, a player reads no other character's alignment (the
  // lower pack keeps it to its owner), and the score only the higher set names is none to ask the GM about; with it on,
  // the reverse.
  it('reads who sees an alignment, and which scores wait for the GM, from the sets in force', async () => {
    for (const choice of ['off', 'on']) {
      const fake = createFakeDb();
      const gm = fake.addPerson('priya@lantern.example', 'Priya');
      const sam = fake.addPerson('sam@lantern.example', 'Sam');
      const jo = fake.addPerson('jo@lantern.example', 'Jo');
      const campaign = fake.addCampaign('The Ash Barrows', gm);
      fake.addMember(campaign, sam, 'player');
      fake.addMember(campaign, jo, 'player');
      const pack = (id: string, priority: number, data: Record<string, unknown>) => {
        fake.tables.packs.push({ id, owner_user_id: gm, name: id, version: '1', kind: 'setting' });
        fake.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, priority, option_choices: { moss: choice }, overrides: {}, created_by: gm });
        fake.tables.library_entries.push({ id: `${id}-rules`, pack_id: id, kind: 'rulesSet', pack_entry_id: `${id}-rules`, name: id, data });
      };
      pack('fen', 1, { alignmentVisibility: 'owner', abilities: ['FEN'] });
      pack('moss', 2, { option: 'moss', alignmentVisibility: 'all', abilities: ['MOSS'] });
      fake.tables.library_entries.push({ id: 'moss-option', pack_id: 'moss', kind: 'option', pack_entry_id: 'moss', name: 'Moss', data: { default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] } });
      fake.tables.field_definitions.push({ id: 'field-moss', campaign_id: campaign, applies_to: 'pc', key: 'MOSS', label: 'Moss', type: 'number', hidden: false });
      const wren =fake.addCharacter(campaign, 'Wren', { ownerId: sam });
      fake.tables.character_alignments.push({ actor_id: wren, campaign_id: campaign, owner_user_id: sam, alignment: 'Reed' });

      fake.signInAs(jo);
      const seen = ((await fake.db.from('character_alignments').select('alignment').eq('actor_id', wren)).data ?? []) as unknown[];
      expect(seen.length, choice).toBe(choice === 'on' ? 1 : 0);

      fake.signInAs(sam);
      const asked = await fake.db.rpc('request_sheet_change', { actor: wren, field: 'MOSS', label: 'Moss', to_value: 12 });
      expect(asked.error === null, choice).toBe(choice === 'on');
    }
  });
});
