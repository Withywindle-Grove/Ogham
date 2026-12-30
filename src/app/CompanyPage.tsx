// The Company page for players (rulings 33 and 33b, 2026-10-24; docs/05 "Companies", 06 Navigation). Until M5
// puts the party sigil on Scene, it opens from the Player screen's ⋯. A character in a company sees it, its
// members (founders marked), asks to join (any member answers until M8, when the charter decides) and can invite
// a character without a company. A character without one sees invitations to answer, "Found a company" (with
// co-founders, each invited) and "Ask to join". One company per character; the database checks every step.
import { useCallback, useEffect, useId, useState } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { answerInvitation, askToJoin, cancelInvitation, foundCompany, inviteToCompany } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCompanyBoard, type CompanyBoard } from '../core/companies.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { registry } from './services.ts';
import { Icon } from '../ui/icons.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import './CompanyPage.css';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';

export function CompanyPage({ db, user, campaign, character, onDone }: { db: Db; user: CurrentUser; campaign: OpenCampaign; character: MyCharacter; onDone: () => void }) {
  const id = useId();
  const blocked = useBlockedSheet();
  const [board, setBoard] = useState<CompanyBoard | null | 'error'>(null);
  const [busy, setBusy] = useState(false);
  const { tip, failed } = useRefusal();
  const [name, setName] = useState('');
  const [cofounders, setCofounders] = useState<string[]>([]);
  const logVersion = useLogVersion();

  const load = useCallback(() => loadCompanyBoard(db, campaign.id), [db, campaign.id]);
  useEffect(() => {
    let current = true;
    void load().then((found) => current && setBoard(found ?? 'error'));
    return () => {
      current = false;
    };
  }, [load, logVersion]);

  // Table 92-T: a refusal back while the tapped button is on screen is the pop-up from it, else an error toast.
  async function act(write: () => Promise<{ ok: boolean; message?: string }>) {
    const button = tappedButton();
    setBusy(true);
    const result = await write();
    setBusy(false);
    if (!result.ok) return failed(result.message ?? 'Something went wrong.', button);
    setBoard((await load()) ?? 'error');
  }

  if (board === null) return <p role="status">Opening…</p>;
  if (board === 'error') {
    return (
      <ErrorLine>Couldn’t open the parties. Check your connection and try again.</ErrorLine>
    );
  }
  const me = board.characters.find((c) => c.id === character.id);
  const mine = me?.companyId ? (board.companies.find((c) => c.id === me.companyId) ?? null) : null;
  const ref = { id: character.id, ownerUserId: character.ownerUserId };
  const free = board.characters.filter((c) => c.companyId === null && c.id !== character.id);
  const nameOf = (actorId: string) => board.characters.find((c) => c.id === actorId)?.name ?? 'a character';
  const companyName = (companyId: string) => board.companies.find((c) => c.id === companyId)?.name ?? 'a party';
  const forMe = board.waiting.filter((w) => w.actorId === character.id && w.kind !== 'ask');
  const myAsks = board.waiting.filter((w) => w.actorId === character.id && w.kind === 'ask');
  // Each one shows once (Francis, 30 Dec 2026): who already asks to join gets no Invite, and a party that already
  // invited this character gets no Ask to join.
  const invitable = free.filter((c) => !board.waiting.some((w) => w.companyId === mine?.id && w.actorId === c.id && w.kind === 'ask'));
  const joinable = board.companies.filter((co) => myAsks.some((w) => w.companyId === co.id) || !forMe.some((w) => w.companyId === co.id));
  const answer = (invitationId: string, accept: boolean) =>
    void act(() => runCommand(registry, db, user, answerInvitation, { campaignId: campaign.id, invitationId, accept, mine: true }));
  const takeBack = (invitationId: string) => void act(() => runCommand(registry, db, user, cancelInvitation, { campaignId: campaign.id, invitationId, sent: true }));

  const page = (
    <section className="party-page" aria-label="Party">
      <button type="button" className="button-quiet" onClick={onDone}>
        ‹ {character.name}
      </button>
      {/* A party's own name stays black, as a place's does; the page's title is red. */}
      <h1 className={mine ? 'party-page__name' : 'party-page__title'}>{mine ? mine.name : 'Party'}</h1>

      {mine ? (
        <>
          <section className="party-page__part" aria-label="Members">
            <SectionHeading level={2}>Members</SectionHeading>
            <ul className="party-page__tile tile-surface">
              {board.characters
                .filter((c) => c.companyId === mine.id)
                .map((c) => (
                  <li key={c.id} className="party-page__row">
                    <span className="party-page__who">
                      {c.name}
                      {mine.founderIds.includes(c.id) && <span className="party-page__meta">, founder</span>}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
          {board.waiting.some((w) => w.companyId === mine.id && w.kind === 'ask') && (
            <section className="party-page__part" aria-label="Asking to join">
              <SectionHeading level={2}>Asking to join</SectionHeading>
              <div className="party-page__tile tile-surface">
                {board.waiting
                  .filter((w) => w.companyId === mine.id && w.kind === 'ask')
                  .map((w) => (
                    <div key={w.id} className="party-page__row" role="group" aria-label={`${nameOf(w.actorId)} asks to join`}>
                      <span className="party-page__who">{nameOf(w.actorId)}</span>
                      <ButtonGroup className="party-page__act">
                        <button type="button" className="button-secondary" aria-busy={busy} onClick={() => answer(w.id, true)}>
                          <Icon name="check-mark" size={20} />
                          Accept
                        </button>
                        <button type="button" className="button-secondary" aria-busy={busy} onClick={() => answer(w.id, false)}>
                          <Icon name="cancel" size={20} />
                          Decline
                        </button>
                      </ButtonGroup>
                    </div>
                  ))}
              </div>
            </section>
          )}
          {invitable.length > 0 && (
            <section className="party-page__part" aria-label="Invite">
              <SectionHeading level={2}>Invite</SectionHeading>
              <div className="party-page__tile tile-surface">
                {invitable.map((c) => {
                  const sent = board.waiting.find((w) => w.companyId === mine.id && w.actorId === c.id && w.kind === 'invite');
                  return (
                    <div key={c.id} className="party-page__row">
                      <span className="party-page__who">{c.name}</span>
                      {sent ? (
                        <button type="button" className="button-secondary party-page__act" aria-busy={busy} onClick={() => takeBack(sent.id)}>
                          <Icon name="anticlockwise-rotation" size={20} />
                          Take back the invite
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="button-secondary party-page__act"
                          aria-busy={busy}
                          // The row shows the name; the label keeps one row's button apart from the next for a screen reader.
                          aria-label={`Invite ${c.name}`}
                          onClick={() => void act(() => runCommand(registry, db, user, inviteToCompany, { campaignId: campaign.id, companyId: mine.id, characterId: c.id, member: true }))}
                        >
                          <Icon name="players" size={20} />
                          Invite
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          {forMe.length > 0 && (
            <section className="party-page__part" aria-label="Invitations">
              <SectionHeading level={2}>Invitations</SectionHeading>
              <div className="party-page__tile tile-surface">
                {forMe.map((w) => (
                  <div key={w.id} className="party-page__row" role="group" aria-label={`Invitation from ${companyName(w.companyId)}`}>
                    <span className="party-page__who">
                      {companyName(w.companyId)}
                      {w.kind === 'cofounder' ? <span className="party-page__meta">, as a co-founder</span> : ''}
                    </span>
                    <ButtonGroup className="party-page__act">
                      <button type="button" className="button-secondary" aria-busy={busy} onClick={() => answer(w.id, true)}>
                        <Icon name="check-mark" size={20} />
                        Accept
                      </button>
                      <button type="button" className="button-secondary" aria-busy={busy} onClick={() => answer(w.id, false)}>
                        <Icon name="cancel" size={20} />
                        Decline
                      </button>
                    </ButtonGroup>
                  </div>
                ))}
              </div>
            </section>
          )}

          <form
            className="party-page__part"
            aria-label="Found a party"
            onSubmit={(event) => {
              event.preventDefault();
              void act(() => runCommand(registry, db, user, foundCompany, { campaignId: campaign.id, character: ref, name, cofounderIds: cofounders }));
            }}
          >
            <SectionHeading level={2}>Found a party</SectionHeading>
            <div className="party-page__tile tile-surface">
              <div className="field">
                <label className="party-page__label" htmlFor={`${id}-name`}>
                  Name
                </label>
                <input id={`${id}-name`} className="field__input" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
              </div>
              {free.length > 0 && (
                <div className="field" role="group" aria-label="Co-founders">
                  <span className="party-page__label">Co-founders (optional; each is asked)</span>
                  {free.map((c) => (
                    <label key={c.id} className="party-page__check">
                      <input
                        type="checkbox"
                        checked={cofounders.includes(c.id)}
                        onChange={(event) => setCofounders(event.target.checked ? [...cofounders, c.id] : cofounders.filter((x) => x !== c.id))}
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <button
              type="submit"
              className="button-primary party-page__found"
              aria-busy={busy}
              onClick={(event) => {
                if (name.trim()) return;
                event.preventDefault();
                blocked.explain("Can't found it yet", 'The party needs a name. Type one above, then found it.', event.currentTarget);
              }}
            >
              Found it
            </button>
            {blocked.sheet}
          </form>

          {joinable.length > 0 && (
            <section className="party-page__part" aria-label="Ask to join">
              <SectionHeading level={2}>Ask to join</SectionHeading>
              <div className="party-page__tile tile-surface">
                {joinable.map((co) => {
                  const asked = myAsks.find((w) => w.companyId === co.id);
                  return (
                    <div key={co.id} className="party-page__row">
                      <span className="party-page__who">{co.name}</span>
                      {asked ? (
                        <button type="button" className="button-secondary party-page__act" aria-busy={busy} onClick={() => takeBack(asked.id)}>
                          <Icon name="anticlockwise-rotation" size={20} />
                          Take back the request
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="button-secondary party-page__act"
                          aria-busy={busy}
                          aria-label={`Ask to join ${co.name}`}
                          onClick={() => void act(() => runCommand(registry, db, user, askToJoin, { campaignId: campaign.id, companyId: co.id, character: ref }))}
                        >
                          <Icon name="players" size={20} />
                          Ask to join
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
      {tip}
    </section>
  );
  return <BookFaces>{page}</BookFaces>;
}
