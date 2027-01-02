// A character taken up one level through the app's own level page (`npm run pack:walk`, #2867).
import { cleanup, render } from '@testing-library/react';
import { LevelUpPreview } from '../../app/LevelUpPreview.tsx';
import { loadCharacterSheet } from '../../core/characterSheet.ts';
import { fieldsInPlay, fieldsOffFor } from '../../modules/library/optionGate.ts';
import { ToastHost } from '../../ui/ToastHost.tsx';
import { all, answerPopUp, buttons, one, Stuck, tap, until } from './hand.ts';
import type { Taken } from './walked.ts';
import type { WalkWorld } from './world.tsx';

/** The level's choices not made yet: a made one reads "change". */
const choiceRows = () => all('section[aria-labelledby^="level-up-choices"] .list-row button, section[aria-labelledby^="level-up-choices"] button.list-row').filter((b) => /, (choose|roll)$/.test(b.getAttribute('aria-label') ?? ''));

/** The sheet's fields that this character has. */
export const fieldsOf = (w: WalkWorld, character: { classRef: string | null; raceRef: string | null }) => fieldsInPlay(w.fieldDefs, fieldsOffFor(w.setting, character)).filter((f) => !f.hidden);

export async function takeLevel(w: WalkWorld, id: string): Promise<Taken> {
  const { db, user } = await w.player();
  const character = await loadCharacterSheet(db, id, true);
  if (!character) throw new Stuck('sheet');
  const to = character.level + 1;
  let closed = false;
  render(
    <ToastHost>
      <LevelUpPreview
        setting={w.setting}
        character={{ name: character.name, level: character.level, hpMax: character.hpMax, fields: character.fields, creation: character.creation, classRef: character.classRef, raceRef: character.raceRef, expertise: character.expertise, spellBook: character.spellBook }}
        levels={[to]}
        taking={{ db, user, who: { id, campaignId: w.campaign.id, ownerUserId: user.id }, fieldDefs: fieldsOf(w, character), needsMet: true }}
        onClose={() => {
          closed = true;
        }}
      />
    </ToastHost>,
  );
  const confirm = () => buttons(/^Confirm level /)[0];
  if (!(await until(confirm))) throw new Stuck('level');
  for (const raise of buttons(/^Raise Hit points/)) await tap(raise);
  const asked = choiceRows().map((b) => (b.getAttribute('aria-label') ?? '').replace(/, (choose|roll)$/, ''));
  const picked: string[][] = [];
  for (let n = 0; n < 40 && choiceRows()[0]; n += 1) {
    const left = choiceRows().length;
    await tap(choiceRows()[0]!);
    // The level page is a pop-up itself: the choice's own opens over it.
    if (all('[role="dialog"]').length > 1) picked.push(await answerPopUp());
    if (choiceRows().length >= left) break;
  }
  await tap(confirm()!);
  const taken = () => w.world.tables.actors.find((a) => a.id === id)?.level === to;
  const gone = await until(() => (closed && taken()) || one('[role="status"] > strong') || all('[role="dialog"]').length > 1);
  cleanup();
  if (!gone || !taken()) throw new Stuck('level');
  return { level: to, asked, picked };
}
