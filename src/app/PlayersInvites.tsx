// Invites on the GM's Players page (#2378; #2461, pictures 1-page and 3-link, approved by Francis 2026-12-29): the form
// that makes a link, the link just made with its ways to send it, and the open links.
import { useState, type FormEvent } from 'react';
import { createInvite, revokeInvite } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { WaitingInvite } from '../core/gmCampaign.ts';
import { inviteLink } from '../core/invites.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { SmallName } from '../ui/SmallName.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { canShare, copyText, shareLink } from './clipboard.ts';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Deactivates an invite link (#2378): nobody joins with it any more; the toast's Undo opens the same link again. */
function useDeactivateLink(db: Db, user: CurrentUser, campaignId: string, onChange: () => void) {
  const show = useToast();
  return async (inviteId: string) => {
    const result = await runCommand(registry, db, user, revokeInvite, { campaignId, inviteId });
    if (result.ok) {
      const undo = async () => {
        const why = whyNotUndone(await undoAnswered((on) => undoLatest(registry, db, user, campaignId, revokeInvite.name, on), answeredRow(result)));
        if (why) show({ text: why, error: true });
        onChange();
      };
      show({ text: 'Link deactivated.', onUndo: () => void undo() });
    }
    return result;
  };
}

export function NewInvite({
  db,
  user,
  campaign,
  onMade,
  onDone,
  onChange,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The link is made and shown here: its row stays out of Open invites meanwhile. */
  onMade: (inviteId: string) => void;
  /** Cancelled, or the link shown here is deactivated. */
  onDone: () => void;
  /** The invites changed after the panel went: the toast's Undo. */
  onChange: () => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { tip, failed } = useRefusal();
  const [invite, setInvite] = useState<{ id: string; code: string; expires_at: string } | null>(null);
  const deactivateLink = useDeactivateLink(db, user, campaign.id, onChange);

  async function make(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const button = tappedButton();
    setBusy(true);
    const result = await runCommand(registry, db, user, createInvite, { campaignId: campaign.id, email: note });
    setBusy(false);
    if (result.ok) {
      setInvite(result.value);
      onMade(result.value.id);
    } else {
      failed(result.message, button);
    }
  }

  async function deactivate(inviteId: string) {
    if (busy) return;
    const button = tappedButton();
    setBusy(true);
    const result = await deactivateLink(inviteId);
    setBusy(false);
    if (result.ok) onDone();
    else failed(result.message, button);
  }

  if (invite) {
    return (
      <div className="gm-players__tile tile-surface">
        <p>Send this link to all your players. Each one makes a character, and you approve it.</p>
        <ShareInvite campaign={campaign} code={invite.code} />
        <p>
          The link is open until you tap <strong>Deactivate link</strong>, or until {shortDate(invite.expires_at)}. Players who joined
          stay in.
        </p>
        <ButtonGroup className="gm-players__foot">
          <button type="button" className="button-secondary" aria-busy={busy} onClick={() => void deactivate(invite.id)}>
            <Icon name="cancel" size={20} />
            Deactivate link
          </button>
        </ButtonGroup>
        {tip}
      </div>
    );
  }

  return (
    <form className="gm-players__tile tile-surface" onSubmit={(event) => void make(event)} noValidate>
      <div className="field">
        <label htmlFor="invite-note">
          <SmallName>Who's it for? (optional)</SmallName>
        </label>
        <input
          id="invite-note"
          className="field__input"
          type="text"
          autoComplete="off"
          maxLength={80}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          aria-describedby="invite-note-hint"
        />
        {/* Remove once invites are emailed (docs/09-decisions-log.md, 2026-10-20). */}
        <p id="invite-note-hint" className="gm__meta">
          We don't email invites yet. Copy or share the link.
        </p>
      </div>
      {tip}
      <ButtonGroup className="gm-players__foot">
        <button type="button" className="button-secondary" aria-busy={busy} onClick={onDone}>
          <Icon name="cancel" size={20} />
          Cancel
        </button>
        <button type="submit" className="button-primary" aria-busy={busy}>
          <Icon name="plus" size={20} />
          {busy ? 'Making…' : 'Make invite link'}
        </button>
      </ButtonGroup>
    </form>
  );
}

function ShareInvite({ campaign, code }: { campaign: OpenCampaign; code: string }) {
  const link = inviteLink(window.location.origin, code);
  const [message, setMessage] = useState<string | null>(null);

  async function copy(text: string, what: string) {
    setMessage((await copyText(text)) ? `${what} copied.` : `Couldn't copy. Select the ${what.toLowerCase()} and copy it by hand.`);
  }

  return (
    <>
      <dl className="gm-players__link">
        <div>
          <dt>Link</dt>
          <dd>{link}</dd>
        </div>
        <div>
          <dt>Code</dt>
          <dd className="gm__code">{code}</dd>
        </div>
      </dl>
      <ButtonGroup className="gm-players__foot">
        <button type="button" className="button-secondary" onClick={() => void copy(code, 'Code')}>
          <Icon name="key" size={20} />
          Copy code
        </button>
        {canShare() && (
          <button type="button" className="button-secondary" onClick={() => void shareLink(`Join ${campaign.name}`, link)}>
            <Icon name="export" size={20} />
            Share
          </button>
        )}
        <button type="button" className="button-primary" onClick={() => void copy(link, 'Link')}>
          <Icon name="scroll-unfurled" size={20} />
          Copy link
        </button>
      </ButtonGroup>
      {message && (
        <p className="gm__meta" role="status">
          {message}
        </p>
      )}
    </>
  );
}

export function OpenInvites({
  db,
  user,
  campaign,
  invites,
  onChange,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  invites: WaitingInvite[];
  onChange: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const { tip, failed } = useRefusal();
  const [copied, setCopied] = useState<string | null>(null);
  const deactivateLink = useDeactivateLink(db, user, campaign.id, onChange);

  async function deactivate(invite: WaitingInvite) {
    if (busyId) return;
    const button = tappedButton();
    setBusyId(invite.id);
    const result = await deactivateLink(invite.id);
    setBusyId(null);
    if (result.ok) onChange();
    else failed(result.message, button);
  }

  async function copy(invite: WaitingInvite) {
    const ok = await copyText(inviteLink(window.location.origin, invite.code));
    setCopied(ok ? `Link for ${invite.code} copied.` : "Couldn't copy. Open the invite and copy the link by hand.");
  }

  return (
    <>
      <SectionHeading level={3}>Open invites</SectionHeading>
      <ul className="gm__list tile-surface">
        {invites.map((invite) => (
          <li key={invite.id} className="gm__row gm-players__line">
            <span className="gm__row-main">
              <span className="gm__row-name">{invite.note || 'No note'}</span>
              <span className="gm__meta">
                <span className="gm__code">{invite.code}</span>, open until {shortDate(invite.expiresAt)}
              </span>
            </span>
            <span className="gm__actions">
              <button
                type="button"
                className="button-secondary button-secondary--small"
                aria-label={`Copy link for ${invite.code}`}
                onClick={() => void copy(invite)}
              >
                Copy link
              </button>
              <button
                type="button"
                className="button-secondary button-secondary--small"
                aria-label={`Deactivate link for ${invite.code}`}
                aria-busy={busyId === invite.id}
                onClick={() => void deactivate(invite)}
              >
                Deactivate link
              </button>
            </span>
          </li>
        ))}
      </ul>
      {copied && (
        <p className="gm__meta" role="status">
          {copied}
        </p>
      )}
      {tip}
    </>
  );
}
