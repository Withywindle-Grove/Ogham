// Add item on the new Pack tab (docs/specs/pack-tab.md, PKT10; #1883; page 100, 100-P21, P22, Q21, Q22): the search, the strip
// of types, and every attached pack's things in one list. A plus adds one at once and becomes − N +; the row says where it
// went. The list itself is `AddItemList`, which the GM's shop has too (#2260).
import { memo, useCallback, useState } from 'react';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { isGm, type CurrentUser } from '../../core/commands.ts';
import { listWords, withThe } from '../../core/nameWords.ts';
import type { Db } from '../../core/supabase.ts';
import { baseArmourChoices } from '../../modules/characters/play.ts';
import type { AddPlace } from '../../modules/inventory/addItemTable.ts';
import type { EncumbranceRules } from '../../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../../modules/inventory/inventory.ts';
import { shownName } from '../../modules/inventory/packView.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { entryByRef, type ResolvedEntry } from '../../modules/library/stack.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Stepper } from '../../ui/parts.tsx';
import { ThingRow } from '../../ui/ThingRow.tsx';
import { BaseArmourChoice } from '../BaseArmour.tsx';
import type { OpenCampaign } from '../Campaigns.tsx';
import { bundleOf } from '../itemCopy.ts';
import { AddItemList, itemIconOf } from './AddItemList.tsx';
import { rowKey, useAddRuns, type AddedRow } from './useAddRuns.tsx';

/** The most of one thing that one visit adds. */
const MOST = 999;

/** "in the backpack", "worn": a plain container's name in small letters, a name of its own ("Wren's Sack") as it is. */
function whereWords(place: AddPlace): string {
  if (place.kind === 'worn') return 'worn';
  if (place.kind === 'inHand') return 'in hand';
  if (place.kind !== 'container') return 'carried loose';
  const name = shownName(place.line?.name ?? '');
  return `in ${withThe(/^\p{Lu}[\p{Ll} -]*$/u.test(name) ? name.toLocaleLowerCase() : name)}`;
}

function haveWords(have: number, places: readonly AddPlace[]): string {
  if (have === 0) return '';
  const where = [...new Set(places.map(whereWords))];
  return `You have ${have.toLocaleString('en')}${where.length > 0 ? `, ${listWords(where)}` : ''}`;
}

const AddRow = memo(function AddRow({
  entry,
  have,
  row,
  rules,
  onOpen,
  onCount,
  onMost,
}: {
  entry: ResolvedEntry;
  /** How many the character has, as last read. */
  have: number;
  row: AddedRow | undefined;
  rules: EncumbranceRules;
  onOpen: (entry: ResolvedEntry) => void;
  /** `first`: this pop-up has not added it before. */
  onCount: (entry: ResolvedEntry, before: number, added: number, first: boolean) => void;
  onMost: (most: number) => void;
}) {
  const bundle = bundleOf(entry);
  const added = row?.added ?? 0;
  const most = Math.max(1, Math.floor(MOST / bundle));
  const name = shownName(entry.name);
  return (
    <ThingRow
      star={false}
      beside
      icon={itemIconOf(entry, rules)}
      name={name}
      line={haveWords(row ? row.before + added : have, added > 0 ? row!.places : [])}
      onOpen={() => onOpen(entry)}
      end={
        <Stepper
          fromPlus
          label={name}
          value={added / bundle}
          figure={added.toLocaleString('en')}
          min={0}
          max={most}
          onChange={(count) => onCount(entry, row?.before ?? have, count * bundle, row === undefined)}
          onLimit={() => onMost(most * bundle)}
        />
      }
    />
  );
});

export function PackAdd({
  db,
  user,
  campaign,
  carrier,
  setting,
  mode,
  lines,
  onClose,
  onCustom,
  onChanged,
  onAdded,
}: {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id'>;
  carrier: NamedCarrier;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** The character's own lines. */
  lines: InventoryLine[];
  onClose: () => void;
  /** Make a thing that is not in the rules; the name is the search that found nothing, or ''. */
  onCustom: (name: string) => void;
  /** After each saved change. */
  onChanged: () => void;
  /** Each line that an add answered. */
  onAdded: (line: InventoryLine) => void;
}) {
  const blocked = useBlockedSheet();
  /** Magic armour whose base is picked when it is found: asked with its first plus. */
  const [asking, setAsking] = useState<{ entry: ResolvedEntry; before: number; choices: readonly string[] } | null>(null);
  const { rows: added, setAdded } = useAddRuns({ db, user, campaignId: campaign.id, carrier, setting, mode, lines, onChanged, onAdded });
  const rules = setting.encumbrance;

  const count = useCallback(
    (entry: ResolvedEntry, before: number, next: number, first: boolean) => {
      const choices = first ? baseArmourChoices(entry.data.armour) : null;
      if (choices) setAsking({ entry, before, choices });
      else setAdded(entry, before, next);
    },
    [setAdded],
  );
  const { explain } = blocked;
  const mostAdded = useCallback((most: number) => explain(`${most} at most`, 'Close Add item and open it again to add more.'), [explain]);

  const answerBase = (base: string | null) => {
    if (asking) setAdded(asking.entry, asking.before, bundleOf(asking.entry), base);
    setAsking(null);
  };
  return (
    <AddItemList
      label="Add item"
      setting={setting}
      gm={isGm(user, campaign.id)}
      lines={lines}
      rowOf={(entry, youHave, onOpen) => <AddRow key={rowKey(entry)} entry={entry} have={youHave} row={added.get(rowKey(entry))} rules={rules} onOpen={onOpen} onCount={count} onMost={mostAdded} />}
      onCustom={onCustom}
      onClose={onClose}
      over={
        <>
          {asking && (
            <Dialog label="Which base armour?" onClose={() => setAsking(null)}>
              <BaseArmourChoice choices={asking.choices} nameOf={(ref) => entryByRef(setting.items, 'item', ref)?.name ?? ref} selected={null} onPick={answerBase} />
              <div className="dialog__actions">
                <button type="button" className="button-secondary" onClick={() => answerBase(null)}>
                  Choose later
                </button>
              </div>
            </Dialog>
          )}
          {blocked.sheet}
        </>
      }
    />
  );
}
