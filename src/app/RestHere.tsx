// "Rest here" in a town (#2273; docs/specs/town.md, TWN11; mockups M124 and M125, approved 2026-12-27; twn-74: "Sleep"): how
// long, each choice with the end that it has, the book's words on a full day, and one button. It reads when it opens. A rest
// moves no clock, and the player still walks about the town. A setting with no full day offers Sleep alone.
import { useId, useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadRest, restHere, type RestKind, type RestOutcome } from '../modules/requests/townRest.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { SkeletonRows } from '../ui/parts.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import { NotRead } from './NotRead.tsx';
import { registry } from './services.ts';
import { endLabel, endWords, REST_HERE_WORDS, townTime } from './townRestRead.ts';
import { useOpenRead } from './useOpenRead.tsx';
import { useServiceActs } from './useServiceActs.tsx';
import './PlayersNotices.css';
import './TownRest.css';

interface Choice {
  kind: RestKind;
  name: string;
  icon: SetIconName;
  ends: number;
  words: string | null;
}

export function RestHere({ db, user, campaignId, character, player, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** Who goes to rest: the reader's character. */
  character: Buyer;
  /** In the GM's view as a player: that player's user id. */
  player?: string;
  onClose: () => void;
}) {
  const group = useId();
  const { sheet, explain } = useBlockedSheet();
  const links = useLinkDetails(db, campaignId);
  const { value: read, failed, again } = useOpenRead(`${campaignId}|${character.id}|${player ?? ''}`, async () => {
    const [open, setting, settings] = await Promise.all([loadRest(db, { campaignId, who: character.id }, player), loadCampaignSetting(db, user.id, campaignId), loadCampaignSettings(db, campaignId)]);
    return open && setting && { rest: open.rest, time: townTime(setting, settings) };
  });
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: REST_HERE_WORDS.offline, onRefused: again });
  const [picked, setPicked] = useState<RestKind>('sleep');

  const { mine = null, sleepEnds = null, fullDay = null } = read?.rest ?? {};
  const choices: Choice[] = [
    ...(sleepEnds === null ? [] : [{ kind: 'sleep' as const, name: 'Sleep', icon: 'night-sleep' as const, ends: sleepEnds, words: null }]),
    ...(fullDay ? [{ kind: 'day' as const, name: 'A full day', icon: 'sun' as const, ends: fullDay.ends, words: fullDay.text }] : []),
  ];
  const chosen = choices.find((c) => c.kind === picked) ?? choices[0];

  const go = ({ kind, ends }: Choice) =>
    act<RestOutcome>(
      'rest',
      restHere.name,
      () => runCommand(registry, db, user, restHere, { guest: { id: character.id, campaignId, ownerUserId: character.ownerUserId }, kind }),
      (done, button) => {
        if (!done.done) {
          explain(done.message, '', button);
          again();
          return null;
        }
        onClose();
        return `You rest until ${endWords(ends, read!.time)}`;
      },
    );

  const cards = choices.length > 0 && read && (
    <div className="rest-here__choices" role="radiogroup" aria-label="How long">
      {choices.map(({ kind, name, icon, ends }) => (
        <label key={kind} className="rest-here__choice">
          <input type="radio" className="visually-hidden" name={group} value={kind} checked={kind === chosen!.kind} onChange={() => setPicked(kind)} />
          <Icon name={icon} size={30} />
          <span className="rest-here__text">
            <span className="rest-here__name">{name}</span> <span>{endLabel(ends, read.time)}</span>
          </span>
        </label>
      ))}
    </div>
  );
  /** Nothing to choose: why, on the ✕'s line. */
  const why = read && !chosen ? <p className="notice-words">{mine ? `You rest until ${endWords(mine.ends, read.time)}.` : REST_HERE_WORDS.noRoom}</p> : null;
  const waits = <div className="rest-here__waits">{failed ? <NotRead what="the ways to rest" onRetry={again} /> : <SkeletonRows rows={3} label={REST_HERE_WORDS.reading} />}</div>;
  return (
    <SheetScope.Provider value>
      <Dialog label={REST_HERE_WORDS.rest} firstRow={cards || why || waits} onClose={onClose}>
        {chosen?.words && (
          <p className="notice-words rest-here__words">
            <LinkedNote text={chosen.words} home={null} links={links} />
          </p>
        )}
        {chosen && (
          <div className="dialog__actions">
            <button type="button" className="button-primary" aria-busy={busy !== null || undefined} onClick={() => void go(chosen)}>
              <Icon name="night-sleep" size={24} />
              {REST_HERE_WORDS.rest}
            </button>
          </div>
        )}
        <SheetScope.Provider value={false}>{sheet}</SheetScope.Provider>
      </Dialog>
    </SheetScope.Provider>
  );
}
