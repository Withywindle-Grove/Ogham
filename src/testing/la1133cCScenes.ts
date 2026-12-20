// #1133 group c's scenes for the layout page (review of PR 1439, finding 1; the driver's ruling, 19 Dec 2026): states
// the page had no way to reach, each under `?g1133c=<scene>`, for tests/layout/campaignScreens1133cScenes.spec.ts. The
// harness calls `seed1133cC` from one block of its own, so nothing else on the page changes. Names are invented.
//   sheetChange   Sam asks for Wren's Max HP 11 → 14, waiting for the GM (?as=gm): the sheet change card (R3-43, R3-44).
//   noAccount     every read of a profile fails: the account that can't load (R3-47).
//   noPlayers     "The Heron Watch": the GM, no player, and the GM's own Ilka (?as=gm): Give with no players (R4-38).
//   noClass       with ?creation=full, no class lists the method picked: the Class step's empty line (R4-52).
//   noLanguages   with ?creation=full, the setting lists no language: the Languages step's empty line (R4-55).
//   unshared      with ?creation=full, the Reed Witch's first-spell table is the GM's: the unshared group (R4-57).
//   weakRoll      with ?creation=full, the setting's cruel-dice option on: low scores offer to start over (R3-12).
//   quickKit      with ?creation=full, the quick kit option on: the Gear step's kit with a roll sequence (R3-11).
//   manyLanguages with ?creation=full, sixteen languages: the Languages step's search, and a name none has (R4-55).
//   season        with ?date=1, the Wet Road reads the mere's calendar, has no start, and its sky goes by season: Which season? (R4-6).
//   unshown       the Long Fen Road's place and its words not shown to the players: What we know, empty (R4-60).
import type { FakeWorld } from './fakeDb.ts';

export function seed1133cC(world: FakeWorld, scene: string, ids: { gm: string; sam: string; campaign: string; wren: string }): void {
  const entries = (pack: string, kind: string) => world.tables.library_entries.filter((e) => e.pack_id === pack && e.kind === kind);
  if (scene === 'sheetChange') {
    world.tables.sheet_changes.push({
      id: 'g1133c-change-hp', campaign_id: ids.campaign, actor_id: ids.wren, requester_id: ids.sam, field: 'hpMax', label: 'Max HP', from_value: 11, to_value: 14,
      status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: ids.sam, created_at: '2026-12-19T10:00:00Z', updated_at: '2026-12-19T10:00:00Z',
    });
  }
  if (scene === 'noAccount') world.failTable('profiles', 'The connection dropped.');
  if (scene === 'noPlayers') {
    const watch = world.addCampaign('The Heron Watch', ids.gm);
    const ilka = world.addCharacter(watch, 'Ilka of the Heron Watch', { ownerId: ids.gm });
    // The GM's own: no player holds her (as a give back to the GM leaves a character).
    Object.assign(world.tables.actors.find((a) => a.id === ilka)!, { owner_type: 'gm', owner_user_id: null });
  }
  if (scene === 'noClass') for (const klass of entries('pack-fen-full', 'class')) klass.data = { ...(klass.data as Record<string, unknown>), creationMethods: ['g1133c-no-such-method'] };
  if (scene === 'noLanguages' || scene === 'manyLanguages') {
    // No language left to pick: the list keeps only those every character, or the stone kin, already speak.
    const given = new Set(['fen-common', 'old-lantern']);
    for (const rules of entries('pack-fen-full', 'rulesSet')) {
      const data = rules.data as Record<string, unknown> & { languages?: Record<string, unknown> & { list?: { id: string }[] } };
      if (!data.languages?.list) continue;
      const extra = Array.from({ length: 16 }, (_, n) => ({ id: `g1133c-tongue-${n + 1}`, name: `Marsh cant ${n + 1}` }));
      const list = scene === 'noLanguages' ? data.languages.list.filter((l) => given.has(l.id)) : [...data.languages.list, ...extra];
      rules.data = { ...data, languages: { ...data.languages, list } };
    }
  }
  const option = (id: string, value: string) => {
    const link = world.tables.campaign_packs.find((l) => l.id === 'campaign-pack-full');
    if (link) link.option_choices = { ...(link.option_choices as Record<string, string>), [id]: value };
  };
  if (scene === 'weakRoll') option('fen-cruel-dice', 'on');
  if (scene === 'quickKit') option('fen-quick-kit', 'on');
  const campaignNamed = (name: string) => world.tables.campaigns.find((c) => c.name === name)?.id;
  if (scene === 'season') {
    const wet = campaignNamed('The Wet Road');
    if (wet) world.tables.campaign_packs.push({ id: 'g1133c-link-mere', campaign_id: wet, pack_id: 'pack-mere', option_choices: {}, overrides: {}, priority: 9 });
    // The sky's table by season, none for any: with no season known, the weather waits for the GM's answer.
    const sky = world.tables.library_entries.find((e) => e.pack_id === 'pack-sky' && e.kind === 'rulesSet');
    if (sky) {
      const data = sky.data as Record<string, unknown> & { weather: Record<string, unknown> };
      sky.data = { ...data, weather: { ...data.weather, tables: { winter: 'fen-sky', spring: 'fen-sky', summer: 'fen-sky', autumn: 'fen-sky' } } };
    }
  }
  if (scene === 'unshown') {
    const road = campaignNamed('The Long Fen Road');
    for (const row of [...world.tables.group_places, ...world.tables.piece_shows, ...world.tables.knowledge_shares]) if (row.campaign_id === road) row.undone = true;
  }
  if (scene === 'unshared') for (const table of entries('pack-fen-full', 'table').filter((t) => t.pack_entry_id === 'first-whispers')) table.data = { ...(table.data as Record<string, unknown>), gmOnly: true };
}
