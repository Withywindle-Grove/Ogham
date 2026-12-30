// A caster's spells that may fail after a bad night or a watch (#2426; approved 2026-12-28): the setting's own words over
// Cast, until the next good night. The table rolls; the app takes no spell away. Only its player and the GM are told.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadSpellRisk } from '../modules/expedition/groupNights.ts';
import { readExploration, type SpellRisk } from '../modules/expedition/modes.ts';
import { spellRiskWords } from '../modules/expedition/nightRules.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useVersionOf } from './campaignLog.tsx';

/** What stands over Cast: "After a watch", and the setting's words. */
export interface CastRisk {
  label: string;
  words: string;
}

const LABELS: Record<SpellRisk, string> = { badRest: 'After a bad night', watch: 'After a watch' };

/** Null where the setting has no such rule (nothing is read then), and while nothing puts this one's spells at risk. */
export function useCastRisk(db: Db, setting: CampaignSetting, characterId: string): CastRisk | null {
  const { modes } = readExploration(setting.rulesSets);
  const choices = settledChoices(setting);
  const ruled = (['badRest', 'watch'] as const).some((reason) => spellRiskWords(modes, choices, reason) !== null);
  const version = useVersionOf('spellRisk');
  const [read, setRead] = useState<{ of: string; reason: SpellRisk | null } | null>(null);
  useEffect(() => {
    if (!ruled) return;
    let live = true;
    void loadSpellRisk(db, characterId).then((reason) => {
      // Not read: what was known stands until the next line about it.
      if (live && reason !== 'error') setRead({ of: characterId, reason });
    });
    return () => {
      live = false;
    };
  }, [db, characterId, ruled, version]);
  const reason = read?.of === characterId ? read.reason : null;
  const words = reason && spellRiskWords(modes, choices, reason);
  return reason && words ? { label: LABELS[reason], words } : null;
}

/** The line itself, in a spell's pop-up (`SpellSheet`). */
export function CastRiskLine({ risk }: { risk: CastRisk }) {
  return (
    <p className="book-line cast-sheet__fact">
      <span className="book-label">{risk.label}</span> {risk.words}
    </p>
  );
}
