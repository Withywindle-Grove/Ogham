// A character made through the app's own creation screens (`npm run pack:walk`, #2867): as a player, step by step, with
// what each step asks picked, then sent, then approved by the GM.
import { cleanup, render } from '@testing-library/react';
import { CreateCharacter } from '../../app/Characters.tsx';
import { forgetCampaignSetting } from '../../app/campaignSetting.ts';
import { forgetAllKept } from '../../app/keptCreation.ts';
import { reviewCharacter, toCharacterRef } from '../../modules/characters/commands.ts';
import { entryByRef } from '../../modules/library/settingInPlay.ts';
import { ToastHost } from '../../ui/ToastHost.tsx';
import { all, answerPopUp, buttons, closeTip, one, openPicks, pickedNames, popUp, raiseAll, Stuck, tap, type, until } from './hand.ts';
import type { StepMade } from './walked.ts';
import type { WalkWorld } from './world.tsx';

export interface Made {
  id: string;
  /** Each step after the class. */
  steps: StepMade[];
}

const title = () => one('h1')?.textContent?.trim() ?? '';
const atReview = () => buttons(/^Send to the GM$/).length > 0;
const nextButton = () => one('.creation-step__next');
const refused = () => one('[role="status"] > strong') ?? one('[aria-label="Step status"] .warning-sign');
/** Enough taps for the longest step of a book; a step that wants more is stuck. */
const MOST_TAPS = 80;
const MOST_STEPS = 40;

export async function create(w: WalkWorld, who: { classId: string; raceId: string | null }): Promise<Made> {
  const { db, user } = await w.player();
  forgetAllKept();
  sessionStorage.clear();
  forgetCampaignSetting();
  // A new character starts at the party's lowest level, so those walked before are out of the party.
  for (const earlier of w.world.tables.actors) earlier.status = 'archived';
  const before = new Set(w.world.tables.actors.map((a) => String(a.id)));
  render(
    <ToastHost>
      <CreateCharacter db={db} user={user} campaign={{ ...w.campaign, role: 'player', line: '' } as never} onDone={() => undefined} />
    </ToastHost>,
  );
  const nameIn = (kind: string, id: string | null) => entryByRef(w.setting.all, kind, id)?.name ?? '';
  // Guided is offered once the setting has been read, and only where it holds a class.
  const guided = () => buttons(/^Guided/)[0];
  if (!(await until(guided))) throw new Stuck('creation');
  await tap(guided()!);
  if (!(await until(() => !guided() && nextButton()))) throw new Stuck('creation');
  const steps: StepMade[] = [];
  let racePicked = false;
  let classPicked = false;
  for (let n = 0; !atReview(); n += 1) {
    if (n > MOST_STEPS) throw new Stuck('creation');
    if (!classPicked) {
      if (one('.score-tile')) await scores();
      else {
        const klass = pickOf(nameIn('class', who.classId));
        const race = who.raceId ? pickOf(nameIn('race', who.raceId)) : null;
        // A kindred and a class may go by one name: the kindred's step comes first.
        if (race && !racePicked) {
          racePicked = true;
          const was = title();
          await tap(race);
          await until(() => title() !== was, 300);
          if (title() !== was) continue;
        } else if (klass) {
          classPicked = true;
          const was = mark();
          await tap(klass);
          if (mark() !== was && !klass.isConnected) continue;
        } else if (racePicked || !who.raceId) throw new Stuck('class');
        else {
          const first = openPicks()[0];
          if (first) await tap(first);
        }
      }
      if (!(await onward())) throw new Stuck(classPicked ? 'class' : 'scores');
      continue;
    }
    const at = title();
    const picked = new Set<string>();
    const done = await finishStep(picked);
    steps.push({ title: at, picked: [...picked], putOff: !done });
    if (!done) {
      const later = one('.creation-step__later');
      if (!later) throw new Stuck('a later step');
      const was = mark();
      await tap(later);
      if (!(await until(() => mark() !== was))) throw new Stuck('a later step');
    }
  }
  await tap(buttons(/^Send to the GM$/)[0]!);
  const made = () => w.world.tables.actors.find((a) => !before.has(String(a.id)));
  if (!(await until(() => made()?.approval === 'pending' || popUp()))) throw new Stuck('send');
  // "3 things still to do": sent all the same.
  const anyway = popUp() && buttons(/send/i, popUp()!).at(-1);
  if (anyway) await tap(anyway);
  if (!(await until(() => made()?.approval === 'pending'))) throw new Stuck('send');
  const id = String(made()!.id);
  cleanup();
  await approve(w, id);

  return { id, steps };
}

async function approve(w: WalkWorld, id: string): Promise<void> {
  const row = w.world.tables.actors.find((a) => a.id === id)!;
  await w.ctx.as('gm', reviewCharacter, { character: toCharacterRef(row as never), decision: 'approved' }).catch(() => {
    throw new Stuck('approval');
  });
}

const pickOf = (name: string): HTMLElement | null => all('.pick-row__pick').find((b) => b.getAttribute('aria-label') === `Pick ${name}`) ?? null;
/** What tells one step from the next: two lists may share a title, so the page's picks count too. */
const mark = () => `${title()}|${atReview()}|${all('.pick-row__name').map((e) => e.textContent).join('|')}`;

/** Every score high, inside what its own box takes: a class with a need is open, and a caster has its full spells. */
async function scores(): Promise<void> {
  for (const input of all('.score-tile input')) await type(input, '15');
}

/** Next: true once the page has moved on. */
async function onward(): Promise<boolean> {
  const was = mark();
  const next = nextButton();
  if (!next) return until(() => mark() !== was, 1000);
  await tap(next);
  await until(() => mark() !== was || refused() || popUp());
  return mark() !== was;
}

/**
 * Answers what the step asks, one pick at a time, until Next lets it go; false when it never does. The names of what was
 * picked go into `names`; not on Who they are, whose picks are the player's own words.
 */
async function finishStep(names: Set<string>): Promise<boolean> {
  const note = (more: readonly string[]) => more.forEach((name) => names.add(name));
  const tried = new Set<string>();
  const at = title();
  const keyOf = (pick: HTMLElement) => pick.getAttribute('aria-label') ?? '';
  for (const input of all('input[type="text"], input:not([type]), textarea').filter((i) => (i as HTMLInputElement).value === '')) await type(input, one('.average-stepper', input.closest('div') ?? document) ? '1' : 'Tam');
  // A number at its average counts once it is touched, as rolled dice.
  await raiseAll();
  // Each table of looks, names and growths is opened and answered: Next lets a player pass them by, and they then stay owed.
  for (const row of all('button.detail-row').filter((b) => !b.classList.contains('detail-row--picked'))) {
    if (!row.isConnected) continue;
    await tap(row);
    if (popUp()) note(await answerPopUp());
    // The shop is a page of its own, and the kit is the walk's gear: straight back.
    else for (const back of buttons(/^Done/)) await tap(back);
  }
  for (let n = 0; n < MOST_TAPS; n += 1) {
    // A roll's own Done goes on to the next page.
    if (title() !== at) return true;
    if (popUp()) {
      note(await answerPopUp());
      continue;
    }
    const pick = openPicks().find((p) => !tried.has(keyOf(p)));
    if (n > 0 || !pick) {
      note(pickedNames());
      if (await onward()) return true;
      if (popUp()) continue;
      await closeTip();
    }
    if (!pick && (await typeOther(n))) continue;
    if (!pick) return false;
    tried.add(keyOf(pick));
    await tap(pick);
  }
  return false;
}

/** A list that holds fewer than the step asks for takes a typed one (the Languages step's Other row). */
async function typeOther(n: number): Promise<boolean> {
  const row = one('.other-row__open');
  if (!row) return false;
  const was = all('.pick-row').length;
  if (row.getAttribute('aria-expanded') !== 'true') await tap(row);
  const form = one('.other-row__form');
  const name = form && one('input', form);
  const add = form && buttons(/^Add/, form)[0];
  if (!name || !add) return false;
  await type(name, `Walker ${n}`);
  await tap(add);
  return until(() => all('.pick-row').length > was, 100);
}
