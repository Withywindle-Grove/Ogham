// A night's rest on the layout page (scene-build SB26; #1805; page 97, 97-P45, 97-P46, 97-G95 to 97-G99), on the Weary
// Causeway: `?night=…` makes it nine in the evening, with four in the party, an encounter check, and rules for a night.
//   &night=1       the evening, with nothing begun; Bram, Sam's, is the caller;
//   &night=rolls   the same, and the setting's sleepers roll, so a quiet night asks who failed;
//   &night=asked   Tamsin, another player's, asks Bram's player for a rest until morning;
//   &night=line    with no caller, Tamsin's rest until morning is the GM's line;
//   &night=long    `rolls` with ten sleepers, one of a very long name, and three things a bad night does.
// Invented words. The suggestion is sent through the app's own command, as its player.
import type { FakeWorld } from './fakeDb.ts';

const EVENING = 21 * 3600;
const RULE =
  'A night in the reeds is eight hours of sleep, by turns at the fire. Whoever sleeps it through wakes with 1 HP more and has their spells again. Whoever is woken for long is weary in the morning, and has no new spells.';

type Row = Record<string, unknown>;

export async function addNight(world: FakeWorld, { campaign, caller, asks, askedBy, flag }: { campaign: string; caller: string; asks: string; askedBy: string; flag: string }): Promise<void> {
  const long = flag === 'long';
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-causeway-rules')!.data as { exploration: { modes: Row[] } };
  const more = long ? [{ condition: 'sore-footed' }, { condition: 'soaked' }] : [];
  Object.assign(rules.exploration.modes[0]!, {
    procedure: [{ id: 'watch', name: 'Something in the reeds', icon: 'monster', kind: 'check', checkId: 'reeds' }],
    checks: [{ id: 'reeds', name: 'Something in the reeds', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { note: 'Something comes.' } }],
    camp: {
      procedure: [
        { id: 'sleep', name: 'Sleep', icon: 'rest', kind: flag === 'rolls' || long ? 'roll' : 'note', note: RULE, source: 'Causeway Rules, page 15', onGoodRest: [{ heal: 1 }], onBadRest: [{ condition: 'weary' }, ...more] },
      ],
    },
  });
  const condition = (id: string, name: string, notes: string) =>
    world.tables.library_entries.push({ id: `entry-causeway-${id}`, pack_id: 'pack-causeway', kind: 'condition', pack_entry_id: id, name, data: { id, name, notes } });
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-causeway-weary')!.data as Row, { notes: 'Slow and sore.' });
  condition('sore-footed', 'Sore-footed', 'Half the pace on the causeway stones until the next good night.');
  condition('soaked', 'Soaked', 'Cold hands at every lock.');

  const names = long ? ['Fenna of the Long Causeway below the Old Lantern', 'Moss', 'Briar', 'Reed', 'Pike', 'Sedge', 'Wick', 'Otter'] : ['Moss', 'Briar'];
  for (const name of names) world.addCharacter(campaign, name, { ownerId: askedBy });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = EVENING;
  world.tables.expeditions.find((e) => e.campaign_id === campaign)!.started_at = EVENING - 1200;
  if (flag !== 'line') Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { caller } });

  if (flag !== 'asked' && flag !== 'line') return;
  const [{ runCommand }, { createAppRegistry }, { sendSceneSuggestion }] = await Promise.all([
    import('../core/commands.ts'),
    import('../app/commandRegistry.ts'),
    import('../modules/expedition/sceneSuggestions.ts'),
  ]);
  world.signInAs(askedBy);
  const character = { id: asks, campaignId: campaign, ownerType: 'user', ownerUserId: askedBy, approval: 'approved', archived: false } as const;
  const sent = await runCommand(createAppRegistry(), world.db, { id: askedBy, roles: { [campaign]: 'player' } }, sendSceneSuggestion, { character, what: { kind: 'rest', rest: 'morning' } });
  if (!sent.ok) throw new Error(`The layout page's rest was not sent: ${sent.message}`);
}
