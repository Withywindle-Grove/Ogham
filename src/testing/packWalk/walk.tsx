// The pack walk (`npm run pack:walk`, #2867; docs/testing.md): a character of every class and every kindred of the packs
// given, made on the app's creation screens and taken up to its highest level on the level page, on the stand-in
// database. Each step is compared with what the pack itself says (packShape.ts). The report holds places and numbers,
// never a pack's words: whatever goes wrong inside is kept as the place where it did.
import { cleanup } from '@testing-library/react';
import type { ReadPack } from '../../modules/library/packFile.ts';
import { entryByRef } from '../../modules/library/settingInPlay.ts';
import { create } from './creation.tsx';
import { coinFaults, creationFaults, figureFaults, levelFaults, pickFaults, type PlaceOf } from './faults.ts';
import { Stuck } from './hand.ts';
import { takeLevel } from './levels.tsx';
import { inForce, listsNamedElsewhere, topLevel } from './packShape.ts';
import { allOn, planWalk, type Group } from './plan.ts';
import type { About, Fault, Report } from './report.ts';
import { see } from './seen.tsx';
import { makeWorld, type WalkWorld } from './world.tsx';

/** What a test does to the character between the app's work and the walk's look at it: a fault put there on purpose. */
export interface Spoil {
  made?: (w: WalkWorld, id: string) => void;
  level?: (w: WalkWorld, id: string, level: number) => void;
}

export interface WalkOptions {
  /** Every on and off option of the packs is switched on. */
  optionsOn?: boolean;
  spoil?: Spoil;
  /** Told at the start of each character, for a person who waits: which one, of how many. */
  onMade?: (at: number, all: number) => void;
  /** Only these classes (a test's). */
  only?: readonly string[];
}

/** No walk goes past this level, whatever a pack says. */
const MOST_LEVELS = 40;

const placeIn = (packs: readonly ReadPack[]): PlaceOf => (kind, id) => {
  // The pack given last wins where two hold the same entry, as in a campaign.
  for (let at = packs.length - 1; at >= 0; at -= 1) {
    const mine = packs[at]!.entries.filter((e) => e.kind === kind);
    const found = entryByRef(mine, kind, id);
    if (found) return { pack: at + 1, at: mine.indexOf(found) + 1 };
  }
  return undefined;
};

/** An error of the app or of a screen can hold a pack's words: only a place of the walk's own is kept. */
const placeOfError = (error: unknown, otherwise: About): About => (error instanceof Stuck ? error.at : otherwise);

export async function walkPacks(packs: readonly ReadPack[], { optionsOn = false, spoil = {}, onMade, only }: WalkOptions = {}): Promise<Report> {
  const placeOf = placeIn(packs);
  const report: Report = { faults: [], counts: { characters: 0, classes: 0, kindreds: 0, levels: 0, picks: 0, unread: 0 }, notWalked: [] };
  const made = { class: new Set<string>(), race: new Set<string>() };
  const askedLists = new Set<string>();
  const offeredLists = new Set<string>();
  let base = await makeWorld(packs);
  const on = optionsOn ? allOn(base.setting) : new Map<string, string>();
  if (on.size > 0) base = await makeWorld(packs, on);
  const groups = planWalk(base.setting).map((g): Group => ({ ...g, walkers: g.walkers.filter((who) => !only || only.includes(who.classId)) }));
  const all = groups.reduce((n, g) => n + g.walkers.length, 0);
  let begun = 0;
  for (const group of groups.filter((g) => g.walkers.length > 0)) {
    const w = await makeWorld(packs, new Map([...on, ...group.chosen]));
    const elsewhere = listsNamedElsewhere(w.setting);
    for (const list of inForce(w.setting, 'traitList')) if (!elsewhere.has(list.packEntryId)) offeredLists.add(list.packEntryId);
    const listNamed = (name: string) => inForce(w.setting, 'traitList').filter((l) => l.name.trim() === name.trim()).forEach((l) => askedLists.add(l.packEntryId));
    for (const who of group.walkers) {
      onMade?.((begun += 1), all);
      const klass = placeOf('class', who.classId);
      const kindred = who.raceId ? placeOf('race', who.raceId) : undefined;
      const note = (found: readonly Omit<Fault, 'klass' | 'kindred' | 'level'>[], level?: number) => report.faults.push(...found.map((f) => ({ ...f, klass, kindred, ...(level ? { level } : {}) }) as Fault));
      const count = ({ faults, picks, unread }: ReturnType<typeof pickFaults>, level?: number) => {
        note(faults, level);
        report.counts.picks += picks;
        report.counts.unread += unread;
      };
      let id: string;
      try {
        const { id: madeId, steps } = await create(w, who);
        id = madeId;
        spoil.made?.(w, id);
        const seen = await see(w, id);
        made.class.add(who.classId);
        if (seen.raceId) made.race.add(seen.raceId);
        report.counts.characters += 1;
        steps.forEach((s) => listNamed(s.title));
        note([...creationFaults(w.setting, steps, seen, placeOf), ...coinFaults(w.setting, seen), ...figureFaults(w.setting, seen)], 1);
        count(pickFaults(w.setting, steps, seen), 1);
      } catch (error) {
        note([{ kind: 'not made', about: placeOfError(error, 'creation') }]);
        cleanup();
        continue;
      }
      try {
        let seen = await see(w, id);
        const top = Math.min(topLevel(w.setting, seen), MOST_LEVELS);
        for (let level = 2; level <= top; level += 1) {
          const before = seen;
          const taken = await takeLevel(w, id);
          spoil.level?.(w, id, level);
          seen = await see(w, id);
          report.counts.levels += 1;
          taken.asked.forEach(listNamed);
          note([...levelFaults(w.setting, taken, before, seen, placeOf), ...figureFaults(w.setting, seen)], level);
          count(pickFaults(w.setting, taken.asked.map((title, n) => ({ title, picked: taken.picked[n] ?? [] })), seen), level);
        }
      } catch (error) {
        const row = w.world.tables.actors.find((a) => a.id === id);
        note([{ kind: 'not taken', about: placeOfError(error, 'level') }], Number(row?.level ?? 0) + 1);
        cleanup();
      }
    }
  }
  report.counts.classes = made.class.size;
  report.counts.kindreds = made.race.size;
  const faulty = new Set(report.faults.filter((f) => f.kind === 'not made').map((f) => JSON.stringify(f.klass)));
  if (!only) {
    for (const [kind, word] of [['class', 'class'], ['race', 'kindred']] as const)
      for (const entry of base.setting.all.filter((e) => e.kind === kind && !made[kind].has(e.packEntryId))) {
        const at = placeOf(kind, entry.packEntryId);
        if (at && !faulty.has(JSON.stringify(at))) report.notWalked.push({ kind: word, at });
      }
    for (const id of offeredLists) if (!askedLists.has(id)) report.faults.push({ kind: 'never asked', list: placeOf('traitList', id)! });
  }
  return report;
}
