// What Arcana and Divinity list (specs/magic-tab.md, MGT11, #2142; page 104, frames 104-E1 to E8 and Q12 to Q15): the
// packs' downtime activities that this caster has, and a class's divine powers. Pure; the words are the packs' own.
import { priceWords, type Denomination } from '../inventory/coinWords.ts';
import { optionGate, type Choices } from '../library/optionGate.ts';
import type { CampaignPack } from '../library/campaignPacks.ts';
import { magicActivitiesOf, powerIconOf, type MagicActivity } from '../library/magicTabFields.ts';
import { readTraitNote, type RuleText } from '../library/ruleText.ts';
import { titledData } from '../library/sourceTitles.ts';
import type { AttachedPacks } from '../library/attachedPacks.ts';
import type { SetIconName } from '../../ui/iconSet.ts';
import { limited } from './limitedUses.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** An activity with what its row and its pop-up say. */
export interface ListedActivity extends Omit<MagicActivity, 'data'> {
  packId: string;
  /** Its length and its cost, in the pack's words or from its figures; '' where the pack gives none. */
  time: string;
  cost: string;
  /** The dice of its roll; '' without one. */
  roll: string;
  /** The book's words, else the pack's one line; null without either. */
  words: RuleText | null;
  /** What each result of the roll does, then what comes at the end: a lead-in and its words. */
  results: { lead: string; text: string }[];
  /** The page the pack names; '' without. */
  page: string;
}

/** "3 weeks", "1 day"; a length the pack writes in words, as written. */
function lengthWords(value: unknown): string {
  if (!isRecord(value)) return text(value);
  const unit = text(value.unit);
  const amount = typeof value.amount === 'number' ? String(value.amount) : text(value.amount);
  return amount && unit ? `${amount} ${unit}${amount === '1' ? '' : 's'}` : '';
}

/** "400 silver a level", "a favour": the amount in the setting's coins or as written, then what it is for each of. */
function costWords(value: unknown, coins: readonly Denomination[]): string {
  if (!isRecord(value)) return text(value);
  const amount = typeof value.amount === 'number' ? String(value.amount) : text(value.amount) || priceWords(coins, value.amount);
  return amount && [amount, eachWords(text(value.per))].filter(Boolean).join(' ');
}

/** "a level", "an hour"; several words as "each full moon"; '' for none. */
const eachWords = (per: string): string => (!per ? '' : /\s/.test(per) ? `each ${per}` : `${/^[aeiou]/i.test(per) ? 'an' : 'a'} ${per}`);

/** What the reader needs of a campaign's setting. */
export interface ActivitySetting {
  packs: readonly Pick<CampaignPack, 'packId' | 'downtime' | 'sourceTitles'>[];
  choices: Choices;
  attached: Pick<AttachedPacks, 'gate'>;
}

/**
 * The activities of every attached pack that this caster has (`magicActivitiesOf`), the packs in the stack's order and
 * each pack's in its own. One whose option is off, or whose part the campaign leaves out, is not listed (07, `option`).
 * An id counts inside its own pack only (07, Downtime), so two packs' activities of one id both show.
 */
export function listedActivities(setting: ActivitySetting, caster: { classIds: readonly string[]; castingType: string }, coins: readonly Denomination[]): ListedActivity[] {
  return setting.packs.flatMap((pack) => {
    const gate = setting.attached.gate(pack.packId);
    const inPlay = records(pack.downtime?.activities).flatMap((data) => {
      const gated = optionGate({ kind: 'activity', data }, setting.choices, gate);
      return gated.inPlay ? [titledData(gated.data, pack.sourceTitles ?? {})] : [];
    });
    return magicActivitiesOf({ activities: inPlay }, caster).map(({ data, ...activity }): ListedActivity => {
      const rules = readTraitNote(data.rules);
      const roll = isRecord(data.roll) ? data.roll : {};
      const end = isRecord(data.atTheEnd) ? text(data.atTheEnd.text) : text(data.atTheEnd);
      return {
        ...activity,
        packId: pack.packId,
        time: lengthWords(data.duration),
        cost: records(data.costs).map((c) => costWords(c, coins)).filter(Boolean).join(', '),
        roll: text(data.roll) || text(roll.dice),
        words: (rules.words && rules.blocks) || rules.words || text(data.blurb) || null,
        results: [
          ...records(roll.bands).map((b) => ({ lead: [text(b.range) || (typeof b.range === 'number' ? String(b.range) : ''), text(b.label)].filter(Boolean).join(', '), text: text(b.result) })),
          ...(end ? [{ lead: 'At the end', text: end }] : []),
        ].filter((r) => r.lead || r.text),
        page: text(data.source),
      };
    });
  });
}

/** A divine power: an ability of the class that has a number of uses. */
export interface DivinePower {
  /** Its pin's key and its spent uses' key, as every trait's (`character.useAbility`). */
  name: string;
  icon: SetIconName;
  uses: number;
  /** When the uses come back, in the pack's word ("day"); '' without. */
  per: string;
  /** The pack's one line on it; '' without. */
  blurb: string;
  words: RuleText | null;
  page: string;
}

/**
 * The class's divine powers at `level` (MGT11's reading: its abilities with `uses`, from their `fromLevel`), in the
 * pack's order; `turning` is the turning's name, a row of its own.
 */
export function divinePowersOf(klass: Record<string, unknown> | null, level: number, turning: string | null): DivinePower[] {
  return records(klass?.abilities).flatMap((ability) => {
    const power = limited([ability], level, 'class', text(klass?.source))[0];
    if (!power || power.name === turning) return [];
    return [{ name: power.name, icon: powerIconOf(ability), uses: power.uses, per: power.refill, blurb: text(ability.blurb), words: (power.noteBlocks ?? power.note) || null, page: power.page ?? '' }];
  });
}

/** "Once a day", "Twice a fight", "3 times a week", "Once"; '' with no limit. */
export function usesWords(uses: { count: number; per: string } | null): string {
  if (!uses) return '';
  const times = uses.count === 1 ? 'Once' : uses.count === 2 ? 'Twice' : `${uses.count} times`;
  return [times, eachWords(uses.per)].filter(Boolean).join(' ');
}
