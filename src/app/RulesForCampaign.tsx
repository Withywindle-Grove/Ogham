// Rules for this campaign (B15, ruled 2026-10-25; rebuilt 2026-11-02, lr-7, lr-8): the GM's Rules tab opens on it.
// The app's own settings sit in fixed topic groups (Characters · Time and calendar · Items and treasure · Table and
// players), folded with a count line ("3 settings · 1 changed"); then the attached packs' optional rules, one folded
// group per source with set-up step 3's rows (`RuleRow`, `RuleSourceGroup`, `RuleKeyCard`), editable in place
// with Undo; then Character fields. On a phone one group is open at a time, on a tablet any number. Optional rules
// keep their rules: a locked one explains on tap; a "warn" one asks first. Every change is logged. The foot holds
// Copy the set-up (cs-set-1: a plain-text summary on the clipboard, `setupText.ts`), Reset to the books' defaults and
// the screen's `foot` (Retire campaign…, lr-8). Drawn by the gallery's organism
// (RulesForThisCampaign).
//   Options-gates build order 5 (bq3-13): an add-on (`requires`) shows only once its parent has the choice it needs,
// and a change that hides one sets it back to its default in the same logged change (A1); a change that moves the
// setting's load method moves the campaign's too, so every load is read again (A3); a pack's presets open a preview,
// then apply at once with Undo (A8). Each of these is one `rules.setOptions`, and its Undo one more.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { changeCampaignSettings, SETTINGS_UNREAD_WORDS, type CampaignSettings as Settings } from '../core/campaignSettingsChange.ts';
import { encumbranceModeOf, ENCUMBRANCE_WORDS, ruleGroupPicksOf, startLevelFixedOf, withRuleGroupPick, type EncumbranceMode } from '../core/campaignSettings.ts';
import { copyText } from './clipboard.ts';
import { setupText } from './setupText.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Json } from '../core/database.types.ts';
import type { Db } from '../core/supabase.ts';
import { setPackOptions, type CampaignPack } from '../modules/library/campaignPacks.ts';
import type { Choices, OptionalRule } from '../modules/library/options.ts';
import {
  changedFirst,
  changesWith,
  choiceOf,
  countLine,
  decidedAbove,
  movesOf,
  offeredSources,
  presetChanges,
  ruleClashes,
  WHEN_WORDS,
  type ChoicesChange,
  type PresetPlan,
  type RuleMove,
  type RuleSource,
  choiceName,
} from '../modules/library/ruleGroups.ts';
import { bookDefault, isChanged, isGone, ownChoice } from '../modules/library/renamedChoices.ts';
import { goneWords, pickAgainWords } from '../modules/library/goneChoices.ts';
import { stackOrder } from '../modules/library/stack.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { Icon } from '../ui/icons.tsx';
import { RulesForThisCampaign, type RuleGroup } from '../ui/organisms.tsx';
import { InfoButton } from '../ui/parts.tsx';
import { tappedButton } from '../ui/refusal.tsx';
import { picksByPack } from '../modules/library/joinedPicks.ts';
import { pickMembers, supplementLayout, supplementRow, type PickMember } from '../modules/library/supplementList.ts';
import { kindsIn, pageAndWhen, settingChapters } from '../modules/library/settingChapters.ts';
import { charactersUsing, loadUsesWorld, partKeys, type UsesWorld } from '../modules/library/pieceUsers.ts';
import { adventureDefaults, withMoved, withoutKept, withPartAllowed, withPicks } from '../modules/library/campaignAllowed.ts';
import { inChapters, type SupplementPart } from '../modules/library/supplementParts.ts';
import { PickListRow, RuleKeyCard, RulePresetPreview, RulePresets, RuleRow, SupplementGroup } from '../ui/ruleRows.tsx';
import { SettingGroup } from '../ui/settingGroup.tsx';
import { loadInUse, loadMethodOf, loadStackOf, loadSwitchesOf } from './loadMethod.ts';
import { ruleBook } from './ruleBook.tsx';
import { usePhone } from './useWide.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { SavedBeside, useQuietSaved } from './QuietSaved.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { choicesIfStored, ownEntriesOf, packChoiceOf, ruleChoiceKeys, settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { kindredChanges, kindredChangeWords, kindredReading, kindredsOf } from '../modules/library/kindredLines.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { townTime } from './townRestRead.ts';
import { FIELDS_WORDS, FieldsEditor } from './FieldsEditor.tsx';
import { appRuleGroups, appRuleSetting, CompaniesAbout } from './appRules.tsx';
import { CalendarStartForm, StartTimeForm, StartTimeHeading, startWords } from './CalendarStart.tsx';
import { DawnAndDuskForm, dawnAndDuskWords } from './DawnAndDusk.tsx';
import { calendarStartOf, monthsOf, startIndex } from '../modules/expedition/clock.ts';
import { campaignUnits, DEFAULT_START_TIME, loadStartClock, setStartTime, startTimeOf, startTimeWords, type Clock } from '../modules/expedition/play.ts';
import { setDawnAndDusk, type Hours } from '../modules/expedition/dawnAndDusk.ts';
import { loadFieldDefinitions } from '../modules/characters/fields.ts';
import './EntryEditor.css';
import { entriesInPlay, fieldsAddedBy, withFieldsAdded } from '../modules/library/optionGate.ts';
import { scrollIntoViewOwn } from '../ui/ownScroll.ts';

/** An optional-rules group's id: one per attached pack (lr-7). */
const sourceGroup = (linkId: string) => `optional:${linkId}`;
/** The Character fields group's id (N20). */
const CHARACTER_FIELDS = 'fields';
/** A phone keeps one group open at a time (lr-7); the phone breakpoint of docs/06 Layouts. */
/** A change to a pack link's choices, applied to them as they stand when it runs (C3, C05). */
type ChoicesUpdate = (choices: Choices) => Choices;
/** A change to one pack link's choices. */
interface LinkUpdate {
  linkId: string;
  update: ChoicesUpdate;
}
/** A pack link's choices before and after a saved change. */
interface LinkSaved {
  linkId: string;
  before: Choices;
  after: Choices;
}
/** A saved change's Undo: each link's moved keys back as they were (a change saved since is kept). */
const undoOf = (saved: readonly LinkSaved[]): LinkUpdate[] => saved.map((s) => ({ linkId: s.linkId, update: (choices: Choices) => withMoved(choices, s.after, s.before) }));

/** A change to the allowed state when the campaign's rules couldn't be read first: nothing is saved. */
export const READ_FAILED_WORDS = SETTINGS_UNREAD_WORDS;

/** Reset to the books' defaults with nothing to reset: said from its button (page 92 part 2, ⚑ 10). */
export const AT_DEFAULTS_WORDS = "The optional rules are at the books' defaults already. Locked ones stay as chosen.";
/** Copy the set-up before the setting rules have opened: said from its button. */
export const NOT_OPEN_WORDS = "The setting rules haven't opened yet. Try again in a moment.";
export const RETIRED_WORDS = 'This campaign is retired: nothing in it can change. Bring it back to change its rules.';

export function RulesForCampaign({
  db,
  user,
  campaign,
  focus = 0,
  fieldsVersion = 0,
  fieldsFocus = 0,
  foot,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** Bumped by "Change rules for this campaign": opens the optional-rules groups (the first, on a phone). */
  focus?: number;
  /** Bumped when setting rules add character fields (a sheet layout), so the Character fields group follows. */
  fieldsVersion?: number;
  /** Bumped by the homebrew's "Edit character fields": opens Character fields, even with none yet. */
  fieldsFocus?: number;
  /** At the screen's foot, after Reset to the books' defaults: Retire campaign… (lr-8). */
  foot?: ReactNode;
}) {
  const single = usePhone();
  const [settings, setSettings] = useState<Settings | null>(null);
  // Character fields (N20, ruled 2026-10-28): a collapsible group here, shown only when the campaign has fields
  // (the rules name them), or when the GM asked to edit them.
  const [fieldCount, setFieldCount] = useState(0);
  const [fieldsChanged, setFieldsChanged] = useState(0);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  const [about, setAbout] = useState<'companies' | null>(null);
  // A rule that asks first (warn): the change waiting, named by the rule and its new choice.
  const [asking, setAsking] = useState<{ option: OptionalRule; choiceName: string; plan: OptionsPlan } | null>(null);
  const [preview, setPreview] = useState<{ plan: PresetPlan; options: OptionsPlan } | null>(null);
  const [resetting, setResetting] = useState<{ names: string[]; apply: () => void } | null>(null);
  // Copy the set-up's text, shown when the clipboard is out of reach (cs-set-1).
  const [byHand, setByHand] = useState<string | null>(null);
  // The clock, for the first day's start time (B13): whether it has moved decides if the start time can still move it.
  const [startClock, setStartClock] = useState<{ clock: Clock; moved: boolean } | 'unread' | null>(null);
  const here = useRef<HTMLDivElement>(null);
  const [unread, setUnread] = useState(false);
  // The packs' choices saves, one after another (C3): each reads the links' choices as the last one left them.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const toast = useToast();
  // Changes save at once; a quiet "Saved" beside the heading follows each, no toast (page 92 part 2, ⚑ 11).
  const quiet = useQuietSaved();
  // A refusal the app knows at once: the pop-up from the tapped button (page 92 part 2, ⚑ 10; 92-8).
  const blocked = useBlockedSheet();
  const refuse = (words: string, button?: Element | null) => blocked.explain(words, '', button);
  const logVersion = useLogVersion();

  useEffect(() => {
    let current = true;
    // A read that fails leaves the settings as last read (none yet: the screen says so, #2033). Never as "no
    // settings": every switch would stand at its default (#1984).
    void loadCampaignSettings(db, campaign.id).then((found) => {
      if (!current) return;
      setUnread(!found);
      if (found) setSettings(found);
    });
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => current && setSetting(found));
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, logVersion]);

  useEffect(() => {
    let current = true;
    void loadFieldDefinitions(db, campaign.id).then((found) => current && found && setFieldCount(found.length));
    return () => {
      current = false;
    };
  }, [db, campaign.id, logVersion, fieldsVersion, fieldsChanged]);

  // Who uses what (#328; sp-15): the campaign's characters as the GM reads them, read only when a supplement is attached
  // (its switches are the only readers). Unread, the rows and toasts name no one.
  const [usesWorld, setUsesWorld] = useState<UsesWorld | null>(null);
  const hasSupplement = setting?.packs.some((p) => p.parts) ?? false;
  useEffect(() => {
    if (!hasSupplement) return;
    let current = true;
    void loadUsesWorld(db, campaign.id).then((found) => current && setUsesWorld(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, hasSupplement, logVersion]);
  // The characters using any of these entries of a pack, by name, each once.
  const usersOf = (keys: readonly string[], packId: string): string[] => (usesWorld ? charactersUsing(keys, usesWorld, packId) : []);

  useEffect(() => {
    if (!settings) return;
    let current = true;
    void loadStartClock(db, campaign.id, campaignUnits(settings, setting?.rulesSets ?? [])).then((found) => current && setStartClock(found ?? 'unread'));
    return () => {
      current = false;
    };
  }, [db, campaign.id, settings, setting, logVersion]);

  // The homebrew's "Edit character fields": open the Character fields group, then bring it into view.
  const [fieldsAsked, setFieldsAsked] = useState(fieldsFocus);
  if (fieldsFocus !== fieldsAsked) {
    setFieldsAsked(fieldsFocus);
    setOpen((now) => (single ? [CHARACTER_FIELDS] : now.includes(CHARACTER_FIELDS) ? now : [...now, CHARACTER_FIELDS]));
  }
  useEffect(() => {
    if (fieldsFocus === 0) return;
    const group = document.getElementById(`rules-group-${CHARACTER_FIELDS}`);
    group?.querySelector('button')?.focus();
    scrollIntoViewOwn(group, { block: 'start' });
  }, [fieldsFocus]);

  // "Change rules for this campaign" (Setting rules): open the optional-rules groups (on a phone the first) and bring
  // them into view.
  useEffect(() => {
    if (focus === 0) return;
    let current = true;
    // Setting rules may have just changed (a pack added or updated): read them again first.
    forgetCampaignSetting(campaign.id);
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => {
      if (!current) return;
      setSetting(found);
      const sources = (found ? stackOrder(found.packs) : []).filter((link) => found!.all.some((e) => e.kind === 'option' && e.packId === link.packId)).map((link) => sourceGroup(link.id));
      setOpen(single ? sources.slice(0, 1) : sources);
      scrollIntoViewOwn(here.current, { block: 'start' });
    });
    return () => {
      current = false;
    };
    // `single` is read when asked, not followed: rotating the tablet doesn't reopen groups.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user.id, campaign.id, focus]);

  // The kindred abilities each rule gives (ka-1 to ka-6): the kindreds in play as the packs wrote them, the campaign's
  // choices with the pack keys (cl-1). Read once per setting: the rows draw on every render.
  // The kindreds in alphabetical order (Francis 2026-12-08, as creation's Kindred step): the stack decides between two of one name.
  const allowedKindreds = useMemo(
    () => (setting ? kindredsOf(entriesInPlay(setting.all), setting.racesAsWritten ?? [], stackOrder(setting.packs).map((link) => link.packId)) : []),
    [setting],
  );
  const kindreds = useMemo(
    () => (setting ? kindredReading(allowedKindreds, settledChoices(setting), (packId, optionId) => ruleChoiceKeys(setting, optionId, packId)) : null),
    [setting, allowedKindreds],
  );
  // What a change does to the allowed kindreds' abilities (ka-8), for the "Change <rule>?" pop-up: each kindred's
  // abilities read before the change and after the whole plan (the rule chosen and every add-on it moves). Words, or
  // '' when nothing is gained or lost.
  const kindredChangeText = (plan: OptionsPlan): string => {
    if (!setting || allowedKindreds.length === 0) return '';
    const read = (packs: readonly CampaignPack[]) => choicesIfStored(setting, packs);
    const after = setting.packs.map((pack) => {
      const change = plan.changes.find((c) => c.linkId === pack.id);
      return change ? { ...pack, optionChoices: withMoved(pack.optionChoices, change.previous, change.next) } : pack;
    });
    return kindredChangeWords(kindredChanges(allowedKindreds, read(setting.packs), read(after))).join(' ');
  };

  if (!settings) return unread ? <ErrorLine>Couldn't read the campaign's settings. Check your connection and try again.</ErrorLine> : null;
  const retired = !!campaign.retiredAt;

  // One of the app's own settings, changed on the settings as they stand now (#1984).
  async function changeSettings(changed: (now: Settings) => Record<string, unknown>) {
    if (retired) return;
    setBusy(true);
    const saved = await changeCampaignSettings(registry, db, user, campaign.id, changed);
    setBusy(false);
    if (saved.ok) {
      setSettings(saved.value);
      quiet.saved();
    } else toast({ text: saved.message, error: true });
  }
  const set = (key: string, value: Json) => changeSettings((now) => ({ ...now, [key]: value }));

  // The first day's start time (B13): the setting and, while the clock hasn't moved, the clock, in one logged change.
  async function saveStartTime(next: { hour: number; minute: number }, clock: Clock) {
    if (!settings || retired || busy) return;
    setBusy(true);
    const saved = await runCommand(registry, db, user, setStartTime, { campaignId: campaign.id, start: next, clock, units: campaignUnits(settings, setting?.rulesSets ?? []) });
    setBusy(false);
    if (saved.ok) {
      setSettings({ ...settings, startTime: { hour: next.hour, minute: next.minute } });
      setStartClock({ clock: saved.value, moved: false });
      quiet.saved();
    } else toast({ text: saved.message, error: true });
  }

  // Dawn and dusk (#2271, twn-53): the database keeps today's own hours beside the new ones, so the settings are read again.
  async function saveDawnAndDusk(hours: Hours) {
    if (retired) return refuse(RETIRED_WORDS);
    if (busy) return;
    setBusy(true);
    const saved = await runCommand(registry, db, user, setDawnAndDusk, { campaignId: campaign.id, hours });
    const now = saved.ok ? await loadCampaignSettings(db, campaign.id) : null;
    setBusy(false);
    if (!saved.ok) return toast({ text: saved.message, error: true });
    if (now) setSettings(now);
    quiet.saved();
  }

  // Packs' optional-rule choices and allowed state, and the load method when it moves (A3), in one logged change
  // (rules.setOptions). Every such save on this screen, a rule's or an allow switch's, waits for the one before and
  // applies its change to the links' choices read fresh (C3, C05; review of #400): a quick second tap of either kind
  // never undoes the first. Each link's choices before and after, or null when it did not save (a toast says why).
  function setOptions(updates: readonly LinkUpdate[], mode: EncumbranceMode | undefined): Promise<LinkSaved[] | null> {
    const run = saving.current.then(() => saveOptions(updates, mode));
    // A read or a save that threw: nothing saved, and the switch says so rather than doing nothing (cs-22).
    const settled = run.catch(() => {
      toast({ text: READ_FAILED_WORDS, error: true });
      return null;
    });
    saving.current = settled;
    return settled;
  }

  async function saveOptions(updates: readonly LinkUpdate[], mode: EncumbranceMode | undefined): Promise<LinkSaved[] | null> {
    if (updates.length === 0) return null;
    setBusy(true);
    try {
      const found = await loadCampaignSetting(db, user.id, campaign.id);
      const saved: LinkSaved[] = [];
      for (const { linkId, update } of updates) {
        const link = found?.packs.find((p) => p.id === linkId);
        // A link couldn't be read (gone, or no copy here): nothing saved.
        if (!link) {
          toast({ text: READ_FAILED_WORDS, error: true });
          return null;
        }
        saved.push({ linkId, before: link.optionChoices, after: update(link.optionChoices) });
      }
      const [first, ...others] = saved;
      const done = await runCommand(registry, db, user, setPackOptions, {
        campaignId: campaign.id,
        campaignPackId: first!.linkId,
        optionChoices: first!.after,
        others: others.map((c) => ({ campaignPackId: c.linkId, optionChoices: c.after })),
        ...(mode ? { encumbranceMode: mode } : {}),
      });
      if (!done.ok) {
        toast({ text: done.message, error: true });
        return null;
      }
      forgetCampaignSetting(campaign.id);
      if (mode) setSettings((now) => (now ? { ...now, encumbrance: { ...(typeof now.encumbrance === 'object' && now.encumbrance && !Array.isArray(now.encumbrance) ? now.encumbrance : {}), mode } } : now));
      setSetting(await loadCampaignSetting(db, user.id, campaign.id));
      return saved;
    } finally {
      setBusy(false);
    }
  }

  // Undo over confirm (lr-7): the change happens at once; Undo puts back what it moved (a new logged change). One rule
  // chosen that moves nothing else (`inPlace`) shows in its row: no toast, the quiet "Saved" (⚑ 11), its Undo in the log
  // (page 92 part 2, 92-7).
  // A change that moves other rules or the load method, a preset or the reset keeps its toast with Undo: what it
  // moves is out of sight (other rows, folded groups, every character's load).
  async function changeOptions(plan: OptionsPlan, text: string, inPlace = false) {
    const done = await setOptions(plan.changes.map((c) => ({ linkId: c.linkId, update: (choices: Choices) => withMoved(choices, c.previous, c.next) })), plan.mode?.next);
    if (!done) return;
    if (plan.pick) await pickPack(plan.pick.ruleKey, plan.pick.packId);
    if (inPlace && plan.moves.length <= 1 && !plan.mode) return quiet.saved();
    const undo = async () => {
      if ((await setOptions(undoOf(done), plan.mode?.previous)) && plan.pick) await pickPack(plan.pick.ruleKey, plan.pick.previous);
    };
    toast({ text, onUndo: () => void undo() });
  }

  // Which pack's rule counts for a topic (07 `ruleKey`; logged as a settings change); null leaves it to the order.
  const pickPack = (ruleKey: string, packId: string | null) => changeSettings((now) => withRuleGroupPick(now, ruleKey, packId));

  // The campaign's allowed state changed (C3, C05): saved at once, one rules.setOptions each, in the order tapped.
  const allowWith = (linkId: string, update: ChoicesUpdate): Promise<LinkSaved | null> => setOptions([{ linkId, update }], undefined).then((saved) => saved?.[0] ?? null);

  // A pick list's members allowed or not (C3, sp-11), each on its own pack's link: a member joining from another pack
  // (cl-2) is stored on its own (CL-1 B), all in one change. No toast (page 92 part 2, 92-6): the row's count changes
  // and glows; each change's Undo is in the log.
  const linkOf = (packId: string) => setting?.packs.find((p) => p.packId === packId)?.id ?? '';
  const picksOn = (members: readonly PickMember[], ids: readonly string[], link: CampaignPack, update: (choices: Choices, memberIds: string[]) => Choices): LinkUpdate[] =>
    picksByPack(members, ids, link.packId).map(({ packId, memberIds }) => ({ linkId: packId === link.packId ? link.id : linkOf(packId), update: (choices: Choices) => update(choices, memberIds) }));
  const allow = (link: CampaignPack, members: readonly PickMember[], ids: readonly string[], allowed: boolean): Promise<boolean> =>
    setOptions(picksOn(members, ids, link, (choices, memberIds) => withPicks(choices, memberIds, allowed)), undefined).then((saved) => saved !== null);

  // A GM toolkit or adventure article allowed or not (C05, sp-12; 56-3), an adventure's own rules on with it (sp-4): one
  // change. An on/off control (page 92 part 2, 92-6): no toast; its switch moves, its row glows once and, switched off,
  // says who uses it ("Used by 2 characters"); its Undo is in the log, or a second tap. On a retired campaign the
  // switch's change is refused in the centred pop-up: the Switch gives no button.
  function allowPart(link: CampaignPack, part: SupplementPart, allowed: boolean) {
    if (retired) return refuse(RETIRED_WORDS);
    const entries = ownEntriesOf(setting, link.packId);
    void allowWith(link.id, (choices) => withPartAllowed(choices, part, allowed, entries));
  }

  // The app's own rules in their topic groups, shared with campaign creation's App section (tf-7; appRules.tsx).
  const groups: RuleGroup[] = appRuleGroups(settings, { set: (key, value) => void set(key, value), onAboutCompanies: () => setAbout('companies'), rulesSets: setting?.rulesSets ?? [] });

  // The fixed Time and calendar group (ruled 2026-10-30), before Table and players: the first day's start time (B13,
  // ruled 2026-11-01), for every campaign; and the calendar start (ruled 2026-10-29; 04 calendarStart) when the
  // setting rules have a calendar: empty until set, prefilled from the pack's calendar.defaultStart; "Which season?"
  // on Scene can set it too.
  const units = campaignUnits(settings, setting?.rulesSets ?? []);
  const savedStart = startTimeOf(settings.startTime);
  const start = savedStart ?? DEFAULT_START_TIME;
  const months = monthsOf(setting?.calendar ?? null);
  const chosen = calendarStartOf(settings.calendarStart);
  const fallback = calendarStartOf(setting?.calendar?.defaultStart);
  const calendarSummary =
    months.length === 0
      ? null
      : chosen && startIndex(months, chosen)
        ? `Calendar starts ${startWords(months, chosen)}`
        : fallback && startIndex(months, fallback)
          ? `Calendar starts ${startWords(months, fallback)} (the setting's)`
          : 'Calendar start not set';
  const startSummary = savedStart ? `Starts at ${startTimeWords(savedStart)}` : `Starts at ${startTimeWords(start)} (the default)`;
  // Dawn and dusk stand only once the setting rules are read: the setting may have hours of its own.
  const day = setting && townTime(setting, settings);
  groups.splice(groups.findIndex((g) => g.id === 'table'), 0, {
    id: 'time',
    name: 'Time and calendar',
    rules: [],
    summary: [startSummary, calendarSummary, day && dawnAndDuskWords(day.hours, day.units)].filter(Boolean).join(', '),
    body: (
      <>
        <StartTimeHeading moved={startClock === null || startClock === 'unread' ? null : startClock.moved} />
        {startClock === null ? (
          <p className="start-line__said">Reading the clock…</p>
        ) : startClock === 'unread' ? (
          <ErrorLine>Couldn't read the clock. The start time is {startTimeWords(start)}; try again later to change it.</ErrorLine>
        ) : (
          <StartTimeForm
            key={`${start.hour}-${start.minute}-${startClock.moved}`}
            start={start}
            moved={startClock.moved}
            hoursInDay={Math.floor(units.day! / units.hour!)}
            minutesInHour={Math.floor(units.hour! / 60)}
            onSave={(next) => void saveStartTime(next, startClock.clock)}
          />
        )}
        {months.length > 0 && (
          <>
            <p className="start-line__heading start-line__heading--next">Calendar start</p>
            <CalendarStartForm
              key={`${chosen?.month ?? fallback?.month ?? 0}-${chosen?.day ?? fallback?.day ?? 0}`}
              months={months}
              start={chosen ?? fallback}
              onSave={(next) => void set('calendarStart', { month: next.month, day: next.day })}
            />
          </>
        )}
        {day && (
          <>
            <p className="start-line__heading start-line__heading--next">Dawn and dusk</p>
            <DawnAndDuskForm key={`${day.hours.dawn}-${day.hours.dusk}`} hours={day.hours} units={day.units} onSave={(hours) => void saveDawnAndDusk(hours)} />
          </>
        )}
      </>
    ),
  });

  // The app's own groups as they stand here, for Copy the set-up (cs-set-1).
  const appGroups = [...groups];

  // The attached packs' optional rules, one folded group per source after the topic groups (lr-7), top of the stack
  // first; the rows are set-up step 3's. A pack without optional rules says "none" and opens nothing.
  const links: CampaignPack[] = setting ? stackOrder(setting.packs) : [];
  // The rule sources from the setting's one builder (spec setting-in-play): each pack's own rules, a supplement drawn
  // as its group (C2; 56-3) with "Written for" (sp-9) and the classes and kindreds joining its pick lists (cl-2); an
  // option extending another pack's (of-1) on its base's row, its choices labelled by pack.
  const built = setting?.ruleSources ?? [];
  const linkByPack = new Map(links.map((link) => [link.packId, link]));
  const stored: (RuleSource & { link: CampaignPack })[] = built.flatMap((source) => {
    const link = linkByPack.get(source.packId);
    return link ? [{ ...source, link }] : [];
  });
  // Each rule at the choice the campaign uses: the one that names how load counts follows the campaign's own setting
  // (#2100, loadMethod.ts); `loadUnmet` are such rules with no choice that says it.
  const entriesOf = (packId: string) => setting?.all.filter((e) => e.packId === packId) ?? [];
  const groupPicks = ruleGroupPicksOf(settings);
  const campaignLoad = encumbranceModeOf(settings);
  const { sources, unmet: loadUnmet } = loadInUse(stored, entriesOf, groupPicks, campaignLoad);
  // The rules on offer (A1): an add-on whose parent hasn't the choice it needs is hidden, at its default.
  const shown = offeredSources(sources);
  // The classes and kindreds any attached pack allows, as the campaign reads them: a list's "nobody can make a
  // character" counts every pack ("Count every pack", ruled 4 December).
  const kindsAllowed = kindsIn(entriesInPlay(setting?.all ?? []));
  // A `ruleKey` clash: one callout before the sources, "Decided above" in their rows; the winner is the GM's pick
  // (`settings.ruleGroups`), else the pack on top (one choice per group, 07; built in #283).
  const clashes = ruleClashes(shown, groupPicks);
  // The choice a row's kindred line reads as current (ka-5): the row's own; on a row "Decided above", that pack's own
  // choice in force (`packChoiceOf`, from the settled choices; Francis 2026-12-08), so the line says what is in play now.
  const lineCurrent = (source: RuleSource, option: OptionalRule): string =>
    (setting && decidedAbove(clashes, source.packId, option) ? packChoiceOf(setting, option.id, source.packId) : undefined) ?? choiceOf(option, source.choices);
  // The rules whose stored choice their pack no longer has (#2634; 134-4), by pack, read as stored; one that another pack
  // decides asks nothing. The choice that counts until the GM picks is the one the row reads as in use.
  const storedIn = (packId: string): Choices => stored.find((s) => s.packId === packId)?.choices ?? {};
  const goneIn = new Map(shown.map((s) => [s.packId, new Set(s.rules.filter((r) => isGone(r, storedIn(s.packId)) && !decidedAbove(clashes, s.packId, r)).map((r) => r.id))]));
  const goneHere = (packId: string, option: OptionalRule) => goneIn.get(packId)?.has(option.id) ?? false;
  const goneLine = (source: RuleSource, option: OptionalRule, choices = option.choices) =>
    goneHere(source.packId, option) ? goneWords(loadUnmet.includes(option.id) ? ENCUMBRANCE_WORDS[campaignLoad].name : choiceName({ ...option, choices }, choiceOf(option, source.choices))) : undefined;
  // A locked rule opens again for the one pick that replaces a choice its pack no longer has.
  const whyBlocked = (option: OptionalRule, packId: string) => (retired ? RETIRED_WORDS : option.changeLater === 'lock' && !goneHere(packId, option) ? `${option.name} can't change once the campaign has started.` : undefined);

  // A change of choices as it would be saved: each pack's (an add-on it hides back to its default, A1), the rules it
  // moves, and the load method when the setting's moves with it (A3: read as at set-up, loadMethod.ts).
  // `picks`: the topics' packs as the change leaves them; `asked`: the GM chose the load method's own rule, so the
  // campaign takes what it gives even where the packs' choices give the same as before (#2100).
  function planOf(changes: readonly ChoicesChange[], picks = groupPicks, asked = false): OptionsPlan {
    const linkOf = new Map(sources.map((s) => [s.packId, s.link.id]));
    const before = loadMethodOf(loadStackOf(sources, entriesOf, groupPicks));
    const after = loadMethodOf(loadStackOf(sources.map((s) => ({ ...s, choices: changes.find((c) => c.packId === s.packId)?.next ?? s.choices })), entriesOf, picks));
    const current = campaignLoad;
    return {
      changes: changes.map((c) => ({ linkId: linkOf.get(c.packId)!, previous: c.previous, next: c.next })),
      moves: movesOf(sources, changes),
      mode: (asked || before !== after) && after !== current ? { previous: current, next: after } : null,
    };
  }

  // The toast's words: each rule moved ("Cantrips: Off · Read magic cantrip: Off"), then the load method.
  const planWords = (plan: OptionsPlan) =>
    [...plan.moves.map((m) => `${m.name}: ${m.to}`), ...(plan.mode ? [`Load method: ${ENCUMBRANCE_WORDS[plan.mode.next].name}`] : [])].join(', ');

  function chooseOption(link: CampaignPack, option: OptionalRule, choiceId: string, button?: Element | null, pick?: OptionsPlan['pick']) {
    const why = whyBlocked(option, link.packId);
    if (why) return refuse(why, button);
    const inUse = sources.find((s) => s.packId === link.packId)?.choices ?? link.optionChoices;
    // A choice the pack no longer has is read as stored, so that picking the one that counts until then is saved too.
    const gone = goneHere(link.packId, option);
    const kept = ownChoice(storedIn(link.packId), option.id);
    const choices = gone ? { ...Object.fromEntries(Object.entries(inUse).filter(([id]) => id !== option.id)), ...(kept === undefined ? {} : { [option.id]: kept }) } : inUse;
    const same = choiceId === choiceOf(option, choices);
    const picks = pick ? { ...groupPicks, [pick.ruleKey]: pick.packId } : groupPicks;
    const forLoad = loadUnmet.includes(option.id) || (pick !== undefined && loadSwitchesOf(loadStackOf(sources, entriesOf, picks)).includes(option.id));
    if (busy || (same && !forLoad && !pick && !gone)) return;
    const next = { ...choices, [option.id]: choiceId };
    const changes = changesWith(gone ? sources.map((s) => (s.packId === link.packId ? { ...s, choices } : s)) : sources, { [link.packId]: next });
    // The choice the pack has already, chosen so that the campaign counts load its way: only the load method moves.
    const plan: OptionsPlan = { ...planOf(changes.length > 0 ? changes : [{ packId: link.packId, previous: choices, next }], picks, forLoad), pick };
    if (changes.length === 0 && !plan.mode) {
      if (pick) void pickPack(pick.ruleKey, pick.packId);
      return;
    }
    // The rule chosen first in the words, then what moves with it.
    plan.moves.sort((a, b) => Number(b.ruleId === option.id) - Number(a.ruleId === option.id));
    // "Asks first" (warn), for the rule or any add-on it moves: the preview, then the change with Undo.
    const warns = (plan.mode !== null && option.changeLater === 'warn') || plan.moves.some((m) => sources.find((s) => s.packId === m.packId)?.rules.find((r) => r.id === m.ruleId)?.changeLater === 'warn');
    const named = plan.moves.find((m) => m.ruleId === option.id)?.to ?? choiceName(option, choiceId);
    if (warns) return setAsking({ option, choiceName: named, plan });
    void changeOptions(plan, planWords(plan), true);
  }

  // A pack's preset (A8): its preview first (05: a preview and a confirm), then at once with Undo.
  function openPreset(packId: string, presetId: string, button: Element) {
    if (retired) return refuse(RETIRED_WORDS, button);
    if (busy) return;
    const plan = presetChanges(sources, packId, presetId, { attaching: false });
    if (plan) setPreview({ plan, options: planOf(plan.changes) });
  }

  // A supplement's row says its own source line and names a pick-one's first choice by the setting (C2, C10).
  const rowOf = (source: (typeof sources)[number], option: OptionalRule, own: { source?: string; choices?: OptionalRule['choices']; defaultChoice?: string; chapter?: 'tablet' | 'phone' } = {}) => (
    <RuleRow
      key={option.id}
      name={option.name}
      about={withFieldsAdded(option.notes, fieldsAddedBy(setting?.all ?? [], option.id))}
      book={ruleBook(source.ruleWords?.[option.id], option.name, withFieldsAdded('', fieldsAddedBy(setting?.all ?? [], option.id)))}
      source={[
        own.source ?? [source.shortName, option.source, WHEN_WORDS[option.changeLater]].filter(Boolean).join(', '),
        loadUnmet.includes(option.id) ? `This campaign counts load another way: ${ENCUMBRANCE_WORDS[campaignLoad].name}` : '',
      ]
        .filter(Boolean)
        .join('. ')}
      choices={own.choices ?? option.choices}
      gone={goneLine(source, option, own.choices)}
      current={goneHere(source.packId, option) ? '' : loadUnmet.includes(option.id) ? ENCUMBRANCE_WORDS[campaignLoad].name : choiceOf(option, source.choices)}
      defaultChoice={own.defaultChoice ?? bookDefault(option)}
      decided={decidedAbove(clashes, source.packId, option, loadUnmet)}
      manual={option.manual}
      chapter={own.chapter}
      pageAndWhen={pageAndWhen(option)}
      gives={kindreds?.lines(source.packId, { id: option.id, name: option.name, choices: own.choices ?? option.choices }, lineCurrent(source, option))}
      blocked={whyBlocked(option, source.packId)}
      onBlocked={refuse}
      onChoose={(choiceId) => chooseOption(source.link, option, choiceId)}
    />
  );
  const clashCallouts =
    clashes.length > 0 ? (
      <>
        {clashes.map((clash) => (
          // tf-1: every pack's choices under its name; one tap sets that choice and picks that pack for the group.
          <RuleKeyCard
            key={clash.ruleKey}
            topic={clash.topic}
            gone={goneLine(clash.winner.source, clash.winner.rule)}
            packs={clash.offers.map((offer) => ({
              label: offer.source.shortName,
              choices: offer.rule.choices,
              ticked: offer === clash.winner && !loadUnmet.includes(offer.rule.id) && !goneHere(offer.source.packId, offer.rule) ? offer.choiceId : null,
              onPick: (choiceId: string, button: Element) => {
                const why = whyBlocked(offer.rule, offer.source.packId);
                if (why) return refuse(why, button);
                const previous = groupPicks[clash.ruleKey] ?? null;
                // The pick waits for the choice's own save, or for the GM's yes where the rule asks first.
                const pick = previous === offer.source.packId ? undefined : { ruleKey: clash.ruleKey, packId: offer.source.packId, previous };
                chooseOption(sources.find((s) => s.packId === offer.source.packId)!.link, offer.rule, choiceId, button, pick);
              },
            }))}
          />
        ))}
      </>
    ) : undefined;
  shown.forEach((source, index) => {
    const changedCount = changedFirst(source.rules, source.choices).changed.length;
    const presets = <RulePresets presets={source.presets ?? []} onOpen={(presetId, button) => openPreset(source.packId, presetId, button)} />;
    // A setting, or an add-on to one, draws in the book's chapters (57-1; Q3 of the sitting of 4 December), read before
    // its hidden follow-ups are left out: they count.
    const tree = inChapters(source) ? settingChapters(sources, source.packId, { kindsAllowed }) : null;
    if (tree) {
      groups.push({
        id: sourceGroup(source.link.id),
        name: source.name,
        rules: [],
        lead: index === 0 ? clashCallouts : undefined,
        supplement: (
          <SettingGroup
            title={source.name}
            tree={tree}
            gone={goneIn.get(source.packId)}
            top={presets}
            phone={single}
            ruleRow={(row) => rowOf(source, row.rule, { source: row.line, chapter: single ? 'phone' : 'tablet' })}
            pickList={(row) => {
              if (!source.supplement) return null;
              const members = pickMembers(row.group, { ...source, supplement: source.supplement }, (key, packId) => usersOf([key], packId ?? source.packId));
              return {
                members,
                blocked: retired ? RETIRED_WORDS : undefined,
                onBlocked: refuse,
                onChange: (ids, allowed) => allow(source.link, members, ids, allowed),
              };
            }}
            adventureRule={(item) => rowOf(source, item.rule, supplementRow(item, source, shown))}
            onAllowPart={(part, allowed) => allowPart(source.link, part, allowed)}
            partUsers={(part) => usersOf(partKeys(source.supplement?.entries ?? [], part.id), source.packId)}
          />
        ),
      });
      return;
    }
    // A supplement (a pack with parts) draws as its group, its kinds folded until the GM opens them (C2; 56-3).
    const layout = supplementLayout(source);
    if (layout) {
      groups.push({
        id: sourceGroup(source.link.id),
        name: source.name,
        rules: [],
        lead: index === 0 ? clashCallouts : undefined,
        supplement: (
          <SupplementGroup
            title={source.name}
            layout={layout}
            gone={goneIn.get(source.packId)}
            top={presets}
            ruleRow={(item) => rowOf(source, item.rule, supplementRow(item, source, shown))}
            onAllowPart={(part, allowed) => allowPart(source.link, part, allowed)}
            partUsers={(part) => usersOf(partKeys(source.supplement?.entries ?? [], part.id), source.packId)}
            pickRow={(item) => {
              const members = source.supplement ? pickMembers(item.group, { ...source, supplement: source.supplement }, (key, packId) => usersOf([key], packId ?? source.packId)) : [];
              return (
                <PickListRow
                  name={item.group.name}
                  members={members}
                  blocked={retired ? RETIRED_WORDS : undefined}
                  onBlocked={refuse}
                  onChange={(ids, allowed) => allow(source.link, members, ids, allowed)}
                />
              );
            }}
          />
        ),
      });
      return;
    }
    groups.push({
      id: sourceGroup(source.link.id),
      name: `Optional rules: ${source.name}`,
      rules: [],
      lead: index === 0 ? clashCallouts : undefined,
      source: {
        count: countLine(source.rules.length, changedCount),
        rows: source.rules.map((option) => ({ id: option.id, changed: isChanged(option, source.choices), row: rowOf(source, option) })),
        top: presets,
        again: pickAgainWords(source.rules, goneIn.get(source.packId)),
      },
    });
  });

  // Character fields, after the optional rules (N20; lr-7): only when the campaign has fields, or the GM asked to
  // edit them (the homebrew's "Edit character fields"), or there are no setting rules at all (then the GM's fields
  // are the only way to describe a character).
  if (fieldCount > 0 || fieldsFocus > 0 || (setting !== null && setting.packs.length === 0)) {
    groups.push({
      id: CHARACTER_FIELDS,
      name: 'Character fields',
      rules: [],
      info: <InfoButton label="character fields" onOpen={() => blocked.explain('Character fields', `${FIELDS_WORDS.about} ${FIELDS_WORDS.move}`, tappedButton())} />,
      summary: fieldCount === 0 ? 'None yet' : fieldCount === 1 ? '1 field' : `${fieldCount} fields`,
      // Character fields save at once too: the same quiet "Saved" (page 92 part 2, ⚑ 11).
      body: (
        <FieldsEditor
          key={fieldsVersion}
          db={db}
          user={user}
          campaign={campaign}
          onChanged={() => {
            setFieldsChanged((n) => n + 1);
            quiet.saved();
          }}
        />
      ),
    });
  }

  // Reset to the books' defaults (lr-6, lr-7): locked rules, and those their book leaves open (`noDefault`, brl-5), stay as chosen; rules that ask first are named, and it
  // asks; then it happens at once with Undo.
  function resetToDefaults(button: Element) {
    if (retired) return refuse(RETIRED_WORDS, button);
    if (busy) return;
    const edits: Record<string, Choices> = {};
    for (const { packId, rules, choices, supplement } of sources) {
      // An adventure's own rules go back to on, as they start with it (sp-4; #446).
      const starts = adventureDefaults(choices, supplement?.parts ?? [], supplement?.entries ?? []);
      const open = rules.filter((r) => r.changeLater !== 'lock' && !r.noDefault);
      const next = withoutKept(choices, open.map((o) => o.id));
      for (const o of open) {
        const start = starts[o.id] ?? o.defaultChoice;
        if (choiceOf(o, choices) !== start || goneHere(packId, o)) next[o.id] = start;
      }
      edits[packId] = next;
    }
    const plan = planOf(changesWith(sources, edits));
    if (plan.changes.length === 0) return refuse(AT_DEFAULTS_WORDS, button);
    const apply = () => void changeOptions(plan, "Optional rules reset to the books' defaults");
    const names = plan.moves.filter((m) => sources.find((s) => s.packId === m.packId)?.rules.find((r) => r.id === m.ruleId)?.changeLater === 'warn').map((m) => m.name);
    if (names.length > 0) setResetting({ names, apply });
    else apply();
  }
  const hasOptions = shown.some((s) => s.rules.length > 0);

  // Copy the set-up (cs-set-1): a plain-text summary on the clipboard, with a toast (the clipboard is out of sight:
  // page 92 part 2 keeps it); a read, so no command and no log line. Where the clipboard is out of reach (plain http,
  // an older browser) the summary opens to copy by hand.
  async function copySetup(button: Element) {
    // Before the setting rules have opened, the summary would leave out the packs: say so, from the button.
    if (!setting) return refuse(NOT_OPEN_WORDS, button);
    const text = setupText({
      campaignName: campaign.name,
      packs: links.map((link) => ({ name: link.name, version: link.version })),
      appGroups,
      fixedLevel: startLevelFixedOf(settings),
      sources: shown,
      clashes,
      otherWay: { ruleIds: loadUnmet, words: ENCUMBRANCE_WORDS[campaignLoad].name },
    });
    if (await copyText(text)) toast({ text: 'Set-up copied' });
    else setByHand(text);
  }

  function change(ruleId: string, value: string) {
    if (busy) return;
    void set(...appRuleSetting(ruleId, value));
  }
  const askingKindreds = asking ? kindredChangeText(asking.plan) : '';

  return (
    // The standard look (#2509): the page's typeface, for its pop-ups too; one raised tile, its buttons under it.
    <BookFaces>
      <div ref={here} className="campaign-rules__screen">
        <SavedBeside heading={<SectionHeading level={2}>Rules for this campaign</SectionHeading>} shown={quiet.shown} />
        {/* A rule's ⓘ and its choices: the sheet from the foot on a phone (55-9, approved 2026-11-30); from 700 px a
            centred card fitted to its content, as every card (pw-1). */}
        <SheetScope.Provider value>
          <RulesForThisCampaign groups={groups} onChange={change} open={open} onOpen={setOpen} single={single} />
        </SheetScope.Provider>
        {/* The foot (lr-8): Copy the set-up (cs-set-1), Reset to the books' defaults when there are optional rules, then
            Retire campaign…. */}
        <div className="campaign-rules__foot">
          <button type="button" className="button-secondary" onClick={(event) => void copySetup(event.currentTarget)}>
            Copy the set-up
          </button>
          {/* #1133 c, R3-19: Reset takes the turned-back arrow; no icon in the set fits Copy the set-up. */}
          {hasOptions && (
            <button type="button" className="button-secondary" onClick={(event) => resetToDefaults(event.currentTarget)}>
              <Icon name="anticlockwise-rotation" size={20} />
              Reset to the books' defaults
            </button>
          )}
          {foot}
        </div>
        {blocked.sheet}
        {about === 'companies' && (
          <CompaniesAbout onClose={() => setAbout(null)} />
        )}
        {asking && (
          <Dialog label={`Change ${asking.option.name}?`} onClose={() => setAsking(null)}>
            <p className="reading">Changing it mid-campaign can leave characters and items out of step with the new rule. {asking.option.notes}</p>
            {alsoLines(asking.plan, asking.option.id).map((line) => (
              <p key={line} className="reading">
                {line}
              </p>
            ))}
            {/* Who gains and loses abilities (ka-8, 73-A3): one paragraph, gains first, never cut; none when nothing changes. */}
            {askingKindreds && <p className="reading">{askingKindreds}</p>}
            {/* Icons left of the words (#1133 c, R3-20). */}
            <div className="dialog__actions">
              <button type="button" className="button-secondary button-secondary--small" onClick={() => setAsking(null)}>
                <Icon name="cancel" size={20} />
                Not now
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  const { plan } = asking;
                  setAsking(null);
                  void changeOptions(plan, planWords(plan));
                }}
              >
                <Icon name="check-mark" size={20} />
                Change to {asking.choiceName}
              </button>
            </div>
          </Dialog>
        )}
        {preview && (
          <RulePresetPreview
            name={preview.plan.preset.name}
            notes={preview.plan.preset.notes}
            moves={preview.plan.moves}
            also={alsoLines(preview.options, null)}
            kept={preview.plan.kept}
            onClose={() => setPreview(null)}
            onUse={() => void changeOptions(preview.options, `${preview.plan.preset.name}: ${preview.plan.moves.length === 1 ? '1 rule' : `${preview.plan.moves.length} rules`} changed`)}
          />
        )}
        {byHand !== null && (
          <Dialog label="The set-up" onClose={() => setByHand(null)}>
            <p className="reading">Couldn't copy it here. Select the text below and copy it by hand.</p>
            <pre className="campaign-rules__setup">{byHand}</pre>
            <div className="dialog__actions">
              <button type="button" className="button-primary" onClick={() => setByHand(null)}>
                Done
              </button>
            </div>
          </Dialog>
        )}
        {resetting && (
          <Dialog label="Reset to the books' defaults?" onClose={() => setResetting(null)}>
            <p className="reading">
              This changes {resetting.names.join(', ')}. Changing {resetting.names.length === 1 ? 'it' : 'them'} mid-campaign can affect characters and
              records made under the old rule.
            </p>
            {/* Icons left of the words (#1133 c, R3-21). */}
            <div className="dialog__actions">
              <button type="button" className="button-secondary button-secondary--small" onClick={() => setResetting(null)}>
                <Icon name="cancel" size={20} />
                Not now
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  const { apply } = resetting;
                  setResetting(null);
                  apply();
                }}
              >
                <Icon name="anticlockwise-rotation" size={20} />
                Reset
              </button>
            </div>
          </Dialog>
        )}
      </div>
    </BookFaces>
  );
}

/** A change of optional rules as it is saved (one `rules.setOptions`): each link's choices before and after, the rules
 * it moves, and the campaign's load method when it moves (A3). */
interface OptionsPlan {
  changes: { linkId: string; previous: Choices; next: Choices }[];
  moves: RuleMove[];
  mode: { previous: EncumbranceMode; next: EncumbranceMode } | null;
  /** The pack whose rule counts for a topic from now on, chosen with the change on the topic's card. */
  pick?: { ruleKey: string; packId: string; previous: string | null };
}

/**
 * The lines a preview adds about what else moves: each add-on the change sets back ("Read magic cantrip goes back to
 * Off: it needs Cantrips."), then the load method ("The load method becomes Slots: every character's load is read
 * again."). `own` is the rule the GM chose, left out.
 */
function alsoLines(plan: OptionsPlan, own: string | null): string[] {
  const others = own ? plan.moves.filter((m: RuleMove) => m.ruleId !== own) : [];
  return [
    ...others.map((m) => `${m.name} goes back to ${m.to} with it.`),
    ...(plan.mode ? [`The load method becomes ${ENCUMBRANCE_WORDS[plan.mode.next].name}: every character's load is read again.`] : []),
  ];
}
