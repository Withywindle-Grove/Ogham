import { useEffect, useState, type FormEvent } from 'react';
import { clearSigil, setSigil, updateCampaign } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { loadCampaignHeading } from '../core/myCampaigns.ts';
import type { Db } from '../core/supabase.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { Portrait, PortraitPicker, type PortraitChoice } from './Portrait.tsx';
import { registry } from './services.ts';
import './CampaignHeading.css';
import { useLogVersion, useVersionOf } from './campaignLog.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';

/**
 * A campaign's sigil and name as last read, read again after a save (`version`) and after a line of the log: for the GM
 * only one about the campaign's own row (#2304), or the next one after a read that failed. With
 * `read` false it reads nothing and answers the campaign's name as opened (a screen whose heading reads its own).
 */
export function useCampaignHeading(db: Db, campaign: OpenCampaign, version = 0, read = true): CampaignName {
  const [heading, setHeading] = useState<CampaignName>({ name: campaign.name, sigilAssetId: null });
  const [failed, setFailed] = useState(false);
  const logVersion = useLogVersion();
  const rowVersion = useVersionOf('campaign');
  const lines = campaign.role === 'gm' && !failed ? `row ${rowVersion}` : `log ${logVersion}`;
  useEffect(() => {
    if (!read) return;
    let current = true;
    const land = (found: CampaignName | null) => {
      if (!current) return;
      if (found) setHeading(found);
      setFailed(!found);
    };
    loadCampaignHeading(db, campaign.id).then(land, () => land(null));
    return () => {
      current = false;
    };
  }, [db, campaign.id, version, lines, read]);
  return heading;
}

type CampaignName = { name: string; sigilAssetId: string | null };

// The top of a campaign's screens on a phone (and a phone on its side): its sigil and name. The GM taps either to
// rename the campaign or change its sigil. A tablet and a PC show the name in the Menu bar instead (mpd-1, mpd-7), whose
// tap opens `EditCampaignDialog`.
export function CampaignHeading({
  db,
  user,
  campaign,
  editable,
  titleClassName,
  onSaved,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  editable: boolean;
  titleClassName: string;
  /** After the GM saves a new name or sigil. */
  onSaved?: () => void;
}) {
  const [version, setVersion] = useState(0);
  const heading = useCampaignHeading(db, campaign, version);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const sigil = (
    <Portrait db={db} campaignId={campaign.id} assetId={heading.sigilAssetId} name={heading.name} />
  );
  const open = () => {
    setNotice(null);
    setEditing(true);
  };

  if (editing) {
    return (
      <EditCampaign
        db={db}
        user={user}
        campaignId={campaign.id}
        heading={heading}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          setNotice('Campaign saved.');
          setVersion((v) => v + 1);
          onSaved?.();
        }}
      />
    );
  }

  return (
    <>
      <div className="campaign-heading">
        {editable ? (
          <button type="button" className="campaign-heading__sigil" aria-label="Change the campaign sigil" onClick={open}>
            {sigil}
          </button>
        ) : (
          sigil
        )}
        <h1 className={`campaign-heading__title ${titleClassName}`}>
          {editable ? (
            <button type="button" className="campaign-heading__name" title="Rename the campaign" onClick={open}>
              <span className="campaign-heading__text">{heading.name}</span>
            </button>
          ) : (
            <span className="campaign-heading__text">{heading.name}</span>
          )}
        </h1>
      </div>
      {notice && (
        <p className="campaign-heading__notice" role="status">
          {notice}
        </p>
      )}
    </>
  );
}

/**
 * "Edit the campaign" in a pop-up (mpd-7): opened by the campaign's name in the GM's Menu bar on a tablet and a PC.
 * The same form as the phone's heading opens in place; Save closes it and calls `onSaved`, Cancel closes it.
 */
export function EditCampaignDialog({
  db,
  user,
  campaign,
  heading,
  onClose,
  onSaved,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  heading: CampaignName;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <SheetScope.Provider value>
      <Dialog label="Edit the campaign" onClose={onClose}>
        <EditCampaign db={db} user={user} campaignId={campaign.id} heading={heading} onCancel={onClose} onSaved={onSaved} inDialog />
      </Dialog>
    </SheetScope.Provider>
  );
}

// "Edit the campaign": the name and the sigil, saved together.
function EditCampaign({
  db,
  user,
  campaignId,
  heading,
  onCancel,
  onSaved,
  inDialog = false,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  heading: CampaignName;
  onCancel: () => void;
  onSaved: () => void;
  /** In `EditCampaignDialog`: the pop-up is the frame and names the form, so no panel of its own. */
  inDialog?: boolean;
}) {
  const [name, setName] = useState(heading.name);
  const [choice, setChoice] = useState<PortraitChoice>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Give the campaign a name.');
    setBusy(true);
    setError(null);
    if (trimmed !== heading.name) {
      const renamed = await runCommand(registry, db, user, updateCampaign, { campaignId, name: trimmed });
      if (!renamed.ok) {
        setBusy(false);
        return setError(renamed.message);
      }
    }
    if (choice !== null) {
      const result =
        choice === 'remove'
          ? await runCommand(registry, db, user, clearSigil, { campaignId })
          : await runCommand(registry, db, user, setSigil, { campaignId, image: choice.blob });
      forgetFileLinks();
      if (!result.ok) {
        setBusy(false);
        return setError(result.message);
      }
    }
    setBusy(false);
    onSaved();
  }

  return (
    // In the pop-up the dialog carries the name, so the form takes none (PR 1182 review, finding 8's nit).
    <form className={inDialog ? 'campaign-heading__form' : 'gm__panel'} aria-label={inDialog ? undefined : 'Edit the campaign'} onSubmit={(event) => void save(event)} noValidate>
      <div className="field">
        <label className="label" htmlFor="campaign-rename">
          Campaign name
        </label>
        <input
          id="campaign-rename"
          className="field__input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-describedby={error ? 'campaign-rename-error' : undefined}
        />
      </div>
      <PortraitPicker
        db={db}
        campaignId={campaignId}
        name={name}
        currentAssetId={heading.sigilAssetId}
        choice={choice}
        onChoice={setChoice}
        noun="sigil"
      />
      {error && (
        <p id="campaign-rename-error" className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="campaign-heading__actions">
        <ButtonGroup>
          {/* #1133 R3-2 (Francis, 2026-12-19): icon left of each word. */}
          <button type="submit" className="button-secondary" aria-busy={busy}>
            <Icon name="check-mark" size={20} />
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="button-secondary button-secondary--small" aria-busy={busy} onClick={onCancel}>
            <Icon name="cancel" size={20} />
            Cancel
          </button>
        </ButtonGroup>
      </div>
    </form>
  );
}
