// A new campaign's step 3 on the creation step shell (docs/05 "Creating a campaign", 06 Components: Optional rules list;
// ruling lr-6, 2026-11-02; mockup library/03-campaign-rules). The shell and the rule rows are shared parts; this file
// only lays them out. Step 2 is CampaignSetupSteps.tsx.
//   SetupRulesStep (step 3): a `ruleKey` clash as one callout at the top (choosing from it picks that pack for the
//     group: one choice per group, 07); one folded group per source, an add-on shown only once its parent has the
//     choice it needs (A1; choosing the parent off sets it back too), a pack's presets first in its group (A8); a setting
//     with parts in the book's chapters, the first open, its core rules left out (57-3); the Encumbrance row; Reset to
//     the books' defaults (quiet, with Undo); Create campaign the one accent.
import { useState } from 'react';
import { possessive } from '../core/nameWords.ts';
import { changeRule, type Choices } from '../modules/library/options.ts';
import {
  changedFirst,
  changesWith,
  choiceOf,
  countLine,
  decidedAbove,
  offeredSources,
  presetChanges,
  ruleClashes,
  setupOrder,
  WHEN_WORDS,
  type ChoicesChange,
  type PresetPlan,
  type RuleGroupPicks,
  type RuleSource,
} from '../modules/library/ruleGroups.ts';
import { bookDefault, isChanged, pickedChoice } from '../modules/library/renamedChoices.ts';
import { pageAndWhen, settingChapters } from '../modules/library/settingChapters.ts';
import { rulesAsked, rulesLeftToPick, topicsLeft } from '../modules/library/leftToPick.ts';
import type { KindredReading } from '../modules/library/kindredLines.ts';
import { CreationStep } from '../ui/creation.tsx';
import { picksByPack } from '../modules/library/joinedPicks.ts';
import { pickMembers, supplementLayout, supplementRow, type PickMember } from '../modules/library/supplementList.ts';
import { inChapters, type SupplementPart } from '../modules/library/supplementParts.ts';
import type { PickOf } from '../modules/library/supplementGroups.ts';
import { PickListRow, RuleKeyCard, RulePresetPreview, RulePresets, RuleRow, RuleGroupTile, RuleSourceGroup, SupplementGroup, type RuleChoice } from '../ui/ruleRows.tsx';
import { SettingGroup } from '../ui/settingGroup.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { RulesForThisCampaign, type RuleGroup } from '../ui/organisms.tsx';
import { PickFirst } from './PickFirst.tsx';
import { ruleBook } from './ruleBook.tsx';
import { usePhone } from './useWide.ts';

const RULES_HELP =
  "Each pack's switches start at the book's default, so you can leave them all. Change one only when your table plays it " +
  "differently. A rule that can't change once the campaign starts is worth a look now.";

/** The same while a book leaves rules open (PB2): those have no default. */
const RULES_HELP_OPEN =
  'A rule with nothing picked has no default in its book, so pick one for each. Every other switch starts at the ' +
  "book's default, so you can leave those. Change one only when your table plays it differently. A rule that can't change " +
  'once the campaign starts is worth a look now.';

/** Step 3's line under its title: with settings in chapters, page 57's, which says where their core rules are (57-3). */
function rulesGuide(settings: readonly string[], phone: boolean, open: boolean): string {
  if (settings.length === 0 && open) return 'Pick the rules your table plays. The rest stays as the book says.';
  if (settings.length === 0) return "Each pack's switches, with its own default on. Change what you like; the rest stays as the book says.";
  // Page 57 names the one setting; with two, its short line.
  if (phone || settings.length > 1) return 'Pick the rules your table plays. Core rules are always on.';
  return `Pick the rules your table plays. ${possessive(settings[0]!)} core rules are always on; read them later on the Rules tab.`;
}

/** The Encumbrance row (ruled 2026-10-24): the modes the setting rules give data for; app-wide, so its own row. */
export interface EncumbranceRow {
  choices: RuleChoice[];
  current: string;
  defaultChoice: string;
  about: string;
  onChoose: (mode: string) => void;
}

/** The changed count over every source's rules on offer (A1: a hidden add-on is at its default), for the hint. */
export const changedTotal = (sources: readonly RuleSource[]) => offeredSources(sources).reduce((n, s) => n + changedFirst(s.rules, s.choices).changed.length, 0);

export function SetupRulesStep({
  sources,
  kindsAllowed,
  kindreds,
  noPacks,
  encumbrance,
  onChoices,
  onAllow,
  onAllowPart,
  picks = {},
  onPick,
  onReset,
  onBack,
  onCreate,
  busy,
  counter,
  app,
}: {
  /** The picked packs, in the order picked, each with its rules and choices. */
  sources: RuleSource[];
  /**
   * The classes and kindreds any picked pack allows (`kindsAllowed`, settingChapters.ts), those without parts among
   * them: a list's "nobody can make a character" counts every pack ("Count every pack", ruled 4 December).
   */
  kindsAllowed?: ReadonlySet<PickOf>;
  /** The kindred abilities each rule gives (ka-6): the picked packs' allowed kindreds and draft choices (`setupKindredReading`). */
  kindreds?: KindredReading;
  /** True when no pack was picked. */
  noPacks: boolean;
  /**
   * The app's own Encumbrance row; left out while a pack's option moves the load method (that option is the one switch
   * for how load is carried, 2026-10-24; gate check 4).
   */
  encumbrance?: EncumbranceRow;
  onChoices: (packId: string, choices: Choices) => void;
  /** A pick list's members allowed or not (C3, sp-11), applied to the pack's choices as they stand when it runs. */
  onAllow?: (packId: string, memberIds: readonly string[], allowed: boolean) => void;
  /** A GM toolkit or adventure article allowed or not (C05, sp-12), applied to the pack's choices as they stand when it runs (sp-4 with it). */
  onAllowPart?: (packId: string, part: SupplementPart, allowed: boolean) => void;
  /** The GM's picks for the `ruleKey` groups (which pack's rule counts), and choosing from a clash callout makes one. */
  picks?: RuleGroupPicks;
  onPick?: (ruleKey: string, packId: string) => void;
  onReset: () => void;
  onBack: () => void;
  onCreate: () => void;
  busy: boolean;
  counter: { at: number; of: number };
  /**
   * The app's own rules (tf-7): the App section at the top, folded like a pack, with the same rows as Rules for this
   * campaign (its topic groups' rules in one group).
   */
  app?: { groups: RuleGroup[]; onChange: (ruleId: string, value: string) => void };
}) {
  const toast = useToast();
  const phone = usePhone();
  // The rules on offer (A1): an add-on whose parent hasn't the choice it needs isn't shown (and is at its default).
  const shown = offeredSources(sources);
  const withRules = shown.filter((s) => s.rules.length > 0);
  const [open, setOpen] = useState<string[]>(() => (withRules[0] ? [withRules[0].packId] : []));
  // A pick list's change, each member on its own pack: one joining from another pack (cl-2) on its own (CL-1 B).
  const allowEach = (members: readonly PickMember[], packId: string, ids: readonly string[], allowed: boolean) => {
    for (const each of picksByPack(members, ids, packId)) onAllow?.(each.packId, each.memberIds, allowed);
  };
  const [preview, setPreview] = useState<PresetPlan | null>(null);
  const clashes = ruleClashes(setupOrder(shown.map((s) => ({ ...s, id: s.packId }))), picks);
  const openTopics = topicsLeft(clashes);

  const apply = (changes: readonly ChoicesChange[], use: 'next' | 'previous') => {
    for (const change of changes) onChoices(change.packId, change[use]);
  };
  // One choice; an add-on it hides goes back to its default with it (A1).
  const choose = (source: RuleSource, ruleId: string, choiceId: string) => {
    const full = sources.find((s) => s.packId === source.packId) ?? source;
    const result = changeRule(full.rules, full.choices, ruleId, choiceId, { attaching: true });
    if (result.ok) apply(changesWith(sources, { [full.packId]: result.choices }), 'next');
  };
  // A supplement's row says its own source line and names a pick-one's first choice by the setting (C2, C10).
  const row = (source: RuleSource, rule: RuleSource['rules'][number], own: { source?: string; choices?: RuleChoice[]; defaultChoice?: string; chapter?: 'tablet' | 'phone'; asked?: boolean } = {}) => {
    // A rule its book leaves open shows what was picked, never the default that `choiceOf` falls back on (PB1).
    const current = rule.noDefault ? (pickedChoice(rule, source.choices) ?? '') : choiceOf(rule, source.choices);
    return (
      <RuleRow
        key={own.asked ? `${source.packId}:${rule.id}` : rule.id}
        name={rule.name}
        about={rule.notes}
        book={ruleBook(source.ruleWords?.[rule.id], rule.name)}
        source={own.source ?? [source.shortName, rule.source, WHEN_WORDS[rule.changeLater]].filter(Boolean).join(', ')}
        choices={own.choices ?? rule.choices}
        current={current}
        asked={own.asked}
        defaultChoice={own.defaultChoice ?? bookDefault(rule)}
        decided={decidedAbove(clashes, source.packId, rule, openTopics)}
        manual={rule.manual}
        chapter={own.chapter}
        pageAndWhen={pageAndWhen(rule)}
        // On a row "Decided above" too, the pack's own draft choice (Francis 2026-12-08): the line says what is in play now.
        gives={kindreds?.lines(source.packId, { id: rule.id, name: rule.name, choices: own.choices ?? rule.choices }, current)}
        onChoose={(choiceId) => choose(source, rule.id, choiceId)}
      />
    );
  };
  const total = changedTotal(sources);
  // The rules whose books prefer no choice (PB2, page 107): asked at the top, and not in their packs' groups below.
  const asked = rulesAsked(shown, clashes);
  const left = rulesLeftToPick(sources, picks).length;
  const askedOf = (packId: string) => new Set(asked.filter((a) => a.source.packId === packId).map((a) => a.rule.id));
  const below = shown.map((source) => {
    const above = askedOf(source.packId);
    return above.size === 0 ? source : { ...source, rules: source.rules.filter((r) => !above.has(r.id)) };
  });
  // The settings in the book's chapters, read before their hidden follow-ups are left out: they count.
  const trees = new Map(shown.filter(inChapters).flatMap((source) => {
    const tree = settingChapters(sources, source.packId, { setUp: true, leaveOut: askedOf(source.packId), ...(kindsAllowed ? { kindsAllowed } : {}) });
    return tree ? [[source.packId, tree] as const] : [];
  }));

  return (
    <CreationStep
      title="Optional rules"
      counter={counter}
      why={rulesGuide(shown.filter((s) => trees.has(s.packId)).map((s) => s.name), phone, asked.length + openTopics.length > 0)}
      help={asked.length + openTopics.length > 0 ? RULES_HELP_OPEN : RULES_HELP}
      onBack={onBack}
      footExtra={
        <button type="button" className="button-secondary" onClick={onReset}>
          Reset to the books' defaults
        </button>
      }
      hint={left > 0 ? `${left} still to pick` : total === 0 ? 'No rules changed' : `${total} ${total === 1 ? 'rule' : 'rules'} changed`}
      nextLabel="Create campaign"
      waitWords={busy ? 'Creating…' : undefined}
      onNext={onCreate}
      busy={busy}
    >
      <PickFirst left={asked.some(({ source, rule }) => pickedChoice(rule, source.choices) === undefined)} rows={asked.map(({ source, rule }) => row(source, rule, { source: '', chapter: 'tablet', asked: true }))} />
      {app && (
        <RulesForThisCampaign
          label="The app's rules"
          groups={[{ id: 'app', name: 'App', rules: app.groups.flatMap((g) => g.rules) }]}
          onChange={app.onChange}
        />
      )}
      {clashes.map((clash) => (
        // tf-1: every pack's choices under its name; one tap sets that choice and picks that pack for the group.
        <RuleGroupTile key={clash.ruleKey}>
          <RuleKeyCard
            topic={clash.topic}
            // The GM is meant to pick here: the card starts open (rc-fold, Francis 2026-11-20).
            startOpen
            packs={clash.offers.map((offer) => ({
              label: offer.source.shortName,
              choices: offer.rule.choices,
              ticked: offer === clash.winner && !openTopics.includes(offer.rule.id) ? offer.choiceId : null,
              onPick: (choiceId: string) => {
                const source = sources.find((s) => s.packId === offer.source.packId)!;
                choose(source, offer.rule.id, choiceId);
                onPick?.(clash.ruleKey, offer.source.packId);
              },
            }))}
          />
        </RuleGroupTile>
      ))}
      {noPacks && <p className="auth__meta">No setting rules picked, so there are no optional rules to choose.</p>}
      {below.map((source) => {
        const changedCount = changedFirst(source.rules, source.choices).changed.length;
        const isOpen = open.includes(source.packId);
        const presets = <RulePresets presets={source.presets ?? []} onOpen={(presetId) => setPreview(presetChanges(sources, source.packId, presetId, { attaching: true }))} />;
        const tree = trees.get(source.packId);
        if (tree)
          return (
            <SettingGroup
              key={source.packId}
              title={source.name}
              tree={tree}
              ownTile
              startOpen
              phone={phone}
              top={presets}
              ruleRow={(item) => row(source, item.rule, { source: item.line, chapter: phone ? 'phone' : 'tablet' })}
              pickList={(item) => {
                if (!onAllow || !source.supplement) return null;
                const members = pickMembers(item.group, { ...source, supplement: source.supplement });
                return { members, onChange: (ids, allowed) => allowEach(members, source.packId, ids, allowed) };
              }}
              adventureRule={(item) => row(source, item.rule, supplementRow(item, source, shown))}
              onAllowPart={(part, allowed) => onAllowPart?.(source.packId, part, allowed)}
            />
          );
        // A supplement (a pack with parts) draws as its group, its kinds open from the start (C2; 56-1, 56-6).
        const layout = supplementLayout(source);
        if (layout) {
          // A pick list (C3; 56-2): each switch at once, one toast for the visit with Undo.
          const pickRow = (item: { group: Parameters<typeof pickMembers>[0] }) => {
            if (!onAllow || !source.supplement) return null;
            const members = pickMembers(item.group, { ...source, supplement: source.supplement });
            return <PickListRow name={item.group.name} members={members} onChange={(ids, allowed) => allowEach(members, source.packId, ids, allowed)} />;
          };
          return <SupplementGroup key={source.packId} title={source.name} layout={layout} ownTile startOpen top={presets} ruleRow={(item) => row(source, item.rule, supplementRow(item, source, shown))} pickRow={pickRow} onAllowPart={onAllowPart && ((part, allowed) => onAllowPart(source.packId, part, allowed))} />;
        }
        return (
          <RuleGroupTile key={source.packId}>
            <RuleSourceGroup
              title={source.name}
              count={countLine(source.rules.length, changedCount)}
              open={isOpen}
              onToggle={() => setOpen(isOpen ? open.filter((id) => id !== source.packId) : [...open, source.packId])}
              rows={source.rules.map((rule) => ({ id: rule.id, changed: isChanged(rule, source.choices), row: row(source, rule) }))}
              top={presets}
            />
          </RuleGroupTile>
        );
      })}
      {preview && (
        <RulePresetPreview
          name={preview.preset.name}
          notes={preview.preset.notes}
          moves={preview.moves}
          kept={preview.kept}
          onClose={() => setPreview(null)}
          onUse={() => {
            const { changes, preset, moves } = preview;
            apply(changes, 'next');
            toast({ text: `${preset.name}: ${moves.length === 1 ? '1 rule' : `${moves.length} rules`} changed`, onUndo: () => apply(changes, 'previous') });
          }}
        />
      )}
      {encumbrance && (
        <section className="new-campaign__options" aria-label="For the whole campaign">
          <RuleGroupTile>
            <RuleRow
              name="Encumbrance"
              about={encumbrance.about}
              source={`The app, ${WHEN_WORDS.warn}`}
              choices={encumbrance.choices}
              current={encumbrance.current}
              defaultChoice={encumbrance.defaultChoice}
              onChoose={encumbrance.onChoose}
            />
          </RuleGroupTile>
        </section>
      )}
    </CreationStep>
  );
}

