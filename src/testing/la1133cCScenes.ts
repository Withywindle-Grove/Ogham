// #1133 group c's scenes for the layout page (review of PR 1439, finding 1; the driver's ruling, 19 Dec 2026): states
// the page had no way to reach, each under `?g1133c=<scene>`, for tests/layout/campaignScreens1133cScenes.spec.ts. The
// harness calls `seed1133cC` from one block of its own, so nothing else on the page changes. Names are invented.
//   sheetChange   Sam asks for Wren's Max HP 11 → 14, waiting for the GM (?as=gm): the sheet change card (R3-43, R3-44).
//   noAccount     every read of a profile fails: the account that can't load (R3-47).
//   noPlayers     "The Heron Watch": the GM, no player, and the GM's own Ilka (?as=gm): Give with no players (R4-38).
//   noClass       with ?creation=full, no class lists the method picked: the Class step's empty line (R4-52).
//   noLanguages   with ?creation=full, the setting lists no language: the Languages step's empty line (R4-55).
//   unshared      with ?creation=full, the Reed Witch's first-spell table is the GM's: the unshared group (R4-57).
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
  if (scene === 'noLanguages') {
    for (const rules of entries('pack-fen-full', 'rulesSet')) {
      const data = rules.data as Record<string, unknown> & { languages?: Record<string, unknown> };
      if (data.languages) rules.data = { ...data, languages: { ...data.languages, list: [] } };
    }
  }
  if (scene === 'unshared') for (const table of entries('pack-fen-full', 'table').filter((t) => t.pack_entry_id === 'first-whispers')) table.data = { ...(table.data as Record<string, unknown>), gmOnly: true };
}
