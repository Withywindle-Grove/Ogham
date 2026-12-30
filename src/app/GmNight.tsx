// The GM's night (scene-build SB26; #1805; page 97, 97-G95 to 97-G97, 97-G99, approved 2026-12-22; the phone's 97-H45 to
// 97-H48 by Claude): one notice on the group's page while its night is open (`GmNight`). First "Party rests until morning", with the
// place's check, rolled once; then, where the night broke or the setting's sleepers roll, who slept well and what each
// answer does. SceneTime.tsx holds the night and sends the morning.
import { useEffect, useRef, useState } from 'react';
import { arrange } from '../core/marchingRows.ts';
import { groupName } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import type { RestCharacter } from '../modules/characters/magicView.ts';
import type { GroupNight, NightResult } from '../modules/expedition/groupNights.ts';
import { loadMarchingOrders, type Marcher } from '../modules/expedition/marchingPlay.ts';
import { nightLines, nightPeople, nightResults, type NightRule } from '../modules/expedition/nightRules.ts';
import { ruleBlocks, type RuleBlock } from '../modules/expedition/placeRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { RuleBook } from '../ui/RuleBook.tsx';
import { RefreshFailedRow } from '../ui/WhereToParts.tsx';
import { useAccentTurn } from './accentTurn.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { loadRestCharacters } from './NightRest.tsx';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import { NIGHT_WORDS } from './restWords.ts';
import './GmNight.css';

/** One circle of "Who slept well?". */
export interface Sleeper {
  id: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
}

function Line({ name, words }: { name: string; words: string }) {
  return (
    <p>
      <span className="night__name">{name}</span> {words}
    </p>
  );
}

/** The night asks what came: the encounter, or nothing (97-G95). */
export function NightAsk({ check, onEncounter, onQuiet }: { /** The place's check, once for the night; null: none. */ check: string | null; onEncounter: () => void; onQuiet: () => void }) {
  const { turn } = useAccentTurn(true, true);
  return (
    <div ref={turn} className="night">
      <div className="night__buttons">
        <button type="button" className="button-secondary" onClick={onEncounter}>
          <Icon name={ENCOUNTER_MARK} size={28} />
          Encounter
        </button>
        <button type="button" className="button-primary" onClick={onQuiet}>
          <Icon name="night-sleep" size={28} />
          Quiet night
        </button>
      </div>
      {check && (
        <div className="night__lines">
          <Line name="Encounters." words={check} />
        </div>
      )}
    </div>
  );
}

/** Who slept well, what each answer does in this setting, and Morning (97-G96, 97-G97, 97-G99). With nobody to ask, Morning alone. */
export function NightSlept({
  db,
  campaignId,
  sleepers,
  well,
  lines,
  focus = false,
  onToggle,
  onMorning,
}: {
  db: Db;
  campaignId: string;
  sleepers: readonly Sleeper[];
  well: ReadonlySet<string>;
  lines: { well: string; badly: string };
  /** The GM's own tap brought it: the first circle takes the focus from the button that is gone. */
  focus?: boolean;
  onToggle: (id: string) => void;
  onMorning: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) box.current?.querySelector('button')?.focus();
  }, [focus]);
  const { turn } = useAccentTurn(true, true);
  return (
    <div className="night" ref={box}>
      {sleepers.length > 0 && (
        <>
          <div className="night__who">
            <p>{NIGHT_WORDS.who}</p>
            <div className="night__circles" role="group" aria-label={NIGHT_WORDS.who}>
              {sleepers.map(({ id, name, initials, portraitAssetId }) => (
                <button key={id} type="button" className="night__circle" aria-label={name} aria-pressed={well.has(id)} onClick={() => onToggle(id)}>
                  <Portrait db={db} campaignId={campaignId} assetId={portraitAssetId} name={name} initials={initials} size="medium" />
                </button>
              ))}
            </div>
          </div>
          <div className="night__lines">
            <Line name="Slept well." words={lines.well} />
            <Line name="Slept badly." words={lines.badly} />
          </div>
        </>
      )}
      <button ref={turn} type="button" className="button-primary night__morning" onClick={onMorning}>
        <Icon name="sunrise" size={28} />
        Morning
      </button>
    </div>
  );
}

/** The notice round either of the two (SB2): its title, the setting's rule on a night, and ✕, which puts the night away. */
export function nightNotice({ night, quiet, split, rule, below, onClose }: { night: GroupNight; /** The sleepers of a quiet night roll too (nrs-12). */ quiet: boolean; split: boolean; rule: readonly RuleBlock[] | null; below: GmNotice['below']; onClose: () => void }): GmNotice {
  const words = night.broken ? 'The night is broken' : quiet ? 'A quiet night' : `${split ? groupName(night.group) : 'Party'} rests until morning`;
  return {
    id: `${night.id}:${night.broken ? 'broken' : quiet ? 'quiet' : 'ask'}`,
    icon: 'night-sleep',
    words,
    // The line itself is no tap: ✕ alone puts a night away.
    onTap: null,
    onClose,
    side: rule && <RuleBook name="Night’s rest" blocks={rule} />,
    below,
  };
}

/** What a group's open night needs from the Scene. */
export interface GmNightNow {
  night: GroupNight;
  split: boolean;
  /** The group's characters in play. */
  group: readonly Pick<Marcher, 'id' | 'name' | 'portraitAssetId'>[];
  /** The setting's rule on a night: what it does, and its words for the rule book. */
  rule: NightRule | null;
  /** The place's check, once for the night; null: none. */
  check: string | null;
  onEncounter: () => void;
  onPutAway: () => void;
  /** The morning, with what each one gets. */
  onMorning: (results: NightResult[]) => void;
  /** The party could not be read: nothing happened. */
  onUnread: () => void;
}

/**
 * A group's open night as its page's notice. The party's spells and uses are read once the night stands, and again at
 * the morning, so a spell cast meanwhile counts. Nothing the GM taps here is kept before Morning: after a reload a
 * quiet night asks again.
 */
export function GmNight({ db, campaignId, setting, now: { night, split, group, rule, check, onEncounter, onPutAway, onMorning, onUnread } }: { db: Db; campaignId: string; setting: CampaignSetting | null; now: GmNightNow }) {
  const line = useLogVersion();
  // `order`: as the page's marching order stands, the front at the right (97-G97).
  const [read, setRead] = useState<{ people: readonly RestCharacter[]; order: readonly string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [quiet, setQuiet] = useState(false);
  // Everyone sleeps well through a quiet night until the GM taps one off; through a broken one nobody does (nrs-2).
  const [tapped, setTapped] = useState<{ broken: boolean; ids: ReadonlySet<string> }>({ broken: night.broken, ids: new Set() });
  const ending = useRef(false);
  const members = group.map((m) => m.id).join(' ');
  useEffect(() => {
    let live = true;
    const ids = members.split(' ').filter(Boolean);
    void Promise.all([loadRestCharacters(db, setting, ids), loadMarchingOrders(db, campaignId)]).then(([people, orders]) => {
      if (!live) return;
      setFailed(!people);
      if (!people) return;
      const rows = orders === 'error' ? [] : (orders.find((o) => o.group === night.group)?.rows ?? []);
      setRead({ people: people.map((p) => p.rest), order: arrange(rows, ids).flat().reverse() });
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, setting, members, night.group, line, tries]);

  const asked = read ? nightPeople(read.people, rule) : [];
  const letters = circleInitials(group);
  const sleepers = (read?.order ?? []).flatMap((id): Sleeper[] => {
    const who = asked.includes(id) ? group.find((m) => m.id === id) : undefined;
    return who ? [{ id, name: who.name, initials: letters.get(id) ?? '?', portraitAssetId: who.portraitAssetId ?? null }] : [];
  });
  const changed = tapped.broken === night.broken ? tapped.ids : new Set<string>();
  const well = night.broken ? changed : new Set(asked.filter((id) => !changed.has(id)));
  const toggle = (id: string) => {
    const ids = new Set(changed);
    if (!ids.delete(id)) ids.add(id);
    setTapped({ broken: night.broken, ids });
  };

  /** The morning, from what the party has now; `everyone` slept well without a question. */
  async function morning(everyone: boolean) {
    if (ending.current) return;
    ending.current = true;
    const people = await loadRestCharacters(db, setting, group.map((m) => m.id));
    ending.current = false;
    if (!people) return onUnread();
    const characters = people.map((p) => p.rest);
    // Through a quiet night whoever the GM did not tap off slept well, also one who joined since the circles were drawn.
    const slept = night.broken ? well : new Set(characters.map((c) => c.id).filter((id) => everyone || !changed.has(id)));
    onMorning(nightResults(characters, slept, rule));
  }

  const asks = !night.broken && !quiet;
  const below = asks ? (
    <NightAsk
      check={check}
      onEncounter={onEncounter}
      // The party not read yet counts as one with a circle: the next step asks, and its circles come with the read.
      onQuiet={() => (rule?.rolls && (!read || asked.length > 0) ? setQuiet(true) : void morning(true))}
    />
  ) : read ? (
    <NightSlept db={db} campaignId={campaignId} sleepers={sleepers} well={well} lines={nightLines(read.people, rule)} focus={quiet} onToggle={toggle} onMorning={() => void morning(false)} />
  ) : failed ? (
    <RefreshFailedRow words={NIGHT_WORDS.unread} onRetry={() => setTries((n) => n + 1)} />
  ) : (
    <SkeletonRows rows={2} label="Reading the party" />
  );
  const blocks: RuleBlock[] | null = rule?.text ? [...ruleBlocks(rule.text), ...(rule.source ? [{ kind: 'source' as const, text: rule.source }] : [])] : null;
  return <GmNoticeSource source="night" notices={[nightNotice({ night, quiet, split, rule: blocks, below, onClose: onPutAway })]} />;
}
