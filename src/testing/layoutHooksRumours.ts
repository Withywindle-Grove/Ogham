// The GM's Hooks and rumours sheet on the layout page (scene-build SB13; #1685; page 97, 97-G41 to 97-G44), beside a
// Scene with an expedition at a place (`&placePage=wreck&session=running`; layoutHarness.tsx reads the flag):
//   &hooksRumours=1      the frames' own content: two adventures with hooks, one hook given to the party and one to
//                        Wren, two rumours tables heard at a place each, two rumours of the first already heard;
//   &hooksRumours=messy  the same, and an adventure, a hook, a place, a table, a hearer and a rumour with very long names
//                        or words, a hook sent to everyone, one the GM has ended, a die of 1000 and a "Partly" row;
//   &hooksRumours=setting the same as 1, and the setting's own pack with two hooks and two rumours tables, one of them heard
//                        at a place (#2087);
//   &hooksRumours=setting-here the same as setting, and the party is at the place that table is heard at;
//   &hooksRumours=setting-giver the same as setting, and the party is where the first hook's giver is: that place's card
//                        has the line Calls to adventure;
//   &hooksRumours=none   no hooks and no rumours at all;
//   &hooksRumours=unread the same as 1, and the sheet's read fails.
// Given through the app's own commands, as the GM. Every name and word is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const TALK: [truth: 'true' | 'false', words: string][] = [
  ['false', 'The island is ruled by a drowned king who walks at low tide.'],
  ['false', 'The lighthouse keeper is a sea witch in a borrowed skin.'],
  ['false', 'Every cog that wrecks on the bar was cursed by the harbour office.'],
  ['false', 'The customs house has a tunnel to the old smugglers’ caves.'],
  ['true', 'The customs men were paid to look away the night the cog went on the bar.'],
  ['true', 'Old Sedge’s brother owes money to the Tarred Door.'],
  ['true', 'The lamp-keepers’ guild lost three lamps in one week.'],
  ['false', 'A drowned bell rings under the bar before every storm.'],
  ['true', 'The Tarred Door buys salvage and asks no questions.'],
  ['false', 'The net mender’s boat is cursed; nobody who rows it comes back.'],
  ['true', 'A second cog was seen near the bar the night of the wreck.'],
  ['false', 'The harbour clerk is the drowned king’s daughter.'],
  ['true', 'The lamp oil in town has been cut with water.'],
  ['false', 'Gulls on the bar are the ghosts of the crew.'],
  ['true', 'Someone pays children to watch the jetty at night.'],
  ['false', 'The old caves flood only on the new moon.'],
  ['true', 'The lighthouse lamp went dark for an hour the night of the wreck.'],
  ['false', 'The customs house cellar holds a chest of drowned men’s teeth.'],
  ['true', 'The cog’s cook was seen alive in the next village.'],
  ['false', 'The tide never touches the stones on the north spit.'],
];
const LONG_RUMOUR = 'Someone’s cousin swears to it: the bell under the water rings on the night a ferryman drowns, and it has rung every such night since the long storm, whatever the priest of the Seventh Sluice says about it.';
const LONG_HOOK = 'The reeve of the long quay and keeper of the drowned ledger wants every page of it back';

interface Hook {
  id: string;
  name: string;
  text: string;
  pays?: string;
  suits?: string;
  giver?: { name: string; role: string; place: string };
}

export async function addHooksRumours(world: FakeWorld, { gm, campaign, wren, flag }: { gm: string; campaign: string; wren: string; flag: string }): Promise<void> {
  if (flag === 'none') return;
  const messy = flag === 'messy';
  const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${packId}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: data as never });
  const adventure = (packId: string, name: string, priority: number, hooks: Hook[], kind = 'adventure') => {
    world.tables.packs.push({ id: packId, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind, format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-12-23T12:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `campaign-pack-${packId}`, campaign_id: campaign, pack_id: packId, option_choices: {}, overrides: {}, priority });
    hooks.forEach(({ id, name: called, text, pays = '', suits, giver }, order) => entry(packId, 'adventureHook', id, called, { text, pays, giver: giver ?? null, order, ...(suits ? { suits } : {}) }));
  };
  const talk = (packId: string, id: string, name: string, place: { id: string; name: string }, die: string, rows: Record<string, unknown>[], description?: string) => {
    entry(packId, 'location', place.id, place.name, { key: '' });
    entry(packId, 'table', id, name, { uses: ['world.rumours'], die, ...(description ? { description } : {}), rows: rows.map((row) => ({ ...row, givenAt: place.id })) });
  };

  adventure('pack-harbour', 'The Drowned Harbour', 30, [
    {
      id: 'manifest',
      name: 'The harbour office wants the cog’s manifest',
      text: 'A cog lies stranded on the bar, and the harbour office wants its manifest before the owners ask.\n\nWord of what became of the crew is worth something too.',
      pays: '5 crowns for each sailor brought home, 50 for the manifest',
      suits: 'Anyone who can row, or who owes the harbour office a favour.',
      giver: { name: 'Mother Tallow', role: 'harbour clerk', place: 'the harbour office' },
    },
    { id: 'brother', name: 'Old Sedge asks after his brother', text: 'His brother rowed out to the cog and has not come back.' },
    { id: 'lamps', name: 'The lamp-keepers’ guild wants its lamps back', text: 'Three lamps went in one week.' },
  ]);
  adventure('pack-feud', 'The Lamp-keepers’ Feud', 31, [
    { id: 'escort', name: 'A lamp-keeper asks for a quiet escort', text: 'From the guild house to the jetty, after dark.' },
    { id: 'stolen', name: 'The guild pays for a stolen lamp', text: 'No questions about where it was found.' },
  ]);
  talk('pack-harbour', 'saltwick-talk', 'What they say in Saltwick', { id: 'saltwick', name: 'Saltwick' }, 'd20', TALK.map(([truth, result], n) => ({ min: n + 1, max: n + 1, result, truth })), 'Roll 1d20 + the hearer’s Wit modifier. Above 20: roll twice more, no modifier.');
  talk('pack-harbour', 'sailors-talk', 'Sailors’ talk', { id: 'saltwick-island', name: 'Saltwick Island' }, 'd4', TALK.slice(0, 4).map(([truth, result], n) => ({ min: n + 1, max: n + 1, result, truth })));
  if (flag.startsWith('setting')) {
    adventure('pack-coast', 'The Lantern Coast', 5, [
      { id: 'reeds', name: 'The reed cutters have stopped work', text: 'Nobody has cut reeds since the new moon.' },
      { id: 'toll', name: 'A toll nobody set', text: 'Someone takes a toll on the north road, and it is not the crown.' },
    ], 'setting');
    talk('pack-coast', 'reed-talk', 'What they say in the reeds', { id: 'reed-country', name: 'The Reed Country' }, 'd4', TALK.slice(4, 8).map(([truth, result], n) => ({ min: n + 1, max: n + 1, result, truth })));
    entry('pack-coast', 'table', 'road-talk', 'Talk of the road', { uses: ['world.rumours'], die: 'd4', rows: TALK.slice(8, 12).map(([truth, result], n) => ({ min: n + 1, max: n + 1, result, truth })) });
  }
  if (messy) {
    adventure('pack-bells', 'The Long Drowning of the Nine Bells at Saltwick Stair, being the second part', 32, [
      { id: 'ledger', name: LONG_HOOK, text: Array.from({ length: 6 }, () => LONG_RUMOUR).join('\n\n'), pays: LONG_RUMOUR, suits: LONG_RUMOUR, giver: { name: 'Brannoch Underhill-Vane of the Lantern Wardens', role: 'reeve of the long quay', place: 'The harbour office of the Seventh Sluice' } },
    ]);
    talk('pack-bells', 'long-talk', 'What the net menders, the ferrymen and the harbour watch say after the ninth bell', { id: 'stair', name: 'The harbour office of the Seventh Sluice at Saltwick Stair' }, 'd1000', [
      { min: 1, max: 999, result: LONG_RUMOUR, truth: 'partial' },
      { min: 1000, max: 1000, result: 'Eels.' },
    ]);
    const long = world.addCharacter(campaign, 'Bartholomew Underbough-Fenwick, Keeper of the Seventh Sluice-Gate of Saltwick Stair', { ownerId: gm, approval: 'approved' });
    Object.assign(world.tables.actors.find((a) => a.id === long)!, { status: 'active' });
  }

  const [{ runCommand }, { createAppRegistry }, { loadHearers, sendHook }, { giveRumour }, { endHook }] = await Promise.all([
    import('../core/commands.ts'),
    import('../app/commandRegistry.ts'),
    import('../modules/library/callsToAdventure.ts'),
    import('../modules/library/rumours.ts'),
    import('../modules/library/sentHooks.ts'),
  ]);
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  world.signInAs(gm);
  const done = <T,>(result: { ok: true; value: T } | { ok: false; message: string }): T => {
    if (!result.ok) throw new Error(result.message);
    return result.value;
  };
  const send = async (packId: string, hookId: string, actorId: string | null) =>
    done(await runCommand(registry, world.db, asGm, sendHook, { campaignId: campaign, packId, hookId, actorId, body: 'Word of it.', pays: '' }));
  const give = async (min: number, actorId: string | null) => done(await runCommand(registry, world.db, asGm, giveRumour, { campaignId: campaign, packId: 'pack-harbour', tableId: 'saltwick-talk', min, max: min, actorId }));
  await send('pack-harbour', 'manifest', null);
  await send('pack-harbour', 'brother', wren);
  await give(6, null);
  await give(9, wren);
  if (flag === 'setting-here') {
    const { setPlace } = await import('../modules/expedition/placePlay.ts');
    done(await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-coast', packEntryId: 'reed-country', name: 'The Reed Country', data: { key: '' } } }));
  }
  if (flag === 'setting-giver') {
    // As the pack keeps a giver who has a place: the person's id beside the words, and the place under those words.
    const hook = world.tables.library_entries.find((e) => e.id === 'entry-pack-harbour-manifest')!;
    hook.data = { ...(hook.data as Record<string, unknown>), giverNpcId: 'mother-tallow' };
    entry('pack-harbour', 'location', 'harbour-office', 'the harbour office', { key: '' });
    const { setPlace } = await import('../modules/expedition/placePlay.ts');
    done(await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-harbour', packEntryId: 'harbour-office', name: 'the harbour office', data: { key: '' } } }));
  }
  if (flag === 'unread') world.failTable('hook_send_ends', 'Failed to fetch');
  if (messy) {
    for (const hearer of [null, ...(await loadHearers(world.db, campaign, gm))!.map((h) => h.id)]) await send('pack-bells', 'ledger', hearer);
    const [first] = world.tables.hook_sends.filter((s) => s.pack_id === 'pack-bells');
    done(await runCommand(registry, world.db, asGm, endHook, { send: { id: String(first!.id), campaignId: campaign } }));
  }
}
