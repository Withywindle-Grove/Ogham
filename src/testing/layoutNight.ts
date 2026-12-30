// A night's rest on the layout page (scene-build SB26; #1805; page 97, 97-P45, 97-P46, 97-G95 to 97-G99), on the Weary
// Causeway: `?night=…` makes it nine in the evening, with four in the party, an encounter check, and rules for a night.
//   &night=1       the evening, with nothing begun; Bram, Sam's, is the caller;
//   &night=rolls   the same, and the setting's sleepers roll, so a quiet night asks who failed;
//   &night=noon    the same as `1` at noon, and Tamsin has spells that take an hour to make ready (#2424);
//   &night=split   the same as `1` with Moss and Briar in Group 2 (#2424);
//   &night=apart   `split`, with the two groups at two places, so neither can join the other (#2466);
//   &night=asked   Tamsin, another player's, asks Bram's player for a sleep;
//   &night=line    with no caller, Tamsin's sleep is the GM's line;
//   &night=effects the same as `1`; the setting's tiredness lasts until a good night, Tamsin has two effects "until
//                  rest", one of which the book ends, and Briar one typed by hand (#2425, #2462);
//   &night=watch   `rolls`, Tamsin and Briar cast spells, and a spell may fail after a bad night or a watch (#2426);
//   &night=long    `rolls` with ten sleepers, one of a very long name, and three things a bad night does.
// Invented words. The suggestion is sent through the app's own command, as its player.
import type { FakeWorld } from './fakeDb.ts';

const EVENING = 21 * 3600;
const NOON = 12 * 3600;
const RULE =
  'A night in the reeds is eight hours of sleep, by turns at the fire. Whoever sleeps it through wakes with 1 HP more and has their spells again. Whoever is woken for long is weary in the morning, and has no new spells.';

type Row = Record<string, unknown>;

export async function addNight(world: FakeWorld, { campaign, caller, asks, askedBy, flag }: { campaign: string; caller: string; asks: string; askedBy: string; flag: string }): Promise<void> {
  const long = flag === 'long';
  const watch = flag === 'watch';
  const rules = world.tables.library_entries.find((e) => e.id === 'entry-causeway-rules')!.data as { exploration: { modes: Row[] } };
  const more = long ? [{ condition: 'sore-footed' }, { condition: 'soaked' }] : [];
  Object.assign(rules.exploration.modes[0]!, {
    procedure: [{ id: 'watch', name: 'Something in the reeds', icon: 'monster', kind: 'check', checkId: 'reeds' }],
    checks: [{ id: 'reeds', name: 'Something in the reeds', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { note: 'Something comes.' } }],
    camp: {
      procedure: [
        { id: 'sleep', name: 'Sleep', icon: 'rest', kind: flag === 'rolls' || watch || long ? 'roll' : 'note', note: RULE, source: 'Causeway Rules, page 15', onGoodRest: [{ heal: 1 }], onBadRest: [{ condition: 'weary' }, ...more], ...(watch ? { spellRisk: { after: ['badRest', 'watch'], text: 'Roll 1d8 for each spell you cast. On a 1 it fizzles.' } } : {}) },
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
  const now = flag === 'noon' ? NOON : EVENING;
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = now;
  world.tables.expeditions.find((e) => e.campaign_id === campaign)!.started_at = now - 1200;
  if (flag === 'effects') {
    Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-causeway-weary')!.data as Row, { untilGoodRest: true });
    const briar = String(world.tables.actors.find((a) => a.campaign_id === campaign && a.name === 'Briar')!.id);
    // The book leaves the sight's end open, in its own words, and ends the luck (#2462); the blessing is typed by hand.
    const length = { value: 1, unit: 'rest' };
    for (const [id, name, duration] of [
      ['heron-sight', 'Heron’s sight', { ...length, text: 'The sight stays [[mark:b|until the traveler rests]].' }],
      ['marsh-luck', 'Marsh luck', { ...length, night: 'ends' }],
    ] as const)
      world.tables.library_entries.push({ id: `entry-causeway-${id}`, pack_id: 'pack-causeway', kind: 'condition', pack_entry_id: id, name, data: { id, name, duration } });
    for (const [at, [who, name, condition, note]] of ([[asks, 'Heron’s sight', 'heron-sight', null], [asks, 'Marsh luck', 'marsh-luck', null], [briar, 'Lamp blessing', null, 'From the shrine keeper.']] as const).entries())
      world.tables.character_statuses.push({
        id: `status-night-${at}`, campaign_id: campaign, actor_id: who, name, condition_id: condition, icon: null, stacks: 1, stacking: false, levels: null, level: null, source: condition ? 'condition' : 'typed', note,
        started_at: now, ends_at: null, total_seconds: null, unit: null, secret: false, until_rest: true, ended_at: null, end_reason: null, undone: false, version: 1, created_at: `2026-12-28T10:00:0${at}Z`,
      });
  }
  if (flag === 'apart') {
    const db = world.db as unknown as { rpc: (name: string, args: unknown) => unknown };
    const rpc = db.rpc.bind(world.db);
    db.rpc = (name, args) => (name === 'groups_meeting' ? Promise.resolve({ data: [1, 2].map((n) => ({ group_number: n, meets: n })), error: null }) : rpc(name, args));
  }
  if (flag === 'split' || flag === 'apart') {
    world.tables.party_groups.push({ id: 'group-causeway-2', campaign_id: campaign, number: 2 });
    for (const who of world.tables.actors.filter((a) => a.campaign_id === campaign && ['Moss', 'Briar'].includes(String(a.name))))
      world.tables.party_group_members.push({ id: who.id, actor_id: who.id, campaign_id: campaign, group_number: 2, version: 1 });
  }
  if (flag === 'noon' || watch) {
    const entry = (kind: string, id: string, data: Row) =>
      world.tables.library_entries.push({ id: `entry-causeway-${id}`, pack_id: 'pack-causeway', kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
    entry('class', 'reed-singer', { spellcasting: { listId: 'reed-songs', type: 'book', fromLevel: 1, recoverMinutes: 60 }, progression: [{ level: 1, spellSlots: [1] }] });
    entry('hook', 'reed-slots', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['spellSlots'] });
    for (const singer of world.tables.actors.filter((a) => a.campaign_id === campaign && (a.id === asks || (watch && a.name === 'Briar')))) Object.assign(singer, { classes: [{ classRef: 'reed-singer', level: 1, xp: 0 }] });
  }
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
