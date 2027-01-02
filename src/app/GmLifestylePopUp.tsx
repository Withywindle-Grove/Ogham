// The GM's ways of living in a town (#2275; docs/specs/town.md, TWN12; pictures M100 and M101, approved 2026-12-27): the
// switch "Players pay by lifestyle", which is the option of the setting rules, and the ways with circles of who lives how.
// Off, the list is quiet and has no circles; what each one picked is kept. It reads when it opens.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadParty } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { setPackOptions } from '../modules/library/campaignPacks.ts';
import { loadGmLifestyles } from '../modules/requests/townLifestyle.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows, Switch } from '../ui/parts.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { Sleepers } from './innParts.tsx';
import { WaysList, WayWords } from './lifestyleParts.tsx';
import { livingSwitch } from './livingSwitch.ts';
import { NotRead } from './NotRead.tsx';
import { circleInitials } from './partyCircles.ts';
import { registry } from './services.ts';
import { SubjectRules } from './SubjectRules.tsx';
import { useOpenRead } from './useOpenRead.tsx';
import { useServiceActs } from './useServiceActs.tsx';

export function GmLifestylePopUp({ db, user, campaignId, onClose }: { db: Db; user: CurrentUser; campaignId: string; onClose: () => void }) {
  const { sheet, explain } = useBlockedSheet();
  const { value: read, failed, again } = useOpenRead(campaignId, async () => {
    const [open, party, setting] = await Promise.all([loadGmLifestyles(db, campaignId), loadParty(db, campaignId), loadCampaignSetting(db, user.id, campaignId)]);
    return open && party && setting && { living: open.living?.living ?? [], party, setting };
  });
  const { act } = useServiceActs({ db, user, campaignId, explain, offline: 'You’re offline. Change it when you’re back.', onRefused: again });
  const now = read && livingSwitch(read.setting);
  const letters = circleInitials(read?.party ?? []);

  const flip = (on: boolean) => {
    if (now?.rule?.changeLater === 'lock') return explain(`${now.rule.name} can’t change once the campaign has started.`, '', tappedButton());
    void act(
      'flip',
      setPackOptions.name,
      async () => {
        // Read fresh: another rule may have changed since this opened.
        forgetCampaignSetting(campaignId);
        const setting = await loadCampaignSetting(db, user.id, campaignId);
        const changes = setting && livingSwitch(setting).moved(on).flatMap(({ packId, next }) => setting.packs.filter((pack) => pack.packId === packId).map((pack) => ({ campaignPackId: pack.id, optionChoices: next })));
        if (!changes) return { ok: false as const, reason: 'failed' as const, message: 'Couldn’t read the setting rules. Check your connection and try again.' };
        const [first, ...others] = changes;
        // Another device was first: it stands as asked.
        if (!first) return { ok: true as const, value: null };
        return runCommand(registry, db, user, setPackOptions, { campaignId, ...first, others });
      },
      () => {
        forgetCampaignSetting(campaignId);
        again();
        // The switch itself shows what was done, and a second tap puts it back.
        return null;
      },
    );
  };

  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog wide label="Lifestyle" onClose={onClose} headAction={<SubjectRules db={db} userId={user.id} campaignId={campaignId} subject="lifestyle" label="Lifestyle rules" />}>
          {!now && (failed ? <NotRead what="the ways to live" onRetry={again} /> : <SkeletonRows rows={5} label="Reading the ways to live" />)}
          {now && now.ways.length === 0 && <p className="ways__quiet">The setting rules have no ways to live.</p>}
          {now?.rule && (
            <div className="ways__switch">
              <Switch strong label="Players pay by lifestyle" on={now.on} onChange={(on) => flip(on)} />
            </div>
          )}
          {now && now.ways.length > 0 && (
            <WaysList off={!now.on}>
              <ul className="ways__list">
                {now.ways.map((way) => {
                  const people = now.on ? read.living.flatMap((one) => (one.ref === way.ref ? (read.party.find((who) => who.id === one.actorId) ?? []) : [])) : [];
                  return (
                    <li key={way.ref} className="ways__row">
                      <WayWords
                        db={db}
                        campaignId={campaignId}
                        way={way}
                        coins={denominationsOf(read.setting.rulesSets)}
                        under={
                          people.length > 0 && (
                            <span className="ways__who">
                              <Sleepers db={db} campaignId={campaignId} people={people} letters={letters} />
                            </span>
                          )
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </WaysList>
          )}
          <SheetScope.Provider value={false}>{sheet}</SheetScope.Provider>
        </Dialog>
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}
