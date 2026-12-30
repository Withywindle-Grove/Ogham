// The notices of a room or a day of living that waits (#2271, #2272, #2275; docs/specs/town.md, TWN11, TWN12, L9; pictures
// M94 to M96 and M144): a tile for each, whose tap opens its pop-up. None has a ✕: it goes when it is answered, paid or
// lost. Parts only: the player's page and the GM's page of a town, and of an expedition, mount them; each reads for itself.
import { useCallback, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { Icon } from '../ui/icons.tsx';
import '../ui/RaisedTile.css';
import { useVersionOf } from './campaignLog.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { InnWaitPopUp } from './InnWaitPopUp.tsx';
import { loadInnWaits, waitWords, type InnWait, type InnWaits } from './innWaits.ts';
import { useLiveRead } from './liveRead.ts';
import './PlayersNotices.css';

interface NoticesProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The page shows. */
  active: boolean;
}

const asRead = (read: InnWaits) => read;
const iconOf = (wait: InnWait) => (wait.kind === 'day' ? ('two-coins' as const) : ('night-sleep' as const));

function useInnWaits({ db, user, campaignId, active, asPlayer }: NoticesProps & { asPlayer?: string | undefined }, asGm: boolean) {
  const load = useCallback(() => loadInnWaits(db, user.id, campaignId, asPlayer).catch(() => null), [db, user.id, campaignId, asPlayer]);
  const { value, read } = useLiveRead({ load, hold: asRead, active, version: useVersionOf('innWaits') });
  /** What was tapped, as it stood then: another answer may end it while its pop-up is open. */
  const [opened, setOpened] = useState<{ wait: InnWait; who: PartyMember } | null>(null);
  const rows = (value?.waits ?? []).flatMap((wait) => {
    const who = value!.party.find((one) => one.id === wait.actorId);
    return who ? [{ wait, words: waitWords(wait, who.name), open: () => setOpened({ wait, who }) }] : [];
  });
  const now = opened && value?.waits.find((wait) => wait.kind === opened.wait.kind && wait.id === opened.wait.id);
  const popUp = opened && value && (
    <InnWaitPopUp key={opened.wait.id} db={db} user={user} wait={now ?? opened.wait} open={now !== undefined} who={opened.who} coins={value.coins} asGm={asGm} again={read} onClose={() => setOpened(null)} />
  );
  return { rows, popUp };
}

/** A player's, for all of their characters. `asPlayer`: the GM's view as that player. */
export function PlayersInnNotices(props: NoticesProps & { asPlayer?: string | undefined }) {
  const { rows, popUp } = useInnWaits(props, false);
  return (
    <>
      {rows.map(({ wait, words, open }) => (
        <div key={`${wait.kind}/${wait.id}`} className="notice-tile raised-tile--glowing notice-tile--line" role="group" aria-label={words}>
          <button type="button" className="notice-tile__open" aria-haspopup="dialog" onClick={open}>
            <span className="notice-mark" aria-hidden="true">
              <Icon name={iconOf(wait)} size={32} />
            </span>
            <span className="notice-tile__title">{words}</span>
          </button>
        </div>
      ))}
      {popUp}
    </>
  );
}

/** The GM's, for every character: in the GM's notices. */
export function GmInnNotices(props: NoticesProps) {
  const { rows, popUp } = useInnWaits(props, true);
  return (
    <>
      <GmNoticeSource source="inn" notices={rows.map(({ wait, words, open }): GmNotice => ({ id: `${wait.kind}/${wait.id}`, icon: iconOf(wait), words, onTap: open }))} />
      {popUp}
    </>
  );
}
