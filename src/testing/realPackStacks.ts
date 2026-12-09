// The private packs (realPacks.ts) as a campaign uses them, for the local-only tests: each pack with the packs it needs
// under it, read by the app's own setting reader. An overlay's classes, races and armour lean on the setting it needs,
// so a test that reads an overlay alone judges it by less than the app has. Holds no game content.
import { type CampaignSetting, settingInPlay } from '../modules/library/settingInPlay.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { requiredIds } from '../modules/library/libraryList.ts';
import { readPackJson, type PackKind } from '../modules/library/packFile.ts';
import { readNewestPacks } from './realPacks.ts';

export interface StackedPack {
  id: string;
  label: string;
  kind: PackKind;
  requires: string[];
  entries: CampaignEntry[];
}

/** The newest packs that read, named pack 1, 2… in the stable order of their meta.id; empty where the folder is missing. */
export async function readStackedPacks(): Promise<StackedPack[]> {
  return (await readNewestPacks()).flatMap(({ id, raw }, i) => {
    const read = readPackJson(raw);
    if (!read.ok) return [];
    const { meta } = JSON.parse(raw) as { meta?: { requires?: unknown } };
    return [{ id, label: `pack ${i + 1}`, kind: read.pack.meta.kind, requires: requiredIds(meta?.requires), entries: read.pack.entries.map((e) => ({ ...e, packId: id })) }];
  });
}

/** The pack with the packs it needs under it (theirs too), as a campaign would attach them: the pack on top. */
export function stackOf(top: StackedPack, packs: readonly StackedPack[]): StackedPack[] {
  const out: StackedPack[] = [];
  const add = (p: StackedPack) => {
    if (out.includes(p)) return;
    out.push(p);
    for (const id of p.requires) {
      const base = packs.find((b) => b.id === id);
      if (base) add(base);
    }
  };
  add(top);
  return out;
}

/** The campaign's setting for that stack, with each pack's choices given (by pack id; the defaults without). */
export function settingOfStack(stack: readonly StackedPack[], choices: Record<string, Record<string, string>> = {}): CampaignSetting {
  const links: CampaignPack[] = stack.map((p, i) => ({
    id: `link-${i}`,
    campaignId: 'real-packs',
    packId: p.id,
    name: p.label,
    shortName: p.label,
    version: '',
    kind: p.kind,
    optionChoices: choices[p.id] ?? {},
    priority: stack.length - i,
    overrides: {},
    campaignHomebrew: false,
  }));
  return settingInPlay(links, stack.flatMap((p) => p.entries), {});
}
