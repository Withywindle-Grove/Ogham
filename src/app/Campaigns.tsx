import { useEffect, useState, type FormEvent } from 'react';
import { redeemInvite } from '../core/campaignCommands.ts';
import { runCommand, type BaseRole, type CurrentUser } from '../core/commands.ts';
import { normalizeInviteCode, peekInvite, type InvitePreview } from '../core/invites.ts';
import { loadMyCampaigns, roleLine, type CampaignSummary } from '../core/myCampaigns.ts';
import { keepOnlyCampaigns } from './packCache.ts';
import type { Db } from '../core/supabase.ts';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import './SignIn.css';
import './Campaigns.css';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { BookToasts, ErrorToast } from '../ui/ToastHost.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoButton } from '../ui/parts.tsx';

/** What a campaign page needs to open before its own screens exist. */
/** The picker's words (#1133 R4-1, R4-2, Francis 2026-12-19): one fact on the face, the how-to behind an ⓘ. */
export const CAMPAIGNS_WORDS = {
  empty: 'No campaigns yet.',
  emptyHow: 'Start one as GM, or enter an invite code from your GM.',
  aboutNew: 'You can be the GM in one campaign and a player in another. Each is kept separate.',
} as const;

export interface OpenCampaign {
  id: string;
  name: string;
  role: BaseRole;
  line: string | null;
  /** When its GM retired it (read only), or null. */
  retiredAt?: string | null;
}

// "Your campaigns": every campaign with your role (retired ones folded away at the end), start a new one, or
// enter an invite code.
export function CampaignPicker({
  db,
  userId,
  onOpen,
  onNew,
  onInviteCode,
}: {
  db: Db;
  userId: string;
  onOpen: (campaign: OpenCampaign) => void;
  onNew: () => void;
  onInviteCode: (code: string) => void;
}) {
  const [campaigns, setCampaigns] = useState<CampaignSummary[] | null | 'error'>(null);
  const [version, setVersion] = useState(0);
  const [aboutNew, setAboutNew] = useState(false);

  useEffect(() => {
    let current = true;
    loadMyCampaigns(db, userId).then(
      (list) => {
        if (!current) return;
        setCampaigns(list ?? 'error');
        // A campaign no longer yours (left, removed, deleted) loses its setting rules stored on this device (perf fix 2b).
        if (list) void keepOnlyCampaigns(userId, list.map((c) => c.id));
      },
      () => current && setCampaigns('error'),
    );
    return () => {
      current = false;
    };
  }, [db, userId, version]);

  // Coming back to the app (visible, focused, online) reloads the list, so "sent back" and new campaigns show
  // without a refresh (A12, M4b gate 2026-10-25).
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') setVersion((v) => v + 1);
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    window.addEventListener('online', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
      window.removeEventListener('online', back);
    };
  }, []);

  return (
    <section className="picker">
      <h1 className="picker__title">Your campaigns</h1>
      {campaigns === null && <p role="status">Opening…</p>}
      {campaigns === 'error' && (
        <>
          <ErrorLine>Couldn't load your campaigns. Check your connection and try again.</ErrorLine>
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setCampaigns(null);
              setVersion((v) => v + 1);
            }}
          >
            Try again
          </button>
        </>
      )}
      {Array.isArray(campaigns) && campaigns.length === 0 && (
        <>
          {/* #1133 R4-1 (Francis, 2026-12-19): the how-to went behind the invite code's ⓘ. */}
          <p className="picker__empty">{CAMPAIGNS_WORDS.empty}</p>
        </>
      )}
      {Array.isArray(campaigns) && campaigns.some((c) => !c.retiredAt) && (
        <CampaignRows db={db} campaigns={campaigns.filter((c) => !c.retiredAt)} onOpen={onOpen} />
      )}
      {Array.isArray(campaigns) && campaigns.some((c) => c.retiredAt) && (
        <details className="picker__retired">
          <summary className="picker__retired-summary">Retired: {campaigns.filter((c) => c.retiredAt).length}</summary>
          <CampaignRows db={db} campaigns={campaigns.filter((c) => c.retiredAt)} onOpen={onOpen} />
        </details>
      )}
      {/* #1133 R4-2 (Francis, 2026-12-19): the note on GM and player went behind an ⓘ beside the button. */}
      <div className="picker__new-row">
        <button type="button" className="button-secondary picker__start" onClick={onNew}>
          + Start a new campaign (as GM)
        </button>
        <InfoButton label="Start a new campaign" onOpen={() => setAboutNew(true)} />
      </div>
      <InviteCodeBox onCode={onInviteCode} about={Array.isArray(campaigns) && campaigns.length === 0 ? CAMPAIGNS_WORDS.emptyHow : undefined} />
      {aboutNew && (
        <Dialog label="Start a new campaign" onClose={() => setAboutNew(false)}>
          <p className="reading">{CAMPAIGNS_WORDS.aboutNew}</p>
        </Dialog>
      )}
    </section>
  );
}

function CampaignRows({ db, campaigns, onOpen }: { db: Db; campaigns: CampaignSummary[]; onOpen: (campaign: OpenCampaign) => void }) {
  return (
    <ul className="picker__list">
      {campaigns.map((campaign) => (
        <li key={campaign.id}>
          <button
            type="button"
            className="campaign-row tile-surface"
            onClick={() =>
              onOpen({ id: campaign.id, name: campaign.name, role: campaign.role, line: roleLine(campaign), retiredAt: campaign.retiredAt })
            }
          >
            {campaign.role === 'player' && campaign.portraitAssetId ? (
              <Portrait
                db={db}
                campaignId={campaign.id}
                assetId={campaign.portraitAssetId}
                name={campaign.characterName ?? campaign.name}
              />
            ) : (
              <Portrait db={db} campaignId={campaign.id} assetId={campaign.sigilAssetId} name={campaign.name} />
            )}
            <span className="campaign-row__text">
              <span className="campaign-row__name">{campaign.name}</span>
              <span className="campaign-row__role">{roleLine(campaign)}</span>
            </span>
            <span className="campaign-row__arrow" aria-hidden="true">
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** `about`: words an ⓘ beside the label opens (#1133 R4-1: the empty list's how-to). */
export function InviteCodeBox({ onCode, about }: { onCode: (code: string) => void; about?: string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showAbout, setShowAbout] = useState(false);

  function lookUp(event: FormEvent) {
    event.preventDefault();
    const code = normalizeInviteCode(text);
    if (!code) {
      setError('Enter the code from your GM.');
      return;
    }
    onCode(code);
  }

  return (
    // A standing form: while its box is empty it doesn't hold a new version of the app back (appUpdates.ts).
    <form className="invite-box" data-standing-form="" onSubmit={lookUp} noValidate>
      <span className="invite-box__label-row">
        <label className="field__label" htmlFor="invite-code">
          Have an invite code?
        </label>
        {about && <InfoButton label="Have an invite code?" said="About invite codes" onOpen={() => setShowAbout(true)} />}
      </span>
      <div className="invite-box__row">
        <input
          id="invite-code"
          className="field__input invite-box__input"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          aria-describedby={error ? 'invite-code-error' : undefined}
        />
        <button type="submit" className="button-secondary">
          Look up
        </button>
      </div>
      {error && (
        <ErrorLine id="invite-code-error">{error}</ErrorLine>
      )}
      {showAbout && about && (
        <Dialog label="Have an invite code?" onClose={() => setShowAbout(false)}>
          <p className="reading">{about}</p>
        </Dialog>
      )}
    </form>
  );
}

// The page an invite link or code opens: which campaign, who runs it, and Join.
export function JoinCampaign({
  db,
  user,
  code,
  onJoined,
  onOpen,
  onCancel,
}: {
  db: Db;
  user: CurrentUser;
  code: string;
  /** Just joined: go on to make a character. */
  onJoined: (campaign: OpenCampaign) => void;
  /** Already a member: just open the campaign. */
  onOpen: (campaign: OpenCampaign) => void;
  onCancel: () => void;
}) {
  const [preview, setPreview] = useState<InvitePreview | null | 'error' | undefined>(undefined);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    peekInvite(db, code).then(
      (found) => current && setPreview(found),
      () => current && setPreview('error'),
    );
    return () => {
      current = false;
    };
  }, [db, code, version]);

  async function join() {
    if (busy || !preview || preview === 'error') return;
    setBusy(true);
    setError(null);
    const result = await runCommand(registry, db, user, redeemInvite, { code });
    setBusy(false);
    if (result.ok) onJoined({ id: result.value, name: preview.campaignName, role: 'player', line: 'Player, No character yet' });
    else setError(result.message);
  }

  const back = (
    <button type="button" className="button-quiet" aria-busy={busy} onClick={onCancel}>
      Back to your campaigns
    </button>
  );

  if (preview === undefined) return <p role="status">Looking up the invite…</p>;
  if (preview === 'error') {
    return (
      <section className="auth auth--book">
        <ErrorLine>Couldn't check the invite code. Check your connection and try again.</ErrorLine>
        <button type="button" className="button-primary" onClick={() => setVersion((v) => v + 1)}>
          Try again
        </button>
        {back}
      </section>
    );
  }
  if (preview === null) {
    return (
      <section className="auth auth--book">
        <h1 className="auth__title">Invite not found</h1>
        <p>
          The code <strong>{code}</strong> isn't valid, was deactivated or has expired. Ask your GM for a new one.
        </p>
        {back}
      </section>
    );
  }
  return (
    <section className="auth auth--book">
      <p className="auth__meta">You're invited to join</p>
      <h1 className="auth__title auth__title--name">{preview.campaignName}</h1>
      <p className="auth__meta">GM: {preview.gmName}</p>
      {preview.alreadyMember ? (
        <>
          <p>You're already in this campaign.</p>
          <button
            type="button"
            className="button-primary"
            onClick={() =>
              onOpen({
                id: preview.campaignId,
                name: preview.campaignName,
                role: user.roles[preview.campaignId] ?? 'player',
                line: null,
              })
            }
          >
            Open campaign
          </button>
          {back}
        </>
      ) : (
        <>
          <p>First, make your character.</p>
          <BookToasts>
            <ErrorToast message={error} />
          </BookToasts>
          <ButtonGroup>
            {/* #1133 R3-1 (Francis, 2026-12-19): icon left of each word. */}
            <button type="button" className="button-secondary" aria-busy={busy} onClick={onCancel}>
              <Icon name="cancel" size={20} />
              Not now
            </button>
            <button type="button" className="button-primary" aria-busy={busy} onClick={() => void join()}>
              <Icon name="players" size={20} />
              {busy ? 'Joining…' : 'Join'}
            </button>
          </ButtonGroup>
        </>
      )}
    </section>
  );
}
