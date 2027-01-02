import { MoreMenu } from '../ui/MoreMenu.tsx';
import { useEffect, useState, type FormEvent } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { createCompany, deleteCompany, renameCompany } from '../core/campaignCommands.ts';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { loadCompanies, type Company } from '../core/companies.ts';
import { loadGmCharacters, loadPlayers, type GmCharacter, type PlayerCharacter } from '../core/gmCampaign.ts';
import type { Db } from '../core/supabase.ts';
import { assignCompany } from '../modules/characters/commands.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import './CompaniesEditor.css';
import { useLogVersion } from './campaignLog.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { sayFailed } from '../ui/onScreen.ts';
import { tappedButton } from '../ui/refusal.tsx';
import { possessive } from '../core/nameWords.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { SmallName } from '../ui/SmallName.tsx';

/** `whose`: the player's name, or "Yours" (the GM's own, a removed player's among them, #2453). */
type Placed = { whose: string; character: PlayerCharacter | GmCharacter };

// GM: Campaign → Companies. Make, rename and delete companies, and choose which company each character is in.
// In M1 the GM places characters directly; joining by vote arrives in M8.
export function CompaniesEditor({ db, user, campaign }: { db: Db; user: CurrentUser; campaign: OpenCampaign }) {
  const [companies, setCompanies] = useState<Company[] | null | 'error'>(null);
  // Archived characters aren't placed here, but they still count as being in their company.
  const [everyone, setEveryone] = useState<Placed[]>([]);
  const [version, setVersion] = useState(0);
  // An undo from the log reloads this in place.
  const logVersion = useLogVersion();
  const [editing, setEditing] = useState<Company | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = useBlockedSheet();
  const toast = useToast();
  // A change says itself in place (the party's list, the character's row): no toast, Undo in the log (table 92-T;
  // review Important 4). A refusal is the pop-up from the tapped button, else the error toast.
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let current = true;
    Promise.all([loadCompanies(db, campaign.id), loadPlayers(db, campaign.id), loadGmCharacters(db, campaign.id)]).then(
      ([foundCompanies, players, own]) => {
        if (!current) return;
        setCompanies(foundCompanies && players && own ? foundCompanies : 'error');
        setEveryone([
          ...(players ?? []).flatMap((player) => player.characters.map((character) => ({ whose: player.name, character }))),
          ...(own ?? []).map((character) => ({ whose: 'Yours', character })),
        ]);
      },
      () => current && setCompanies('error'),
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, version, logVersion]);

  const current = everyone.filter(({ character }) => !character.archived);
  const inCompany = (companyId: string | null) => everyone.filter(({ character }) => character.companyId === companyId);

  async function run(action: () => Promise<CommandResult<unknown>>) {
    const button = tappedButton();
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (result.ok) reload();
    else sayFailed(blocked.explain, toast, result.message, button);
  }

  const move = (character: Placed['character'], companyId: string | null) => {
    // The busy guard covers buttons only: a choice made while the last one saves waits, and says so (review, #561).
    if (busy) return blocked.explain('Still saving', `The last change is still saving. Choose ${possessive(character.name)} party again in a moment.`);
    void run(() => runCommand(registry, db, user, assignCompany, { character, companyId }));
  };

  const remove = (company: Company) =>
    void run(() => runCommand(registry, db, user, deleteCompany, { campaignId: campaign.id, companyId: company.id }));

  return (
    <div className="companies">
      {blocked.sheet}
      <div className="gm__section-head">
        <h2 className="gm__section-title">Parties</h2>
        {editing === null && (
          // Players found their own parties (ruled 2026-10-24); the GM's New party is fiat, behind ⋯.
          <MoreMenu label="Parties options">
            <button type="button" className="button-secondary button-secondary--small" onClick={() => setEditing('new')}>
              New party (GM)
            </button>
          </MoreMenu>
        )}
      </div>


      {editing === 'new' && (
        <CompanyForm
          db={db}
          user={user}
          campaignId={campaign.id}
          company={null}
          onDone={(message) => {
            setEditing(null);
            if (message) reload();
          }}
        />
      )}
      {companies === null && <p role="status">Opening…</p>}
      {companies === 'error' && (
        <>
          <p className="form-error" role="alert">
            Couldn't load the parties. Check your connection and try again.
          </p>
          <button type="button" className="button-secondary" onClick={() => reload()}>
            Try again
          </button>
        </>
      )}

      {Array.isArray(companies) && (
        <>
          {companies.length === 0 && editing !== 'new' && <p className="gm__meta">No parties yet.</p>}
          {companies.length > 0 && (
          <ul className="gm__list tile-surface">
            {companies.map((company) =>
              editing !== 'new' && editing?.id === company.id ? (
                <li key={company.id} className="companies__row">
                  <CompanyForm
                    db={db}
                    user={user}
                    campaignId={campaign.id}
                    company={company}
                    onDone={(message) => {
                      setEditing(null);
                      if (message) reload();
                    }}
                  />
                </li>
              ) : (
                <li key={company.id} className="companies__row gm__row gm-players__line">
                  <Portrait db={db} campaignId={campaign.id} assetId={null} name={company.name} />
                  <span className="gm__row-main">
                    <span className="gm__row-name">{company.name}</span>
                    <span className="gm__meta">{membersLine(inCompany(company.id))}</span>
                  </span>
                  <span className="gm__actions">
                    <button
                      type="button"
                      className="button-secondary button-secondary--small"
                      aria-label={`Rename ${company.name}`}
                      aria-busy={busy}
                      onClick={() => setEditing(company)}
                    >
                      <Icon name="edit" size={20} />
                      Rename
                    </button>
                    {inCompany(company.id).length === 0 && (
                      <button
                        type="button"
                        className="button-secondary button-secondary--small"
                        aria-label={`Delete ${company.name}`}
                        aria-busy={busy}
                        onClick={() => remove(company)}
                      >
                        <Icon name="delete" size={20} />
                        Delete
                      </button>
                    )}
                  </span>
                </li>
              ),
            )}
            {companies.length > 0 && (
              <li className="companies__row gm__row gm-players__line">
                <span className="gm__row-main">
                  <span className="gm__row-name">No party</span>
                  <span className="gm__meta">{membersLine(inCompany(null).filter(({ character }) => !character.archived))}</span>
                </span>
              </li>
            )}
          </ul>
          )}

          {companies.length > 0 && current.length > 0 && (
            <>
              <SectionHeading level={3}>Who’s in which party</SectionHeading>
              <ul className="gm__list tile-surface">
                {current.map(({ whose, character }) => (
                  <li key={character.id} className="companies__row gm__row gm-players__line">
                    <Portrait
                      db={db}
                      campaignId={character.campaignId}
                      assetId={character.portraitAssetId}
                      name={character.name}
                      size="small"
                    />
                    <span className="gm__row-main">
                      <span className="gm__row-name">{character.name}</span>
                      <span className="gm__meta">
                        {whose}
                        {character.approval === 'pending' && ', waiting for approval'}
                        {character.approval === 'rejected' && ', sent back'}
                      </span>
                    </span>
                    <select
                      id={`company-${character.id}`}
                      className="field__input companies__select"
                      aria-label={`Party for ${character.name}`}
                      value={character.companyId ?? ''}
                      onChange={(event) => move(character, event.target.value || null)}
                    >
                      <option value="">No party</option>
                      {companies.map((company) => (
                        <option key={company.id} value={company.id}>
                          {company.name}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** "Wren, Ash", with archived characters marked, or "No characters yet". */
function membersLine(placed: Placed[]): string {
  if (placed.length === 0) return 'No characters yet';
  return placed.map(({ character }) => (character.archived ? `${character.name} (archived)` : character.name)).join(', ');
}

// New company, or renaming one.
function CompanyForm({
  db,
  user,
  campaignId,
  company,
  onDone,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  company: Company | null;
  onDone: (message?: string) => void;
}) {
  const [name, setName] = useState(company?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = company ? `company-name-${company.id}` : 'company-name-new';

  async function save(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Give the party a name.');
    setBusy(true);
    setError(null);
    const result = company
      ? await runCommand(registry, db, user, renameCompany, { campaignId, companyId: company.id, name: trimmed })
      : await runCommand(registry, db, user, createCompany, { campaignId, name: trimmed });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    onDone(company ? `Renamed to ${trimmed}.` : `${trimmed} was created.`);
  }

  return (
    <form
      className={company ? 'companies__form' : 'gm-players__tile tile-surface'}
      aria-label={company ? `Rename ${company.name}` : 'New party'}
      onSubmit={(event) => void save(event)}
      noValidate
    >
      <div className="field">
        <label htmlFor={id}>
          <SmallName>Party name</SmallName>
        </label>
        <input
          id={id}
          className="field__input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="form-error" role="alert">
          {error}
        </p>
      )}
      <ButtonGroup className="gm-players__foot">
        <button type="button" className="button-secondary" aria-busy={busy} onClick={() => onDone()}>
          <Icon name="cancel" size={20} />
          Cancel
        </button>
        <button type="submit" className="button-secondary" aria-busy={busy}>
          {/* Icon left of the word (#1133 rule 3, R3-5): check-mark for Save, plus for Create party. */}
          <Icon name={company ? 'check-mark' : 'plus'} size={20} />
          {busy ? 'Saving…' : company ? 'Save' : 'Create party'}
        </button>
      </ButtonGroup>
    </form>
  );
}
