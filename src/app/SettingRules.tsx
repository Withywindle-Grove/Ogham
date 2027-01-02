import { moved, SortableList } from '../ui/SortableList.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { asOfWords, forgetCampaignSetting, loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { ruleSourcesOf } from '../modules/library/settingInPlay.ts';
import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { changeCampaignSettings, SETTINGS_UNREAD_WORDS, type CampaignSettings } from '../core/campaignSettingsChange.ts';
import { encumbranceModeOf, ENCUMBRANCE_WORDS, ruleGroupPicksOf, withRuleGroupPick } from '../core/campaignSettings.ts';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadFieldDefinitions, applySheetLayout } from '../modules/characters/fields.ts';
import {
  attachPack,
  loadCampaignEntries,
  loadCampaignPacks,
  moveSettingRules,
  preferEntry,
  type CampaignEntry,
  type CampaignPack,
  type NewChoice,
} from '../modules/library/campaignPacks.ts';
import { EDITABLE } from '../modules/library/editor.ts';
import { layoutFields } from '../modules/library/sheetLayout.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../modules/library/homebrew.ts';
import { importOnce, loadLibrary, loadPackEntries, updateWithUndo, type LibraryPack } from '../modules/library/library.ts';
import { defaultChoices, readOptions, type Choices } from '../modules/library/options.ts';
import { loadKeptPictures, packPictureName } from '../modules/library/packPictures.ts';
import { inOptionOrder, storedOptionOrder } from '../modules/library/storedLists.ts';
import type { EntryKind, PackEntry, PackKind, ReadPack } from '../modules/library/packFile.ts';
import { missingFromCampaign, notAttachedWords, ruleClashes, type RuleSource } from '../modules/library/ruleGroups.ts';
import { metaIdOf } from './CampaignSetupSteps.tsx';
import { entryKey, stackOrder } from '../modules/library/stack.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { RuleClashCallout } from '../ui/ruleRows.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { EntryEditor } from './EntryEditor.tsx';
import { notInWords, savePackPictures, type SavedPack } from './importPictures.ts';
import { leftPages, missingPagesWords, readChosenPack, withReplacedNotes, updatePreview, type ChosenBundle } from './packImport.ts';
import { useNotInPictures } from './useNotInPictures.tsx';
import { loadInUse } from './loadMethod.ts';
import { loadQuestion, LoadQuestionDialog, type Adding, type LoadAnswer, type LoadQuestion } from './LoadQuestion.tsx';
import { KIND_WORDS, PackPreview, type Preview } from './PackPreview.tsx';
import { RulesBrowser, type OnPrefer } from './RulesBrowser.tsx';
import { registry } from './services.ts';
import { ChooseOptions, SettingRulesAdd, type Choosing } from './SettingRulesAdd.tsx';
import { SettingRulesPack, type LayoutOffer, type Layouts, type PackNeeds } from './SettingRulesPack.tsx';
import './SettingRules.css';
import { useLogVersion } from './campaignLog.tsx';
import { ErrorToast, NoticeToast, useToast } from '../ui/ToastHost.tsx';
import { SavedBeside, useQuietSaved } from './QuietSaved.tsx';
import { possessive } from '../core/nameWords.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';

/** Said on the printed sheet's pages that a pack's .zip lacks. Update, not Import: imported again, the pack would be there twice. */
const pagesWhere = (count: number, name: string) =>
  `Characters can be printed when ${count === 1 ? 'it is' : 'they are'} there. Add the ${count === 1 ? 'page' : 'pages'} to the .zip, then update ${name} from it in the Rules library.`;

/** Said on a toast where the GM left before the sheet could name what a .zip did not bring: how many, and where to mend it. */
const leftWords = (name: string, out: number, pages: number) =>
  [out > 0 && notInWords(out), pages > 0 && missingPagesWords(pages), `Update ${name} from its .zip in the Rules library.`].filter(Boolean).join(' ');

/** A pack read from a file, whose add to the campaign the GM stopped. */
const notAddedWords = (name: string) => `${name} was added to your library, not to this campaign.`;

// GM: Campaign → Setting rules. The packs this campaign uses (newest on top, one SettingRulesPack each: its
// optional rules, updating from a newer file, removing it from the campaign); adding more from your library or by
// importing a file (SettingRulesAdd); browsing them and making homebrew. Updating shows what will change first;
// the pack stays in your library when removed from a campaign. Adding rules that have optional rules opens them
// first, every one open (even those locked once in the campaign).
// In the standard look (#2510; pictures settings, optional and supplement of 2479/2-rules, approved by Francis
// 2026-12-29): the list is one raised tile, and the page, its pop-ups and the step that adds rules are in the book's
// faces. The entry editor, the rules browser and a file's preview keep their look until their own redraw.
export function SettingRules({
  db,
  user,
  campaign,
  onFieldsChanged,
  onChangeOptions,
  onEditFields,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** Character fields were added (from a sheet layout). */
  onFieldsChanged?: () => void;
  /** "Change rules for this campaign": optional rules are chosen only there (ruled 2026-10-26). */
  onChangeOptions?: () => void;
  /** The homebrew's "Edit character fields": opens Character fields in Rules for this campaign (N20). */
  onEditFields?: () => void;
}) {
  const [attached, setAttached] = useState<CampaignPack[] | null | 'error'>(null);
  // When the device's stored copy served offline (perf fix 2b): when it was saved; null online.
  const [asOf, setAsOf] = useState<string | null>(null);
  const [entries, setEntries] = useState<CampaignEntry[]>([]);
  // The campaign's settings (the ruleKey group picks live there) and, after adding a pack that brings a rival rule,
  // the topics with a "New choice for <topic>" to offer (07): the choice in use stays until the GM confirms.
  // Null while unread: the picks aren't known then, so no choice is offered (#1984).
  const [settings, setSettings] = useState<CampaignSettings | null>(null);
  const [newChoices, setNewChoices] = useState<NewChoice[]>([]);
  const [library, setLibrary] = useState<LibraryPack[]>([]);
  const [version, setVersion] = useState(0);
  const logVersion = useLogVersion();
  const [busy, showBusy] = useState(false);
  // Busy as a ref too: an Undo tapped from the toast, even after leaving this screen, reads it as it is now.
  const busyNow = useRef(false);
  const setBusy = (on: boolean) => {
    busyNow.current = on;
    showBusy(on);
  };
  // A move being saved: the list shows the new order at once, and no reload part-way through shows an older one.
  const movingNow = useRef(false);
  const blocked = useBlockedSheet();
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useToast();
  // A save whose result shows in the list (a pack added, a rule group's pick): a quiet "Saved" at the top, under the
  // Setting rules heading, no toast (page 92 part 2, ⚑ 11). What leaves the view or lands elsewhere keeps its toast.
  const quiet = useQuietSaved();
  const [preview, setPreview] = useState<Preview | null>(null);
  // The .zip the previewed file came in, when it is one: its pictures are kept with the pack once that is saved (#2089).
  const bundle = useRef<ChosenBundle | undefined>(undefined);
  // The pictures of a .zip that did not go in: the Rules library's own sheet names them.
  const notIn = useNotInPictures(db, user);
  // The pack whose .zip lacks pages of its printed sheet, and how many.
  const [pagesOut, setPagesOut] = useState<{ name: string; count: number } | null>(null);
  // Whether this screen is still open: a .zip's pictures can take a while.
  const here = useRef(true);
  // What the last .zip did not bring, for a GM who leaves on a step of the pack's own, before it is shown.
  const unsaid = useRef('');
  // Counts the GM's finished changes: a pack's open optional rules or remove confirm, and the library list, close.
  const [settled, setSettled] = useState(0);
  const [browsing, setBrowsing] = useState(false);
  // The in-app editor: which kind is being made (picking: choosing the kind first), and where to go back to.
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<{ kind: EntryKind; entry?: PackEntry; fromBrowser: boolean } | null>(null);
  // After editing from the browser, the entry it shows again.
  const [reselect, setReselect] = useState<string | undefined>(undefined);
  // "Use this sheet layout": offered from the pack's row and
  // from the homebrew's contents (which show the character fields; fieldsVersion reloads them once it's used).
  const [layoutFor, setLayoutFor] = useState<LayoutOffer | null>(null);
  const [fieldsVersion, setFieldsVersion] = useState(0);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  // A pack being added counts load in another way than the campaign (#2100): the GM is asked before anything is saved.
  const [askingLoad, setAskingLoad] = useState<LoadQuestion | null>(null);
  const leave = useEffectEvent(() => {
    here.current = false;
    if ((choosing || askingLoad) && (notIn.open || pagesOut)) toast({ text: unsaid.current, error: true });
  });
  useEffect(() => {
    here.current = true;
    return () => leave();
  }, []);
  // After "Edit as homebrew": the GM's edit must take effect (ruled 2026-10-24). When a higher homebrew pack has the
  // same entry, or an exception picks another pack for it, ask once.
  const [afterEdit, setAfterEdit] = useState<{ key: string; name: string; higher: CampaignPack | null; exception: CampaignPack | null } | null>(null);

  // Whatever the GM changes here, the Pack screen reads the setting rules afresh afterwards.
  useEffect(() => () => forgetCampaignSetting(campaign.id), [campaign.id]);

  useEffect(() => {
    let current = true;
    // Opening, the kept copy of the setting rules serves (perf fix 2a); after a change made here (`version` moves) it's
    // forgotten first, so the change shows. Changes from the log (another device, an undo) are forgotten by the log.
    if (version > 0) forgetCampaignSetting(campaign.id);
    const packsAndEntries: Promise<[CampaignPack[] | null, CampaignEntry[] | null]> = loadCampaignPacksAndEntries(db, user.id, campaign.id).then(
      // Should either half fail, each is read on its own, as before, so the screen shows what it can.
      (rows) => {
        if (current) setAsOf(rows?.asOf ?? null);
        return rows ? [rows.packs, rows.entries] : Promise.all([loadCampaignPacks(db, campaign.id), loadCampaignEntries(db, campaign.id)]);
      },
    );
    Promise.all([packsAndEntries, loadLibrary(db, user.id), loadCampaignSettings(db, campaign.id)]).then(
      ([[foundPacks, foundEntries], foundLibrary, foundSettings]) => {
        if (!current || movingNow.current) return;
        setAttached(foundPacks ?? 'error');
        setEntries(foundEntries ?? []);
        setLibrary(foundLibrary ?? []);
        setSettings(foundSettings);
      },
      () => current && setAttached('error'),
    );
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, version, logVersion]);

  const done = (message: string | null) => {
    setNotice(message);
    setProblem(null);
    setPreview(null);
    setSettled((n) => n + 1);
    setChoosing(null);
    setVersion((v) => v + 1);
  };
  // `message` null: the result shows in place, so the quiet "Saved" says it.
  const run = async (action: () => Promise<{ ok: boolean; message?: string }>, message: string | null): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    const result = await action();
    setBusy(false);
    if (result.ok) {
      done(message);
      if (message === null) quiet.saved();
    }
    else setProblem(result.message ?? 'Something went wrong.');
    return result.ok;
  };

  /** Attaches a pack; a rival rule it brings is offered afterwards as "New choice for <topic>" (07). */
  const attach = (packId: string, optionChoices?: Choices, load?: LoadAnswer) => async () => {
    const result = await runCommand(registry, db, user, attachPack, {
      campaignId: campaign.id,
      packId,
      optionChoices,
      ...(load?.change ? { load: { mode: load.mode, ruleKeys: load.ruleKeys } } : {}),
    });
    // The question just answered isn't asked again as "New choice for <topic>".
    if (result.ok) setNewChoices(result.value.newChoices.filter((c) => !load?.ruleKeys.includes(c.ruleKey)));
    return result;
  };

  /** Adds the pack with these choices, asking first when it counts load in another way than the campaign does (#2100). */
  async function addAsking(adding: Adding) {
    setBusy(true);
    setNotice(null);
    // From a file, the pack is in the library by now: its preview is done with, and would hide the question.
    setPreview(null);
    const [rows, now] = await Promise.all([loadCampaignPacksAndEntries(db, user.id, campaign.id), loadCampaignSettings(db, campaign.id)]);
    setBusy(false);
    // Unread, the app can't know whether to ask: nothing is added.
    if (!rows || !now) {
      setProblem(adding.imported && !choosing ? "Couldn't read this campaign's rules." : SETTINGS_UNREAD_WORDS);
      return keptInLibrary(adding);
    }
    const question = loadQuestion(rows.packs, rows.entries, adding, encumbranceModeOf(now));
    if (question) return setAskingLoad(question);
    await finishAdd(adding);
  }

  /** The add itself, once there is nothing (more) to ask. */
  async function finishAdd({ packId, name, imported, choices }: Adding, load?: LoadAnswer) {
    setAskingLoad(null);
    // Added to the campaign only: its row shows in the list (the quiet "Saved"); from a file, the library's copy is out
    // of sight, so the toast stays.
    const added = await run(attach(packId, choices, load), imported ? `${name} was added to your library and this campaign.` : null);
    // Its character fields come by themselves (`useFieldsFromPacks`, #2572): nothing to offer.
    if (!added && imported) keptInLibrary({ name, imported });
  }

  /** Not added to the campaign: a pack from a file is in the library all the same, so its list is read again and, with
   *  no step left to try from, the words say where the pack is. Imported again, it would be there twice. */
  function keptInLibrary({ name, imported }: Pick<Adding, 'name' | 'imported'>) {
    if (!imported) return;
    if (!choosing) setProblem((why) => [why, notAddedWords(name), 'Try again with "From your library".'].filter(Boolean).join(' '));
    setVersion((v) => v + 1);
  }
  const loadPopUp = askingLoad && (
    <LoadQuestionDialog
      question={askingLoad}
      busy={busy}
      onChange={() => void finishAdd(askingLoad.adding, { change: true, mode: askingLoad.next, ruleKeys: askingLoad.ruleKeys })}
      onKeep={() => void finishAdd({ ...askingLoad.adding, choices: askingLoad.keepChoices }, { change: false, ruleKeys: askingLoad.ruleKeys })}
      onClose={() => {
        setAskingLoad(null);
        // From a file with no optional rules, no step is left to go back to: say where the pack is.
        if (askingLoad.adding.imported && !choosing) done(notAddedWords(askingLoad.adding.name));
      }}
    />
  );

  /** The GM's answer to "New choice for <topic>": that pack's rule now counts for the group (logged as a settings change). */
  async function pickGroup(ruleKey: string, packId: string, already: boolean) {
    // The choice that already counts: nothing to write, the offer is answered and goes (no toast, page 92 part 2).
    if (already) {
      setNewChoices((all) => all.filter((c) => c.ruleKey !== ruleKey));
      return;
    }
    // Saved: the offer goes and the rule's row says which pack decides; the quiet "Saved", no toast.
    const saved = await run(
      () => changeCampaignSettings(registry, db, user, campaign.id, (now) => withRuleGroupPick(now, ruleKey, packId)),
      null,
    );
    if (saved) setNewChoices((all) => all.filter((c) => c.ruleKey !== ruleKey));
  }

  /** Opens the sheet-layout offer for a pack, if it has a layout. */
  async function offerLayout(packId: string, name: string, packEntries: PackEntry[], inHomebrew = false) {
    const fields = layoutFields(packEntries);
    if (fields.length === 0) return;
    const current = await loadFieldDefinitions(db, campaign.id);
    if (current) setLayoutFor({ packId, name, fields, current, inHomebrew });
  }

  async function applyLayout() {
    if (!layoutFor) return;
    setBusy(true);
    setNotice(null);
    const result = await runCommand(registry, db, user, applySheetLayout, { campaignId: campaign.id, fields: layoutFor.fields });
    setBusy(false);
    if (!result.ok) return setProblem(result.message);
    setLayoutFor(null);
    setProblem(null);
    setNotice(
      result.value === 0
        ? `Nothing to add: the campaign already has every field in ${possessive(layoutFor.name)} sheet layout.`
        : `${result.value === 1 ? 'One field was' : `${result.value} fields were`} added from ${possessive(layoutFor.name)} sheet layout.`,
    );
    setFieldsVersion((v) => v + 1);
    onFieldsChanged?.();
  }

  const attachedIds = new Set(Array.isArray(attached) ? attached.map((p) => p.packId) : []);
  const notYetAttached = library.filter((pack) => !attachedIds.has(pack.id));
  // rq-1: each attached pack whose required packs aren't attached, read from the GM's library (as the attach step does).
  const missing = missingFromCampaign([...attachedIds], library, metaIdOf);

  /** Adds a pack to the campaign, or first opens its optional rules if it has any. */
  async function add(packId: string, name: string, kind: PackKind, imported: boolean, known?: ReadPack['entries']) {
    setBusy(true);
    setNotice(null);
    const found = known ?? (await loadPackEntries(db, packId));
    setBusy(false);
    if (!found) return setProblem(`Couldn't open ${name}. Check your connection and try again.`);
    // An option extending another (of-1) has no choice of its own: it shows on its base's row in Rules for this campaign.
    const inOrder = inOptionOrder(found, storedOptionOrder(library.find((pack) => pack.id === packId)?.extraMeta));
    const options = readOptions(inOrder).filter((o) => !o.extends);
    if (options.length > 0) {
      setProblem(null);
      setPreview(null);
      return setChoosing({ packId, name, kind, options, choices: defaultChoices(options), imported, entries: found });
    }
    await addAsking({ packId, name, kind, imported, entries: found });
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>): Promise<ReadPack | null> {
    const read = await readChosenPack(event);
    if (!read) return null;
    setNotice(null);
    setProblem(read.ok ? null : read.message);
    bundle.current = read.ok ? read.bundle : undefined;
    return read.ok ? withReplacedNotes(db, library, read.pack) : null;
  }

  async function startUpdate(target: LibraryPack, event: ChangeEvent<HTMLInputElement>) {
    const pack = await readFile(event);
    if (!pack) return;
    const made = await updatePreview(db, target, pack);
    if (!made.ok) return setProblem(made.message);
    setPreview(made.preview);
  }

  /**
   * Keeps the .zip's pictures with the pack just saved, as the Rules library does. Those that did not go in are named by
   * the library's sheet, and the pages of the printed sheet that the .zip lacks by a pop-up; both wait until the pack's
   * own steps are over. Gives back whether the sheet opens (an Update's Undo, `onUndo`, is then on it, not on the toast),
   * and, with this screen left meanwhile, the words that say what is out.
   */
  async function bringPictures(saved: SavedPack, pack: ReadPack, zip: ChosenBundle, onUndo?: () => void): Promise<{ sheet: boolean; left?: string }> {
    const updated = onUndo !== undefined;
    const { missingSheet, ...brought } = await savePackPictures(db, user, saved, pack, zip);
    // A page that an Update finds kept from before is not missing; a read of those that fails warns of none.
    const kept = updated && missingSheet ? await loadKeptPictures(db, saved.id) : new Set<string>();
    const pages = kept ? leftPages(missingSheet).filter((page) => !kept.has(packPictureName(page))).length : 0;
    const out = brought.out.length;
    const words = out + pages > 0 ? leftWords(pack.meta.name, out, pages) : undefined;
    if (!here.current) return { sheet: false, left: words };
    unsaid.current = words ?? '';
    if (pages > 0) setPagesOut({ name: pack.meta.name, count: pages });
    notIn.keep({ ...brought, ...(pages > 0 ? { missingSheet } : {}), saved, pack, bundle: zip, updated, onUndo });
    if (out > 0) notIn.see(saved.id);
    return { sheet: out > 0 };
  }

  async function saveImport() {
    if (!preview) return;
    const zip = bundle.current;
    setBusy(true);
    if (preview.mode === 'import') {
      const made = await importOnce(registry, db, user, preview.pack);
      const brought = made.ok && zip ? await bringPictures({ id: made.value, ownerUserId: user.id }, preview.pack, zip) : null;
      if (brought?.left) toast({ text: brought.left, error: true });
      setBusy(false);
      if (!made.ok) return setProblem(made.message);
      return add(made.value, preview.pack.meta.name, preview.pack.meta.kind, true, preview.pack.entries);
    }
    // The Rules library's Update and its Undo (#317), from here too (#468; ruling 7 of supplement-import's sitting C).
    const { target, pack } = preview;
    const updated = await updateWithUndo(registry, db, user, target, pack);
    const onUndo = () => {
      if (!updated.ok) return;
      const onDone = (result: CommandResult<string>) => {
        // Undone, the pack may name other pictures: what this version's .zip lacks is said no more.
        if (result.ok) {
          notIn.forget(target.id);
          setPagesOut(null);
        }
        undone(result);
      };
      void updated.value({ isBusy: () => busyNow.current, setBusy, onDone });
    };
    const brought = updated.ok && zip ? await bringPictures(target, pack, zip, onUndo) : null;
    setBusy(false);
    if (!updated.ok) return setProblem(updated.message);
    done(null);
    if (!brought?.sheet) toast({ text: `${pack.meta.name} was updated.${brought?.left ? ` ${brought.left}` : ''}`, onUndo });
  }

  /** After an Update's Undo: the page reads again, and an open preview closes (it compared with the undone version). */
  function undone(result: CommandResult<string>) {
    if (result.ok) {
      setPreview(null);
      setSettled((n) => n + 1);
    } else toast({ text: result.message, error: true }); // not `problem`: seen after leaving this screen too
    if (result.ok || result.reason === 'stale') setVersion((v) => v + 1);
  }

  if (choosing) {
    return (
      <BookFaces>
        <ChooseOptions
          choosing={choosing}
          busy={busy}
          problem={problem}
          onChange={(choices) => setChoosing({ ...choosing, choices })}
          onAdd={() => void addAsking(choosing)}
          onCancel={() => (choosing.imported ? done(notAddedWords(choosing.name)) : setChoosing(null))}
        />
        {loadPopUp}
      </BookFaces>
    );
  }

  // The GM's exception for one entry, from the browser; it stays open and reloads.
  const prefer: OnPrefer = async (entry, campaignPackId) => {
    const result = await runCommand(registry, db, user, preferEntry, { campaignId: campaign.id, key: entry.key, name: entry.name, campaignPackId });
    if (!result.ok) return result.message;
    setVersion((v) => v + 1);
    return null;
  };
  const movable = Array.isArray(attached) && attached.length > 1 && !campaign.retiredAt;
  // "New choice for <topic>" (07): each pack's choice side by side; tapping one makes it the campaign's. Only the
  // topics just added, and only while they still clash.
  // The sources from the one builder (spec setting-in-play), so a pack in chapters reads as one here too.
  const sources: RuleSource[] = Array.isArray(attached) ? ruleSourcesOf(attached, (packId) => entries.filter((e) => e.packId === packId)) : [];
  const offered = settings && newChoices.length > 0 ? ruleClashes(sources, ruleGroupPicksOf(settings)).filter((clash) => newChoices.some((c) => c.ruleKey === clash.ruleKey)) : [];
  // Each pack's choices as the campaign uses them: the rule that names how load counts says the campaign's own way (#2100).
  const loadNow = encumbranceModeOf(settings);
  const used = settings ? loadInUse(sources, (packId) => entries.filter((e) => e.packId === packId), ruleGroupPicksOf(settings), loadNow) : null;
  /**
   * Dragging a pack several places is that many one-step moves (each logged), then one reload. The pack shows in its
   * new place at once; should a save fail, the reload shows the order as saved (the steps before it stay) and the
   * error says why. Whatever happens, the move ends: nothing is left saving, and the list reloads.
   */
  async function moveTo(link: CampaignPack, from: number, to: number) {
    setBusy(true);
    setNotice(null);
    movingNow.current = true;
    setAttached((now) => (Array.isArray(now) ? moved(now, from, to) : now));
    let failure: string | null = null;
    try {
      for (let step = 0; step < Math.abs(to - from); step += 1) {
        const result = await runCommand(registry, db, user, moveSettingRules, { campaignId: campaign.id, campaignPackId: link.id, direction: to < from ? 'up' : 'down' });
        if (!result.ok) {
          failure = result.message;
          break;
        }
      }
    } finally {
      movingNow.current = false;
      setBusy(false);
      setVersion((v) => v + 1);
    }
    setProblem(failure);
  }

  async function saveEntry(kind: EntryKind, data: Record<string, unknown>, fromBrowser: boolean): Promise<string | null> {
    const result = await runCommand(registry, db, user, saveHomebrewEntry, { campaignId: campaign.id, campaignName: campaign.name, kind, data });
    if (!result.ok) return result.message;
    setEditing(null);
    // Does the edit take effect? A higher homebrew pack with the same entry, or an exception for it, would hide it.
    if (Array.isArray(attached)) {
      const key = entryKey({ kind, packEntryId: result.value });
      const order = stackOrder(attached);
      const home = order.findIndex((pack) => pack.campaignHomebrew);
      const higher = order.slice(0, home === -1 ? 0 : home).find((pack) => entries.some((e) => e.packId === pack.packId && entryKey(e) === key)) ?? null;
      const exception = attached.find((pack) => !pack.campaignHomebrew && key in pack.overrides) ?? null;
      if (higher || exception) setAfterEdit({ key, name: String(data.name ?? result.value), higher, exception });
    }
    if (fromBrowser) {
      setReselect(entryKey({ kind, packEntryId: result.value }));
      setVersion((v) => v + 1);
    } else done(`${String(data.name)} was saved in this campaign’s homebrew.`);
    toTop();
    return null;
  }
  async function deleteEntry(entry: PackEntry): Promise<string | null> {
    const result = await runCommand(registry, db, user, deleteHomebrewEntry, { campaignId: campaign.id, kind: entry.kind, packEntryId: entry.packEntryId });
    if (!result.ok) return result.message;
    setVersion((v) => v + 1);
    toTop();
    return null;
  }

  const followUp = afterEdit && Array.isArray(attached) && (
    <BookFaces>
      <Dialog label="Make your edit count?" onClose={() => setAfterEdit(null)}>
        {afterEdit.higher ? (
          <>
            <p>
              {afterEdit.higher.name} also has <strong>{afterEdit.name}</strong> and sits higher, so its version is the one used. Put yours on top?
            </p>
            <div className="dialog__actions">
              <button type="button" className="button-secondary" onClick={() => setAfterEdit(afterEdit.exception ? { ...afterEdit, higher: null } : null)}>
                <Icon name="check-mark" size={20} />
                Keep the order
              </button>
              <button
                type="button"
                className="button-secondary"
                aria-busy={busy}
                onClick={() => {
                  const home = attached.find((pack) => pack.campaignHomebrew);
                  const order = stackOrder(attached);
                  if (home) void moveTo(home, order.indexOf(home), order.indexOf(afterEdit.higher!));
                  setAfterEdit(afterEdit.exception ? { ...afterEdit, higher: null } : null);
                }}
              >
                {/* #1133 C, R3-25 (Francis, 2026-12-19: "take your advice"): each word with its icon at the left. */}
                <Icon name="chevron-up" size={20} />
                Put yours on top
              </button>
            </div>
          </>
        ) : afterEdit.exception ? (
          <>
            <p>
              An exception uses {possessive(afterEdit.exception.name)} version of <strong>{afterEdit.name}</strong>. Use your edit instead?
            </p>
            <div className="dialog__actions">
              <button type="button" className="button-secondary" onClick={() => setAfterEdit(null)}>
                <Icon name="check-mark" size={20} />
                Keep the exception
              </button>
              <button
                type="button"
                className="button-secondary"
                aria-busy={busy}
                onClick={() => {
                  const home = attached.find((pack) => pack.campaignHomebrew);
                  void prefer({ key: afterEdit.key, name: afterEdit.name }, home?.id ?? null);
                  setAfterEdit(null);
                }}
              >
                {/* #1133 C, R3-26. */}
                <Icon name="edit" size={20} />
                Use your edit
              </button>
            </div>
          </>
        ) : null}
      </Dialog>
    </BookFaces>
  );

  if (editing) {
    return (
      <div className="setting-rules">
        <EntryEditor
          kind={editing.kind}
          entry={editing.entry}
          entries={entries}
          usedIds={new Set(entries.filter((e) => e.kind === editing.kind).map((e) => e.packEntryId))}
          onSave={(data) => saveEntry(editing.kind, data, editing.fromBrowser)}
          onCancel={() => setEditing(null)}
        />
      </div>
    );
  }

  if (browsing && Array.isArray(attached)) {
    const writable = !campaign.retiredAt;
    return (
      <div className="setting-rules">
        <button type="button" className="button-quiet setting-rules__back" onClick={() => setBrowsing(false)}>
          ‹ Setting rules
        </button>
        <RulesBrowser
          entries={entries}
          stack={attached}
          gm
          onPrefer={writable ? prefer : undefined}
          editable={writable ? EDITABLE : []}
          onEdit={(entry) => {
            setReselect(entryKey(entry));
            setEditing({ kind: entry.kind, entry, fromBrowser: true });
          }}
          onDeleteHomebrew={deleteEntry}
          initialSelected={reselect}
          headingLevel={3}
        />
        {followUp}
      </div>
    );
  }

  if (preview) {
    return (
      <div className="setting-rules">
        <PackPreview
          preview={preview}
          busy={busy}
          onSave={() => void saveImport()}
          onCancel={() => setPreview(null)}
          attached={(Array.isArray(attached) ? attached : []).map((p) => ({ name: p.name, entries: entries.filter((e) => e.packId === p.packId) }))}
        />
        <ErrorToast message={problem} />
      </div>
    );
  }

  /** The ▲ line for a pack that needs one not attached (rq-1), and an Attach for each needed pack the library has. */
  const needsOf = (packId: string): PackNeeds | undefined => {
    const found = missing.find((m) => m.packId === packId);
    if (!found) return undefined;
    // Attaching goes the way of From your library (the same command, logged; its optional rules first when it has any).
    // A retired campaign keeps the line and has no Attach, as the page has no add of any kind there (rq-1 departure,
    // agreed in review: nothing in a retired campaign can change).
    const attachable = campaign.retiredAt ? [] : found.needs.flatMap((n) => (n.packId ? [{ packId: n.packId, name: n.name }] : []));
    return { line: notAttachedWords(found), attach: attachable, onAttach: (pack) => void add(pack.packId, pack.name, library.find((p) => p.id === pack.packId)?.kind ?? 'setting', false) };
  };

  const layouts: Layouts = {
    offer: layoutFor,
    onOffer: (packId, name, packEntries, inHomebrew) => void offerLayout(packId, name, packEntries, inHomebrew),
    onUse: () => void applyLayout(),
    onCancel: () => setLayoutFor(null),
  };
  // Keyed by settled too: once a change is saved, the pack's open optional rules or remove confirm close.
  const renderPack = (link: CampaignPack, all: CampaignPack[]) => (
    <SettingRulesPack
      key={`${link.id}-${settled}`}
      db={db}
      user={user}
      campaign={campaign}
      link={link}
      choices={used?.sources.find((s) => s.packId === link.packId)?.choices}
      otherWay={used ? { ruleIds: used.unmet, words: ENCUMBRANCE_WORDS[loadNow].name } : undefined}
      entries={entries}
      attached={all}
      own={library.find((p) => p.id === link.packId)}
      needs={needsOf(link.packId)}
      busy={busy}
      run={run}
      layouts={layouts}
      fieldsVersion={fieldsVersion}
      retired={Boolean(campaign.retiredAt)}
      onUpdateFile={(target, event) => void startUpdate(target, event)}
      onChangeOptions={onChangeOptions}
      onEditFields={onEditFields}
      onEdit={campaign.retiredAt ? undefined : (entry) => setEditing({ kind: entry.kind, entry, fromBrowser: false })}
    />
  );

  return (
    <BookFaces>
      <div className="setting-rules setting-rules--page">
        {/* The quiet "Saved" beside the Setting rules heading (⚑ 11); always in the page, heard when it comes. */}
        {/* #1133 C, R4-16 and R4-17 (Francis, 2026-12-19: "take your advice"): how the order works, behind one ⓘ beside the
            heading, while the rows can move. */}
        <SavedBeside
          heading={
            <>
              <SectionHeading level={2}>Setting rules</SectionHeading>
              {movable && (
                <InfoWords title="The order of the setting rules" words="When two have the same entry, the higher one wins.">
                  <p className="reading">Press and hold a row to move it.</p>
                </InfoWords>
              )}
            </>
          }
          shown={quiet.shown}
        />
        {followUp}
        {loadPopUp}
        {blocked.sheet}
        {/* After the pack's own steps, one at a time: its optional rules, how load counts, then what its .zip did not bring. */}
        {!askingLoad && notIn.sheet}
        {!askingLoad && !notIn.open && pagesOut && (
          <SheetScope.Provider value>
            <Dialog label={missingPagesWords(pagesOut.count)} onClose={() => setPagesOut(null)}>
              {/* The toast of the pack's add comes with it: on a phone above its top edge, not over its words. */}
              <p className="blocked-sheet__why" data-toast-above="">
                {pagesWhere(pagesOut.count, pagesOut.name)}
              </p>
            </Dialog>
          </SheetScope.Provider>
        )}
        {/* The result as a toast where the eye is (T1, retest 4), not a line at the top of a long list. */}
        <NoticeToast message={notice} />
        <ErrorToast message={problem} />
        {attached === null && <p role="status">Opening…</p>}
        {attached === 'error' && (
          <ErrorLine>Couldn't load this campaign's setting rules. Check your connection and try again.</ErrorLine>
        )}
        {Array.isArray(attached) && asOf && (
          // Offline on the device's stored copy (ruled 2026-11-07, ⚑ 4 B): one quiet line, gone when online.
          <p className="gm__meta" role="status">
            {asOfWords(asOf)}
          </p>
        )}
        {Array.isArray(attached) && attached.length === 0 && (
          // The words guide's empty line (06); the character fields are no longer "below" (N20).
          // The first sentence only (#1133 C, R4-15): Add more setting rules, under it, says the rest.
          <p className="gm__meta">No setting rules yet.</p>
        )}
        {offered.map((clash) => (
          <RuleClashCallout
            key={clash.ruleKey}
            title={`New choice for ${clash.topic}`}
            topic={clash.topic}
            now={{ pack: clash.winner.source.shortName, choice: clash.winner.choiceName }}
            nowNote={clash.picked ? 'kept' : 'on top'}
            offers={clash.offers.map((offer) => ({
              label: `${offer.source.shortName}, ${offer.choiceName}`,
              onOpen: () => void pickGroup(clash.ruleKey, offer.source.packId, offer === clash.winner && clash.picked),
            }))}
          />
        ))}
        {/* The order's two lines (the gesture isn't discoverable otherwise, N21) stand behind the ⓘ beside the heading. */}

        {Array.isArray(attached) && attached.length > 0 && (
          // One raised tile (std-15); the rows' lines are SettingRules.css's.
          <div className="setting-rules__list tile-surface">
            {movable ? (
            // The stack's order: drag a pack's handle up or down (the higher one wins).
            <SortableList
              items={attached.map((link) => ({ key: link.id, label: link.name, link }))}
              label="Setting rules, top first"
              tallRows
              blocked={busy}
              // While a move saves, a hold says so (never a silent no, 06).
              onBlocked={() => blocked.explain('Still saving', 'The last change is still saving. Move it again in a moment.')}
              onMove={(from, to) => {
                // The campaign's homebrew is its own layer, above every setting pack (ruled 2026-10-24): a move across it
                // is refused out loud (fix-pack-order-drag), never dropped without a word.
                const homebrew = (pack: CampaignPack) => pack.kind === 'homebrew';
                const across = attached.slice(Math.min(from, to), Math.max(from, to) + 1).some((pack) => homebrew(pack) !== homebrew(attached[from]!));
                if (across) return blocked.explain('Can’t move it there', 'Your campaign’s homebrew always sits above the setting rules.');
                void moveTo(attached[from]!, from, to);
              }}
              render={({ link }) => renderPack(link, attached)}
            />
          ) : (
            attached.map((link) => renderPack(link, attached))
            )}
          </div>
        )}

        <div className="setting-rules__actions">
          <ButtonGroup className="setting-rules__foot">
            {entries.some((entry) => entry.kind !== 'option') && (
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  setReselect(undefined);
                  setBrowsing(true);
                }}
              >
                {/* #1133 C, R3-27: the scales, and the plus in place of "+" (its name for a screen reader keeps the "+"). */}
                <Icon name="scales" size={20} />
                Browse these rules
              </button>
            )}
            {!campaign.retiredAt && !picking && (
              <button type="button" className="button-secondary" aria-label="+ New homebrew entry" onClick={() => setPicking(true)}>
                <Icon name="plus" size={20} />
                New homebrew entry
              </button>
            )}
          </ButtonGroup>
        </div>
        {picking && (
          <div className="setting-rules__confirm setting-rules__picker tile-surface" role="group" aria-label="New homebrew entry">
            <p>What would you like to make? It’s saved in this campaign’s homebrew.</p>
            <div className="setting-rules__actions">
              <ButtonGroup>
                {EDITABLE.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className="button-secondary"
                    onClick={() => {
                      setPicking(false);
                      setEditing({ kind, fromBrowser: false });
                    }}
                  >
                    {KIND_WORDS[kind][0].charAt(0).toUpperCase() + KIND_WORDS[kind][0].slice(1)}
                  </button>
                ))}
                {/* #1133 C, R3-28: no icon fits a kind (Class, Spell, Item); Cancel takes its own. */}
                <button type="button" className="button-secondary" onClick={() => setPicking(false)}>
                  <Icon name="cancel" size={20} />
                  Cancel
                </button>
              </ButtonGroup>
            </div>
          </div>
        )}

        {!campaign.retiredAt && (
          // Keyed by settled: the library list closes once something is added.
          <SettingRulesAdd
            key={settled}
            notYetAttached={notYetAttached}
            busy={busy}
            onAdd={(pack) => void add(pack.id, pack.name, pack.kind, false)}
            onFile={async (event) => {
              const pack = await readFile(event);
              if (pack) setPreview({ mode: 'import', pack });
            }}
          />
        )}
      </div>
    </BookFaces>
  );

}

/** After saving or deleting an entry, back to the top: the message and the entry are there, not wherever the form was. */
function toTop() {
  // The pretend browser in screen tests can't scroll.
  if (!navigator.userAgent.includes('jsdom')) window.scrollTo({ top: 0 });
}
