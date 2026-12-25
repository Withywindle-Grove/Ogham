// The patron's standing, opened from its page (specs/magic-tab.md, MGT12, #2136; page 104, frames 104-F3 and F4,
// approved 2026-12-23): why, the penalty and how to atone, each only where the GM set it, then the setting's rule on
// disfavour, whole; in favour the rule alone. The GM's keeps the parts that set it (`GmPatronParts`) until its form is
// built (104-F7, #2137), with the rule behind its link.
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { standingView } from '../modules/characters/memorisePray.ts';
import type { DisfavourRule } from '../modules/characters/patronPage.ts';
import type { PatronStanding } from '../modules/characters/patronStanding.ts';
import type { TableOf } from '../modules/expedition/placeRules.ts';
import type { PatronWords } from '../modules/library/magicTabFields.ts';
import { BookBlocks, type BookLinks } from '../ui/BookBlocks.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { StackedButton } from '../ui/parts.tsx';
import { PatronIcon } from '../ui/PatronIcon.tsx';
import { standingWord } from '../ui/PatronStandingChip.tsx';
import { settingSourceLine } from '../ui/SpreadReader.tsx';
import { GmPatronParts } from './GmPatronParts.tsx';
import './PatronSheet.css';

type RuleShown = { rule: DisfavourRule | null; tableOf: TableOf; links: BookLinks };

export function PatronStandingSheet({
  standing,
  words,
  gm,
  onClose,
  ...rule
}: RuleShown & {
  standing: PatronStanding;
  words: PatronWords;
  /** On the GM's device, what its parts save with; null for a player. */
  gm: { db: Db; user: CurrentUser; character: { id: string; campaignId: string; name: string }; slots: readonly number[]; saved: (standing: PatronStanding) => void } | null;
  onClose: () => void;
}) {
  const [ruleOpen, setRuleOpen] = useState(false);
  const view = standingView(standing);
  const said = [
    { label: 'Why', text: view.why },
    { label: 'Penalty', text: view.penalty.join(' ') },
    { label: 'To atone', text: view.atone },
  ].filter((s) => s.text);
  return (
    <>
      <Dialog label={standingWord(standing.favoured)} bookHeading titleIcon={<PatronIcon favoured={standing.favoured} words={words} size="large" quiet />} onClose={onClose}>
        <div className="patron-sheet">
          {gm ? (
            <>
              <GmPatronParts {...gm} standing={standing} />
              <div className="patron-sheet__foot">
                {rule.rule && (
                  <button type="button" className="button-quiet patron-sheet__link" onClick={() => setRuleOpen(true)}>
                    {`Rules: ${words.disfavour} ›`}
                  </button>
                )}
                <div className="rest-sheet__buttons">
                  <StackedButton icon="tick" label="Done" variant="primary" onClick={onClose} />
                </div>
              </div>
            </>
          ) : (
            <>
              {said.map(({ label, text }) => (
                <section key={label}>
                  <h3 className="book-subhead">{label}</h3>
                  <p className="book-line patron-sheet__said">{text}</p>
                </section>
              ))}
              {said.length > 0 && rule.rule && <hr className="patron-sheet__line" />}
              {rule.rule ? <RuleWords {...rule} rule={rule.rule} titled /> : said.length === 0 && <p className="book-line">{`Your setting has no rule on this ${words.said}’s disfavour to read here.`}</p>}
            </>
          )}
        </div>
      </Dialog>
      {ruleOpen && rule.rule && (
        <Dialog label={rule.rule.title || words.disfavour} bookHeading onClose={() => setRuleOpen(false)}>
          <div className="patron-sheet">
            <RuleWords {...rule} rule={rule.rule} />
          </div>
        </Dialog>
      )}
    </>
  );
}

/** The rule as the pack writes it, under its title where the pop-up does not say it, then its source. */
function RuleWords({ rule, tableOf, links, titled = false }: RuleShown & { rule: DisfavourRule; titled?: boolean }) {
  return (
    <section>
      {titled && rule.title && <h3 className="book-subhead">{rule.title}</h3>}
      {rule.parts.map((part, n) => (
        <div key={n}>
          {part.heading !== null && <h4 className="book-subhead">{part.heading}</h4>}
          <BookBlocks text={{ blocks: part.blocks }} tableOf={tableOf} links={links} />
        </div>
      ))}
      {rule.source && <p className="book-source">{settingSourceLine(rule.source)}</p>}
    </section>
  );
}
