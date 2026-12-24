import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createCampaign, updateCampaign } from '../core/campaignCommands.ts';
import {
  DEFAULT_TIME,
  ENCUMBRANCE_MODES,
  ENCUMBRANCE_WORDS,
  readTime,
  startingSettings,
  type EncumbranceMode,
} from '../core/campaignSettings.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import type { Json } from '../core/database.types.ts';
import type { Db } from '../core/supabase.ts';
import { applySheetLayout } from '../modules/characters/fields.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { importPack, loadLibrary, loadPackEntries, type LibraryPack } from '../modules/library/library.ts';
import { campaignPresets, defaultChoices, readOptions, resolveRules, type Choices } from '../modules/library/options.ts';
import type { PackEntry, ReadPack } from '../modules/library/packFile.ts';
import { missingBases, missingWords, setupOrder, type RuleSource } from '../modules/library/ruleGroups.ts';
import { setupKindredReading } from '../modules/library/kindredLines.ts';
import { layoutFields } from '../modules/library/sheetLayout.ts';
import { packRefId } from '../modules/library/packMeta.ts';
import { kindsAllowed, type PackAllowing } from '../modules/library/settingChapters.ts';
import { storedGroups, storedParts } from '../modules/library/storedLists.ts';
import { withKeptBack, withPartAllowed, withPicks, withRulesAtDefaults } from '../modules/library/campaignAllowed.ts';
import { attachedPacksOf, ruleSourcesOf, type RuleSourcePack } from '../modules/library/settingInPlay.ts';
import { storedPrefers } from '../modules/library/supplementList.ts';
import { readSourceTitles } from '../modules/library/sourceTitles.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { metaIdOf, SetupPacksStep, shortNameOf } from './CampaignSetupSteps.tsx';
import { leftPages, picturesLeftBehind, readChosenPack, readPackZip, withReplacedNotes, type ChosenBundle, type LeftPicture } from './packImport.ts';
import { onlyPictures, savePackPictures } from './importPictures.ts';
import { useNotInPictures } from './useNotInPictures.tsx';
import { PackPreview } from './PackPreview.tsx';
import { SetupRulesStep } from './SetupRulesStep.tsx';
import { registry } from './services.ts';
import { appRuleGroups, appRuleSetting, CompaniesAbout } from './appRules.tsx';
import { loadMethodOf, loadSwitchesOf, modesOfferedBy } from './loadMethod.ts';
import './NewCampaign.css';
import { useToast } from '../ui/ToastHost.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';

const STEPS = ['Name', 'Setting rules', 'Optional rules'] as const;
type Typed = { roundSeconds: string; turnMinutes: string; dayHours: string };

// Starting a campaign: name → setting rules → optional rules (with the Encumbrance row). Time lengths come from
// the setting rules (ruled 2026-10-24; M4b gate item 2). Steps 2 and 3 sit on the creation step shell (lr-5, lr-6,
// 2026-11-02; CampaignSetupSteps.tsx, SetupRulesStep.tsx); the name step is a plain form.
// Only the name is needed; every later step starts at its defaults (or what the chosen setting rules preset),
// and "Create campaign now" skips the rest. Nothing is saved until the campaign is created at the end.
export function NewCampaign({
  db,
  user,
  onCreated,
  onCancel,
}: {
  db: Db;
  user: CurrentUser;
  onCreated: (campaign: OpenCampaign) => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [library, setLibrary] = useState<LibraryPack[] | null | 'error'>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [entries, setEntries] = useState<Record<string, PackEntry[]>>({});
  const [choices, setChoices] = useState<Record<string, Choices>>({});
  // The GM's picks for the `ruleKey` groups (which pack's rule counts; one choice per group, 07), by ruleKey.
  const [groupPicks, setGroupPicks] = useState<Record<string, string>>({});
  const [encumbrance, setEncumbrance] = useState<EncumbranceMode | null>(null);
  // The app's own rules chosen in the App section (tf-7), saved with the starting settings on Create. A new campaign starts characters at level 1 (cw-3).
  const [appSettings, setAppSettings] = useState<Record<string, Json>>({ startLevel: 'one' });
  const [aboutCompanies, setAboutCompanies] = useState(false);
  const [importing, setImporting] = useState<ReadPack | null>(null);
  const [busy, setBusy] = useState(false);
  // "Use this sheet layout" for picked setting rules that have one: offered on the last step, on by default there.
  const [useLayout, setUseLayout] = useState(true);
  const [halfDone, setHalfDone] = useState<{ campaign: OpenCampaign; message: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const firstStep = useRef(true);
  /** The bundle the file being imported came in, when it is one (B14). */
  const bundle = useRef<ChosenBundle | undefined>(undefined);
  // Packs imported here from a file that was not a .zip, with the pictures that did not come (fxl-9; page 67,
  // frame 67-9), or in a .zip (`zip`) that lacks pages of its printed sheet (page 101, 101-11): each shows the warning row under its row until a .zip of it is read here, or this screen is left (SB-4).
  const [leftBehind, setLeftBehind] = useState<Record<string, { pack: ReadPack; pictures: LeftPicture[]; zip: boolean }>>({});
  // The packs whose .zip did not bring every picture (#2015; page 103, 103-2): the row under each, and the sheet it opens.
  const notIn = useNotInPictures(db, user);
  // The name step's own problem, said in place under the field (step 1); every other step's goes by useRefusal.
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const { tip, refuse, failed } = useRefusal();

  useEffect(() => {
    let current = true;
    loadLibrary(db, user.id).then(
      (found) => current && setLibrary(found ?? 'error'),
      () => current && setLibrary('error'),
    );
    return () => {
      current = false;
    };
  }, [db, user.id]);

  // Each new step starts at the top of the page (M5 gate fix: it kept the last step's scroll) and is announced by
  // moving to its heading (not on first opening, where the name box takes focus).
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    window.scrollTo?.({ top: 0 });
    // The name step's heading, or the shell's title (made focusable here, for screen readers).
    const title = heading.current ?? page.current?.querySelector<HTMLHeadingElement>('h1') ?? null;
    if (title && !title.hasAttribute('tabindex')) title.tabIndex = -1;
    title?.focus({ preventScroll: true });
  }, [step]);

  const packs = Array.isArray(library) ? library : [];
  const chosen = picked.map((id) => ({ id, name: packs.find((p) => p.id === id)?.name ?? 'Setting rules', entries: entries[id] ?? [] }));
  const presets = campaignPresets(chosen.map((p) => ({ entries: p.entries, choices: choices[p.id] ?? {} })));
  const packChoices = chosen.map((p) => ({ entries: p.entries, choices: choices[p.id] ?? {} }));
  // A mode is offered only when the chosen setting rules give its data (2026-10-23); "Not tracked" always is.
  const offered = modesOfferedBy(packChoices);
  const rulesSets = chosen.flatMap((p) => p.entries.filter((e) => e.kind === 'rulesSet').map((e) => resolveRules(e.data, choices[p.id] ?? {}) as Record<string, unknown>));
  const setApp = (key: string, value: Json) => setAppSettings((all) => ({ ...all, [key]: value }));
  const appGroups = appRuleGroups(appSettings, { set: setApp, onAboutCompanies: () => setAboutCompanies(true), rulesSets });
  // The same reading as a later change of the rule (A3, loadMethod.ts).
  const presetMode = loadMethodOf(packChoices);
  const named = (list: readonly LibraryPack[]) => list.map((l) => ({ refId: packRefId(l.extraMeta, l.name), name: l.name }));
  // The picked packs as the one builder of rule sources reads them (spec setting-in-play), in the order picked.
  const sourcePacks = chosen.map((p, at): RuleSourcePack => {
    const pack = packs.find((l) => l.id === p.id);
    const parts = pack ? storedParts(pack.extraMeta) : undefined;
    const groups = pack ? storedGroups(pack.extraMeta) : undefined;
    const prefers = pack ? storedPrefers(pack.extraMeta) : undefined;
    const metaId = pack ? metaIdOf(pack) : null;
    return {
      packId: p.id,
      name: p.name,
      shortName: pack ? shortNameOf(pack) : p.name,
      kind: pack?.kind ?? 'setting',
      optionChoices: choices[p.id] ?? {},
      priority: chosen.length - at,
      ...(metaId ? { metaId } : {}),
      ...(pack ? { refId: packRefId(pack.extraMeta, pack.name), sourceTitles: readSourceTitles(pack.extraMeta) } : {}),
      ...(parts ? { parts } : {}),
      ...(groups ? { groups } : {}),
      ...(prefers ? { prefers } : {}),
      ...(pack?.requires ? { requires: pack.requires } : {}),
      ...(pack?.formatVersion !== undefined ? { formatVersion: pack.formatVersion } : {}),
    };
  });
  // The picked packs as one value (ap4-3). A picked pack as its gate reads it, for what every pack allows (a list's
  // "nobody can make a character"): its link from the attached packs value, with its own entries.
  const attached = attachedPacksOf(sourcePacks);
  const allowingOf = (id: string, own: PackAllowing['entries']): PackAllowing => ({ ...(attached.find(id) ?? { kind: 'setting', optionChoices: choices[id] ?? {} }), entries: own });
  // An option extending another picked pack's (of-1) shows on its base's row; its choice is the base's. A supplement
  // (a pack with parts) draws as its group (C2), "Written for" naming the pack it prefers (sp-9), a library pack too.
  // Step 3 lists them in the order picked, as before; the builder gives them top of the stack first.
  const built = ruleSourcesOf(sourcePacks, (id) => entries[id] ?? [], undefined, named(packs));
  const sources: RuleSource[] = chosen.flatMap((p) => built.filter((s) => s.packId === p.id));
  // A pack option that moves the load method is the one switch for how load is carried (2026-10-24; gate check 4):
  // then the app's own Encumbrance row isn't shown and the option decides, as in Rules for this campaign (A3).
  // Read only where it matters (step 3, or a choice made there), not on every key of the name.
  const packCarries =
    (step === 2 || encumbrance !== null) &&
    loadSwitchesOf(sources.map((s) => ({ entries: entries[s.packId] ?? [], choices: s.choices, rules: s.rules }))).length > 0;
  const mode = !packCarries && encumbrance && offered.includes(encumbrance) ? encumbrance : presetMode;
  const presetTime = { ...DEFAULT_TIME, ...presets.time };
  // Time lengths come from the setting rules, or the usual ones (ruled 2026-10-24); the GM changes them later in Rules.
  const typed: Typed = {
    roundSeconds: String(presetTime.roundSeconds),
    turnMinutes: String(presetTime.turnMinutes),
    dayHours: String(presetTime.dayHours),
  };
  const time = readTime(typed);
  const pickedPacks = packs.filter((p) => picked.includes(p.id));
  const missing = missingBases(pickedPacks, packs, metaIdOf);

  function go(to: number) {
    setError(null);
    if (to > 0 && !name.trim()) {
      setStep(0);
      setError('Give the campaign a name.');
      return;
    }
    setStep(to);
  }

  /** The pack's entries, loaded once and kept (Browse and picking both need them); null when they couldn't load. */
  async function entriesOf(pack: LibraryPack): Promise<PackEntry[] | null> {
    const known = entries[pack.id];
    if (known) return known;
    const found = await loadPackEntries(db, pack.id);
    if (found) setEntries((all) => ({ ...all, [pack.id]: found }));
    return found ?? null;
  }

  async function pick(pack: LibraryPack) {
    if (picked.includes(pack.id)) {
      setPicked(picked.filter((id) => id !== pack.id));
      return;
    }
    // Table 92-T: a refusal known at once, or back while the tapped pack is on screen, is the pop-up from it.
    const button = tappedButton();
    if (busy) return refuse('One moment: the last pack is still opening.', button);
    setBusy(true);
    const loaded = await entriesOf(pack);
    setBusy(false);
    if (!loaded) return failed(`Couldn't open ${pack.name}. Check your connection and try again.`, button);
    setChoices((all) => ({ ...all, [pack.id]: all[pack.id] ?? defaultChoices(readOptions(loaded)) }));
    setPicked((now) => (now.includes(pack.id) ? now : [...now, pack.id]));
  }

  /** Step 2's Next: a picked pack whose base isn't picked stops it, saying what to do (lr-5). */
  function nextFromPacks() {
    if (busy) return;
    const first = missing[0];
    if (first) return refuse(missingWords(first));
    go(2);
  }

  /**
   * Reset to the books' defaults (lr-6): every pack's rules and the Encumbrance row; its toolkits, articles and pick lists
   * stay as set, as on the Rules tab (sitting C of #459). Undo puts the choices back.
   */
  function resetRules() {
    const before = { choices, encumbrance, groupPicks };
    const reset = Object.fromEntries(picked.map((id) => [id, defaultChoices(readOptions(entries[id] ?? []))]));
    const same =
      encumbrance === null &&
      Object.keys(groupPicks).length === 0 &&
      picked.every((id) => {
        const now = withKeptBack(choices[id] ?? {});
        return Object.entries(reset[id] ?? {}).every(([rule, choice]) => (now[rule] ?? choice) === choice);
      });
    if (same) return refuse("Every rule is already at the books' defaults.");
    setChoices((all) => ({ ...all, ...Object.fromEntries(Object.entries(reset).map(([id, rules]) => [id, withRulesAtDefaults(all[id] ?? {}, rules)])) }));
    setEncumbrance(null);
    setGroupPicks({});
    toast({
      text: "Back to the books' defaults",
      onUndo: () => {
        setChoices(before.choices);
        setEncumbrance(before.encumbrance);
        setGroupPicks(before.groupPicks);
      },
    });
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const read = await readChosenPack(event);
    if (!read) return;
    // A file read after the picker closed: no button to point from, so an error toast (table 92-T, a late error).
    if (!read.ok) return failed(read.message, null);
    bundle.current = read.bundle;
    setImporting(await withReplacedNotes(db, Array.isArray(library) ? library : [], read.pack));
  }

  async function saveImport() {
    if (!importing) return;
    const button = tappedButton();
    setBusy(true);
    const made = await runCommand(registry, db, user, importPack, { pack: importing });
    // A bundle's pictures are kept with the pack (B14); those that did not go in are named under its row (#2015).
    const zip = bundle.current;
    const missing = made.ok && zip ? await bringPictures(made.value, importing, importing, zip) : [];
    setBusy(false);
    if (!made.ok) return failed(made.message, button);
    const packId = made.value;
    // A file that was not a .zip keeps no picture yet: those it names are left behind (SB-1).
    const pictures = [...missing, ...picturesLeftBehind(importing, new Set(), !!zip)];
    if (pictures.length > 0) setLeftBehind((all) => ({ ...all, [packId]: { pack: importing, pictures, zip: !!zip } }));
    const fresh = await loadLibrary(db, user.id);
    if (fresh) setLibrary(fresh);
    setEntries((all) => ({ ...all, [packId]: importing.entries }));
    setChoices((all) => ({ ...all, [packId]: defaultChoices(readOptions(importing.entries)) }));
    setPicked((now) => [...now, packId]);
    setImporting(null);
  }

  /**
   * Keeps the .zip's `wanted` pictures with the pack just saved, and what did not go in for the row under it. Gives back
   * the pages of its printed sheet that the .zip lacks: the row that asks for the .zip is theirs (PRS2).
   */
  async function bringPictures(packId: string, pack: ReadPack, wanted: ReadPack, zip: ChosenBundle): Promise<LeftPicture[]> {
    const saved = { id: packId, ownerUserId: user.id };
    const brought = await savePackPictures(db, user, saved, wanted, zip);
    notIn.keep({ saved, pack, bundle: zip, ...brought, found: [...(notIn.of(packId)?.found ?? []), ...brought.found] });
    return leftPages(brought.missingSheet);
  }

  /**
   * "Import the .zip…" under a pack imported without its pictures (fxl-9, SB-3): the .zip's pictures are kept with that
   * pack, its words not read in again, and the row goes. A picture that did not go in is named under the pack
   * in its place (#2015); for a page of the printed sheet that the .zip lacks, the row stays (PRS2). A file that is
   * not the pack's .zip is said in plain words, and the row stays.
   */
  async function importZip(packId: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    const left = leftBehind[packId];
    if (!file || !left) return;
    if (busy) return refuse('One moment: the last pack is still opening.');
    setBusy(true);
    const read = await readPackZip(file, left.pack);
    // Asked of this .zip: what the row counts, the pack's art, and what an earlier .zip did not bring.
    const wanted = onlyPictures(left.pack, [...left.pictures, ...(left.pack.art ?? []), ...(notIn.of(packId)?.out ?? [])]);
    const pictures = read.ok ? await bringPictures(packId, left.pack, wanted, read.bundle) : [];
    setBusy(false);
    if (!read.ok) return failed(read.message, null);
    setLeftBehind((all) => ({ ...Object.fromEntries(Object.entries(all).filter(([id]) => id !== packId)), ...(pictures.length > 0 ? { [packId]: { ...left, pictures } } : {}) }));
  }

  async function create(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    const button = tappedButton();
    const trimmed = name.trim();
    if (!trimmed) {
      setStep(0);
      return setError('Give the campaign a name.');
    }
    if (!time.ok) return refuse(time.message, button);
    setBusy(true);
    const made = await runCommand(registry, db, user, createCampaign, { name: trimmed });
    if (!made.ok) {
      setBusy(false);
      return failed(made.message, button);
    }
    const campaign: OpenCampaign = { id: made.value, name: trimmed, role: 'gm', line: 'GM, No players yet' };
    // The new campaign's GM role isn't in the roles loaded at sign-in; the commands below need it.
    const gm = (await loadCurrentUser(db).catch(() => null)) ?? { ...user, roles: { ...user.roles, [campaign.id]: 'gm' as const } };
    const missed: string[] = [];
    for (const pack of chosen) {
      const attached = await runCommand(registry, db, gm, attachPack, { campaignId: campaign.id, packId: pack.id, optionChoices: choices[pack.id] ?? {} });
      if (!attached.ok) missed.push(pack.name);
    }
    // The starting settings first: they replace the settings, and the sheet layout may add to them ("HP is asked").
    // With the GM's picks for the ruleKey groups (one choice per group, 07), kept by pack id.
    const picksMade = Object.fromEntries(Object.entries(groupPicks).filter(([, packId]) => picked.includes(packId)));
    const saved = await runCommand(registry, db, gm, updateCampaign, {
      campaignId: campaign.id,
      settings: {
        ...(startingSettings({ encumbranceMode: mode, time: time.time }) as Record<string, Json>),
        ...appSettings,
        ...(Object.keys(picksMade).length > 0 ? { ruleGroups: picksMade } : {}),
      },
    });
    // Only if the GM saw the offer (the last step) and left it on.
    const layout = step === STEPS.length - 1 && useLayout ? chosen.flatMap((pack) => layoutFields(entries[pack.id] ?? [])) : [];
    if (layout.length > 0) {
      const laidOut = await runCommand(registry, db, gm, applySheetLayout, { campaignId: campaign.id, fields: layout });
      if (!laidOut.ok) missed.push('the sheet layout');
    }
    setBusy(false);
    if (missed.length === 0 && saved.ok) return onCreated(campaign);
    const parts = [
      missed.length > 0 && `${missed.join(', ')} couldn't be added; add ${missed.length === 1 ? 'it' : 'them'} from Campaign → Setting rules`,
      !saved.ok && "the encumbrance and time lengths couldn't be saved, so it starts with the app's defaults",
    ].filter(Boolean);
    setHalfDone({ campaign, message: `${trimmed} was made, but ${parts.join(', and ')}.` });
  }

  if (halfDone) {
    return (
      <section className="auth">
        <h1 className="auth__title">{halfDone.campaign.name}</h1>
        <p className="form-error" role="alert">
          {halfDone.message}
        </p>
        <button type="button" className="button-primary" onClick={() => onCreated(halfDone.campaign)}>
          Open the campaign
        </button>
      </section>
    );
  }

  if (importing) {
    return (
      <section className="auth new-campaign">
        <PackPreview
          preview={{ mode: 'import', pack: importing }}
          busy={busy}
          onSave={() => void saveImport()}
          onCancel={() => setImporting(null)}
          attached={picked.flatMap((id) => {
            const pack = Array.isArray(library) ? library.find((p) => p.id === id) : undefined;
            return pack ? [{ name: pack.name, entries: entries[id] ?? [] }] : [];
          })}
        />
        {tip}
      </section>
    );
  }

  const withLayout = chosen.filter((pack) => layoutFields(entries[pack.id] ?? []).length > 0);
  const counter = (at: number) => ({ at, of: STEPS.length });

  if (step === 1) {
    const first = missing[0];
    const hint = first
      ? missingWords(first)
      : picked.length === 0
        ? 'Nothing picked, you can add setting rules later'
        : picked.length === 1
          ? '1 picked'
          : `${picked.length} picked, where two have the same entry, the one on top wins`;
    return (
      <div className="new-campaign new-campaign--shell" ref={page}>
        <SetupPacksStep
          library={library}
          picked={picked}
          hint={hint}
          onPick={(pack) => void pick(pack)}
          loadEntries={entriesOf}
          onImport={(event) => void readFile(event)}
          leftBehind={Object.fromEntries(Object.entries(leftBehind).map(([id, { pictures, zip }]) => [id, { count: pictures.length, zip }]))}
          onImportZip={(packId, event) => void importZip(packId, event)}
          notIn={notIn.counts}
          onSeeNotIn={notIn.see}
          onBack={() => go(0)}
          onNext={nextFromPacks}
          onCreateNow={() => void create()}
          busy={busy}
          counter={counter(2)}
        />
        {notIn.sheet}
        {tip}
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="new-campaign new-campaign--shell" ref={page}>
        <SetupRulesStep
          sources={sources}
          kindsAllowed={kindsAllowed(chosen.map((p) => allowingOf(p.id, p.entries)))}
          kindreds={setupKindredReading(setupOrder(chosen.map((p) => ({ id: p.id, kind: packs.find((l) => l.id === p.id)?.kind ?? 'setting', entries: p.entries }))).map((p) => ({ ...allowingOf(p.id, p.entries), packId: p.id })))}
          noPacks={picked.length === 0}
          encumbrance={
            packCarries
              ? undefined
              : {
                  // Encumbrance is one optional-rules row (ruled 2026-10-24): only the modes the setting rules give data for.
                  choices: ENCUMBRANCE_MODES.filter((m) => offered.includes(m)).map((m) => ({ id: m, name: ENCUMBRANCE_WORDS[m].name, notes: ENCUMBRANCE_WORDS[m].about })),
                  current: mode,
                  defaultChoice: presetMode,
                  about: ENCUMBRANCE_WORDS[mode].about,
                  onChoose: (m) => setEncumbrance(m as EncumbranceMode),
                }
          }
          onChoices={(packId, next) => setChoices((all) => ({ ...all, [packId]: next }))}
          onAllow={(packId, ids, allowed) => setChoices((all) => ({ ...all, [packId]: withPicks(all[packId] ?? {}, ids, allowed) }))}
          onAllowPart={(packId, part, allowed) => setChoices((all) => ({ ...all, [packId]: withPartAllowed(all[packId] ?? {}, part, allowed, entries[packId] ?? []) }))}
          app={{ groups: appGroups, onChange: (ruleId, value) => setApp(...appRuleSetting(ruleId, value)) }}
          picks={groupPicks}
          onPick={(ruleKey, packId) => setGroupPicks((all) => ({ ...all, [ruleKey]: packId }))}
          onReset={resetRules}
          onBack={() => go(1)}
          onCreate={() => void create()}
          busy={busy}
          counter={counter(3)}
          after={
            withLayout.length > 0 && (
              <div className="field">
                <label className="new-campaign__layout">
                  <input type="checkbox" checked={useLayout} onChange={(event) => setUseLayout(event.target.checked)} />
                  <span>Use the sheet layout from {withLayout.map((pack) => pack.name).join(', ')} for characters</span>
                </label>
                <p className="auth__meta">
                  {withLayout
                    .flatMap((pack) => layoutFields(entries[pack.id] ?? []))
                    .map((field) => (field.label ?? field.key ?? '').trim())
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
            )
          }
        />
        {aboutCompanies && <CompaniesAbout onClose={() => setAboutCompanies(false)} />}
        {tip}
      </div>
    );
  }

  return (
    <form className="auth new-campaign" onSubmit={(event) => (event.preventDefault(), go(1))} noValidate>
      <div className="new-campaign__head">
        <span className="auth__meta">{`New campaign, step 1 of ${STEPS.length}`}</span>
        <h1 className="auth__title" ref={heading} tabIndex={-1}>
          Start a new campaign
        </h1>
      </div>
      {/* #1133 R4-3 (Francis, 2026-12-19): "You'll be its GM" line removed; the title says it. */}
      <div className="field">
        <label className="label" htmlFor="campaign-name">
          Campaign name
        </label>
        <input
          id="campaign-name"
          className="field__input"
          type="text"
          autoComplete="off"
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-describedby={error ? 'new-campaign-error' : undefined}
        />
      </div>

      {error && (
        <p id="new-campaign-error" className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="footer-buttons">
        <button type="button" className="button-secondary" onClick={(event) => (busy ? refuse('One moment: the campaign is being made.', event.currentTarget) : onCancel())}>
          {/* #1133 R3-40 (Francis, 2026-12-19): icon left of each word. */}
          <Icon name="cancel" size={20} />
          Cancel
        </button>
        <button type="submit" className="button-primary">
          <Icon name="chevron" size={20} />
          Next: setting rules
        </button>
      </div>
      <button type="button" className="button-secondary button-secondary--small" onClick={() => void create()}>
        {busy ? 'Creating…' : 'Create campaign now'}
      </button>
    </form>
  );
}
