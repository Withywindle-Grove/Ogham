// The notices of a room or a day of living that waits (#2271, #2272, #2275; docs/specs/town.md, TWN11, TWN12, L9; pictures
// M94 to M96 and M144): a tile for each, whose tap opens its pop-up. None has a ✕: it goes when it is answered, paid or
// lost. The player's stand among their notices on every page of the Scene (`PlayersInn`, round the pages in PartyGroups.tsx),
// the GM's among the GM's (GmCampaign.tsx). Each makes its three small reads only in a campaign with towns (`townsAreUsed`).
import { createContext, useCallback, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { Icon } from '../ui/icons.tsx';
import '../ui/RaisedTile.css';
import { useVersionOf } from './campaignLog.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { InnWaitPopUp } from './InnWaitPopUp.tsx';
import { loadInnWaits, townsAreUsed, waitWords, type InnWait, type InnWaits } from './innWaits.ts';
import { useLiveRead } from './liveRead.ts';
import { useGmScene } from './useCampaignStore.ts';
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

/** The player's notices of an inn, which `PlayersNotices` draws among the others; null where there are none to read. */
export const PlayersInnContext = createContext<ReactNode>(null);

/**
 * A player's, for all of their characters, given to the notices of the pages inside. It stands over the pages: another
 * page or a turned tablet reads nothing again and shuts no pop-up. `asPlayer`: the GM's view as that player.
 */
export function PlayersInn({ children, ...props }: NoticesProps & { asPlayer?: string | undefined; children: ReactNode }) {
  const { rows, popUp } = useInnWaits(props, false);
  return (
    <PlayersInnContext.Provider value={props.active ? <InnTiles rows={rows} /> : null}>
      {children}
      {popUp}
    </PlayersInnContext.Provider>
  );
}

/** The same, alone. */
export function PlayersInnNotices(props: NoticesProps & { asPlayer?: string | undefined }) {
  return (
    <PlayersInn {...props}>
      <PlayersInnContext.Consumer>{(tiles) => tiles}</PlayersInnContext.Consumer>
    </PlayersInn>
  );
}

function InnTiles({ rows }: Pick<ReturnType<typeof useInnWaits>, 'rows'>) {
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
    </>
  );
}

/** The GM's on the Scene, whatever group it shows. `active`: the GM's Scene shows. */
export function GmSceneInnNotices({ setting, ...props }: NoticesProps & { setting: CampaignSetting | null }) {
  const town = useGmScene(props.db, props.active ? props.user.id : null, props.campaignId).value?.town;
  return <GmInnNotices {...props} active={props.active && townsAreUsed(setting, (town?.where.size ?? 0) > 0)} />;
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
