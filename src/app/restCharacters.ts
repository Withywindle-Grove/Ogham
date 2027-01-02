// The characters as a rest reads them (their spells, slots and limited-use powers): for the rest prompt (NightRest.tsx), a
// group's night (GmNight.tsx) and a camp's morning (campMorning.ts).
import type { Db } from "../core/supabase.ts";
import type { CharacterRef } from "../modules/characters/commands.ts";
import { itemPowersOf } from "../modules/characters/itemPowers.ts";
import type { RestCharacter, UsesPower } from "../modules/characters/magicView.ts";
import { lostBooksOf, standingCut } from "../modules/characters/memorisePray.ts";
import { limitedAbilities, slotsOf, type LimitedAbility } from "../modules/characters/playState.ts";
import { spentPowers } from "../modules/characters/powers.ts";
import { loadRestActors } from "../modules/characters/restLoad.ts";
import { settledChoices, type CampaignSetting } from "../modules/library/settingInPlay.ts";
import { characterFigures } from "./fromSetting.ts";
import { replacedSpells } from "./patronGarb.ts";

/** One character as the rest prompt reads them: who (for the commands), their name, and the rest's facts. */
export interface Rester {
  ref: CharacterRef;
  name: string;
  rest: RestCharacter;
  /** The powers of the items they carry (RC-10, #988): the full rest gives their uses back as a class ability's. */
  items?: LimitedAbility[];
}

/**
 * The characters, in the order given, with their spells (character_play) and what the setting gives them: their spell
 * slots and their class's and race's limited-use powers (as the full rest has always read them). Null if unreadable.
 */
export async function loadRestCharacters(
  db: Db,
  setting: CampaignSetting | null,
  ids: readonly string[],
): Promise<Rester[] | null> {
  const actors = await loadRestActors(db, ids);
  const spells = setting?.all.filter((e) => e.kind === "spell") ?? [];
  return (
    actors?.map((a) => {
      const figures = characterFigures(
        setting,
        {
          level: a.level,
          fields: a.fields,
          creation: a.creation,
          classRef: a.classRef,
          raceRef: a.raceRef,
        },
        [],
      );
      const items = itemPowersOf(a.items, a.level);
      const casting = figures.klass?.spellcasting as
        | { type?: unknown }
        | null
        | undefined;
      return {
        ref: a.ref,
        name: a.name,
        items,
        rest: {
          id: a.ref.id,
          play: a.play,
          slots: slotsOf(figures.filled),
          // The patron's penalty cuts a level when the chosen spells become ready (MP-2); a book caster studies
          // nothing of a lost book (#2204).
          limits: {
            cut: standingCut(a.standing),
            // The spells the patron replaced are ready until this rest (pcp-6).
            ...(setting ? { replaced: replacedSpells(setting, a) } : {}),
            ...(casting?.type === "book"
              ? { lost: lostBooksOf(a.spellBooks, spells).lost }
              : {}),
          },
          // The class's and kindred's powers, then the carried items' (RC-10, #988): their uses come back alike.
          powers: [
            ...limitedAbilities(figures.klass, figures.race, a.level),
            ...items,
          ]
            .map((p): UsesPower => ({ name: p.name, uses: p.uses, refill: p.refill }))
            // The powers of a class with no spell slots, used today (#1998).
            .concat(
              setting
                ? spentPowers(
                    {
                      klass: figures.klass,
                      classRef: a.classRef,
                      level: a.level,
                      choices: settledChoices(setting),
                      all: setting.all,
                    },
                    a.play.spellsCast,
                  )
                : [],
            ),
        },
      };
    }) ?? null
  );
}
