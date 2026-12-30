// Arcana and Divinity (specs/magic-tab.md, MGT11, #2142; page 104, frames 104-E1 to E8 and Q12 to Q15, the tablet
// approved by Francis 2026-12-23 and 2026-12-24, the phone by Claude 2026-12-24): the list that each tile opens, and what
// a row opens. Arcana lists the packs' downtime activities; Divinity lists the turning, the divine powers, then the
// activities. A list has no button and no embers: they are in the row's own pop-up.
import { Fragment, useState, type ReactNode } from 'react';
import './ArcanaDivinity.css';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { usesWords, type DivinePower, type ListedActivity } from '../modules/characters/magicLists.ts';
import { noPlayRow, useAbility, type CharacterPlay } from '../modules/characters/playState.ts';
import type { Turning } from '../modules/characters/turning.ts';
import { blocksOfRead, tablesOf } from '../modules/expedition/placeRules.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookTypeScope, Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useDowntimeNotYet } from './downtimeNotYet.tsx';
import { EntryPinStar } from './player/PlayerTraits.tsx';
import { registry } from './services.ts';
import { PowerSheet } from './SpellSheet.tsx';
import { TurnSheet } from './turnUndead.tsx';

type Setting = Pick<CampaignSetting, 'all' | 'packs'>;

interface Row {
  key: string;
  icon: SetIconName;
  name: string;
  line: string;
  /** Pinned as a trait of this name; an activity has no star. */
  pinned?: true;
  sheet: (onClose: () => void) => ReactNode;
}

/** The page as the pack names it, after the pack's short name. */
const sourceOf = (setting: Setting, packId: string | null, page: string) => {
  const pack = setting.packs.find((p) => p.packId === packId);
  return packAndPage(pack?.shortName ?? '', page, pack?.sourceTitles);
};

export function ArcanaDivinitySheet({
  kind,
  db,
  user,
  setting,
  character,
  play,
  turning,
  powers,
  activities,
  onChanged,
  onClose,
}: {
  kind: 'arcana' | 'divinity';
  db: Db;
  user: CurrentUser;
  setting: Setting;
  character: MyCharacter;
  play: CharacterPlay;
  turning: Turning | null;
  powers: readonly DivinePower[];
  activities: readonly ListedActivity[];
  onChanged: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const shared = { db, user, setting, character, play, onChanged };
  const star = (name: string, named: boolean) => <EntryPinStar db={db} user={user} character={character} name={name} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} named={named} plain />;
  const rows: Row[] = [
    ...(turning ? [{ key: 'turning', icon: turning.icon, name: turning.name, line: usesWords(turning.uses), pinned: true as const, sheet: (close: () => void) => <TurnSheet {...shared} turning={turning} onClose={close} /> }] : []),
    ...powers.map((power): Row => ({
      key: `power:${power.name}`,
      icon: power.icon,
      name: power.name,
      line: [usesWords({ count: power.uses, per: power.per }), power.blurb].filter(Boolean).join(', '),
      pinned: true,
      sheet: (close) => <DivinePowerSheet {...shared} power={power} star={star(power.name, false)} onClose={close} />,
    })),
    ...activities.map((activity): Row => ({
      key: `activity:${activity.packId}:${activity.id}`,
      icon: activity.icon,
      name: activity.name,
      line: [activity.time, activity.cost].filter(Boolean).join(', '),
      sheet: (close) => <ActivitySheet setting={setting} activity={activity} look={kind === 'arcana' ? 'spell' : 'power'} onClose={close} />,
    })),
  ];
  // One power and no activity: the list would only be a tap more (MGT11).
  const only = kind === 'divinity' && rows.length === 1 && activities.length === 0 ? rows[0] : undefined;
  if (only) return only.sheet(onClose);
  const word = kind === 'arcana' ? 'Arcana' : 'Divinity';
  const stars = rows.some((r) => r.pinned);
  const shown = rows.find((r) => r.key === open);
  return (
    <>
      <BookTypeScope.Provider value>
        <Dialog
          label={word}
          firstRow={
            <div className={`magic-list magic-list--${kind}${shown ? ' magic-list--behind' : ''}`}>
              {rows.length === 0 ? (
                <p className="magic-list__none">Nothing in {word} yet.</p>
              ) : (
                <ul className="magic-list__rows">
                  {rows.map((row) => (
                    <li key={row.key} className="magic-list__row">
                      {row.pinned ? star(row.name, true) : stars && <span className="magic-list__no-star" />}
                      <button type="button" className="magic-list__open" aria-haspopup="dialog" onClick={() => setOpen(row.key)}>
                        <Icon name={row.icon} size={28} />
                        <span className="magic-list__words">
                          <span className="magic-list__name">{row.name}</span>
                          {row.line && <span className="visually-hidden">, </span>}
                          {row.line && <span className="magic-list__line">{plainLinks(row.line)}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          }
          onClose={onClose}
        />
      </BookTypeScope.Provider>
      {shown && <Fragment key={shown.key}>{shown.sheet(() => setOpen(null))}</Fragment>}
    </>
  );
}

/**
 * A divine power opened (104-E7, 104-Q15): its words, its embers and Use. Use closes the pop-up and spends one use
 * through `character.useAbility`, with no toast: the Log says it and has its Undo. With none left Use stays a button and
 * says why (hard rule 10).
 */
function DivinePowerSheet({
  db,
  user,
  setting,
  character,
  play,
  power,
  star,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  setting: Setting;
  character: MyCharacter;
  play: CharacterPlay;
  power: DivinePower;
  star: ReactNode;
  onChanged: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const { name, uses, per } = power;
  const spent = Math.min(uses, play.usesSpent[name] ?? 0);
  const packId = entryByRef(setting.all, 'class', character.classRef)?.packId ?? null;
  async function use() {
    const button = tappedButton();
    if (spent >= uses) return blocked.explain(`No uses of ${name} left.`, per ? `They come back each ${per}.` : 'Your GM says when they come back.', button);
    onClose();
    const result = await runCommand(registry, db, user, useAbility, { character, ability: name, spent: spent + 1, of: uses });
    if (!result.ok) return sayFailed(blocked.explain, toast, result.message, button);
    onChanged();
  }
  return (
    <>
      <PowerSheet
        power={{ name, icon: power.icon, facts: [], blocks: blocksOfRead(power.words, tablesOf(setting.all, packId)), source: sourceOf(setting, packId, power.page) }}
        uses={{ left: uses - spent, times: uses }}
        star={star}
        onUse={() => void use()}
        onClose={onClose}
      />
      {blocked.sheet}
    </>
  );
}

/**
 * An activity opened (104-E2 to E5, E8, Q13): the rule, its Time, Cost and Roll after the first paragraph, and one
 * button in the pack's word. Until the downtime page is designed the button stores nothing and says so (MGT11).
 */
function ActivitySheet({ setting, activity, look, onClose }: { setting: Setting; activity: ListedActivity; look: 'spell' | 'power'; onClose: () => void }) {
  const downtime = useDowntimeNotYet();
  const words = blocksOfRead(activity.words, tablesOf(setting.all, activity.packId));
  const first = words[0]?.kind === 'p' && !words[0].lead ? 1 : 0;
  const facts = [
    { label: 'Time', text: activity.time },
    { label: 'Cost', text: activity.cost },
    { label: 'Roll', text: activity.roll },
  ].filter((f) => f.text);
  return (
    <>
      <PowerSheet
        power={{
          name: activity.name,
          icon: activity.icon,
          opening: words.slice(0, first),
          facts,
          blocks: words.slice(first),
          results: activity.results.flatMap((r) => blocksOfRead({ blocks: [{ kind: 'lead', ...r }] })),
          source: sourceOf(setting, activity.packId, activity.page),
        }}
        look={look}
        uses={null}
        act={{ icon: 'hourglass', label: activity.button }}
        onUse={() => downtime.ask(tappedButton())}
        onClose={onClose}
      />
      {downtime.sheet}
    </>
  );
}
