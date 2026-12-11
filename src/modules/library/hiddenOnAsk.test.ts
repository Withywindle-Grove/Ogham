// The hidden part only when asked (retro of setting in play, finding 1a; #965; docs/specs/keep-pack-gaps.md, "The hidden
// part only when asked"). The shared read (entryRead.ts) lays the GM's hidden part over only when a caller asks, and that
// answer has its own type (`WholeEntryRow`, `WholePlaceEntry`). The paths that store a place or fill words a player gets
// take only the readable type, so the type check refuses a leak. What it checks, in plain words:
//   * planted code that hands a whole entry to a players' path does not compile, and the same code with the readable
//     part does (the plant is type-checked with the project's own settings, as oneEntryRead.test.ts plants source);
//   * attaching setting rules sets each optional rule to the default players may read, never a hidden one.
// Invented entries only.
import ts from 'typescript';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { attachPack } from './campaignPacks.ts';

/** Where the plant stands: beside this file, so its imports read as a module's own. */
const PLANTED = `${ts.sys.getCurrentDirectory()}/src/modules/library/planted-965.ts`;

/** The project's compiler settings (tsconfig.json), read once. */
const settings = (() => {
  const file = ts.readConfigFile('tsconfig.json', (path) => ts.sys.readFile(path));
  // An import a plant leaves unused is no leak: only the types are under test.
  return { ...ts.parseJsonConfigFileContent(file.config, ts.sys, ts.sys.getCurrentDirectory()).options, noUnusedLocals: false };
})();

/** The type check's errors in a planted file, as the project's own type check would report them. */
function typeErrors(planted: string): string[] {
  const host = ts.createCompilerHost(settings);
  const getSourceFile = host.getSourceFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  // The compiler may hand the plant's name back in its own form (on Windows: back slashes, a lower-case drive letter),
  // so the names are compared as the compiler compares them.
  const key = (name: string) => host.getCanonicalFileName(name.replace(/\\/g, '/'));
  const isPlant = (name: string) => key(name) === key(PLANTED);
  host.getSourceFile = (name, language, ...rest) => (isPlant(name) ? ts.createSourceFile(name, planted, language) : getSourceFile(name, language, ...rest));
  host.fileExists = (name) => isPlant(name) || fileExists(name);
  const program = ts.createProgram([PLANTED], settings, host);
  return ts.getPreEmitDiagnostics(program, program.getSourceFile(PLANTED)).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

const IMPORTS = [
  "import type { Db } from '../../core/supabase.ts';",
  "import { composePackPlace, readablePlaceEntry, type PackPlaceEntry, type WholePlaceEntry } from '../expedition/placeFromPack.ts';",
  "import { hookSendWords } from './callsToAdventure.ts';",
  "import { readableRow, readEntries, rowsOf } from './entryRead.ts';",
  'declare const db: Db;',
  'declare const place: WholePlaceEntry;',
  '',
].join('\n');

describe('the hidden part only when asked', () => {
  // Purpose: a path that fills words a player gets, or stores a place, refuses a whole entry at the type check, and takes the readable part.
  it('refuses a whole entry on a players’ path at the type check', () => {
    const leaks = [
      // The hook's send words from a read that asked for the hidden part.
      "export const words = hookSendWords(rowsOf(await readEntries(db, { packIds: ['pack-fen'], kinds: ['adventureHook'], hidden: true }))![0]!);",
      // A place made from the GM's whole place entry.
      'export const made = composePackPlace(place);',
      // The whole data copied into a readable entry by hand.
      'export const copied: PackPlaceEntry = { ...place, data: place.data };',
    ];
    // Each is refused for the one reason: the whole part where only the readable one may go.
    for (const leak of leaks) expect(typeErrors(`${IMPORTS}${leak}\n`).join('\n'), leak).toContain('Type \'"whole"\' is not assignable to type \'"readable"\'');
    const readable = [
      "export const words = hookSendWords(rowsOf(await readEntries(db, { packIds: ['pack-fen'], kinds: ['adventureHook'] }))![0]!);",
      "export const turned = hookSendWords(readableRow(rowsOf(await readEntries(db, { packIds: ['pack-fen'], kinds: ['adventureHook'], hidden: true }))![0]!));",
      'export const made = composePackPlace(readablePlaceEntry(place));',
    ];
    expect(typeErrors(`${IMPORTS}${readable.join('\n')}\n`)).toEqual([]);
  }, 60_000);
});

describe('attaching setting rules', () => {
  let world: FakeWorld;
  let gm: string;
  let campaign: string;

  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    campaign = world.addCampaign('The Lantern Road', gm);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
    const choices = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
    world.tables.library_entries.push({ id: 'entry-reed-step', pack_id: 'pack-fen', kind: 'option', pack_entry_id: 'reed-step', name: 'Reed step', data: { id: 'reed-step', name: 'Reed step', default: 'off', choices }, removed: false });
    // The hidden part holds another default: the GM's own copy of the rule, never what a campaign starts at.
    world.tables.library_entry_secrets.push({ id: 'entry-reed-step', pack_id: 'pack-fen', data: { default: 'on' } });
    world.signInAs(gm);
  });

  // Purpose: attaching setting rules without choices sets each optional rule to the default in its readable part, not one its hidden part holds.
  it('starts each optional rule at its readable default', async () => {
    const user: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
    const attached = await runCommand(createAppRegistry(), world.db as unknown as Db, user, attachPack, { campaignId: campaign, packId: 'pack-fen' });
    expect(attached.ok).toBe(true);
    expect(world.tables.campaign_packs.find((link) => link.pack_id === 'pack-fen')?.option_choices).toEqual({ 'reed-step': 'off' });
  });
});
