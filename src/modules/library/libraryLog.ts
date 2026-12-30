// The library module's log lines (LW10, #1525; spec log-words-rest, "LW6 to LW11"): setting rules added, changed,
// moved, preferred, removed, updated and deleted, the campaign's homebrew, and a call marked as seen. Moved word for
// word from core's describeEntry, with the one helper only these lines and the log screen use (what an Update
// changed). Who did it, the pack's name, a homebrew entry's and the rule groups changed are LogWords'.
import { ENCUMBRANCE_WORDS, isEncumbranceMode } from '../../core/campaignSettings.ts';
import type { LogEntry, LogSentence } from '../../core/events.ts';
import { shownWords } from '../../core/storedWords.ts';

/** What a "setting rules updated" line lists, from every part of it this person can see (the GM sees more). */
export function packUpdateLists(entry: LogEntry): { added: string[]; changed: string[]; removed: string[] } {
  const lists = { added: [] as string[], changed: [] as string[], removed: [] as string[] };
  for (const event of entry.events) {
    if (event.type !== 'library.update') continue;
    for (const part of ['added', 'changed', 'removed'] as const) {
      const names = event.after?.[part];
      // The names as stored (a patch's keeps " · "), as a person reads them.
      if (Array.isArray(names)) lists[part].push(...names.map((n) => shownWords(String(n))));
    }
  }
  return lists;
}

// Got it (K20, pk-13): a verbose line, read by the character's player and the GM alone, in the Pack's voice (the
// character's name, never the player's). Words not given in the brief: the status file's question.
// Got it on a call (P7, p7-1): a verbose line, its player's and the GM's alone. Words of the builder's, for Francis.
// Its author is never empty when written (only a signed-in player can mark), so an empty one means that player's
// account was deleted since (#77 ⚑ 1, Francis, 24 Nov): "A former player …". A name not loaded stays "Someone".
export const callSeenSentence: LogSentence = ({ main }, { by }) =>
  main.actorUserId === null ? 'A former player marked a call as seen.' : by('marked a call as seen');

export const packUpdateSentence: LogSentence = (entry, { pack }) => {
  const after = entry.main.after ?? {};
  const lists = packUpdateLists(entry);
  const to = String(after.to_version ?? '');
  const from = String(after.from_version ?? '');
  const versions = from || to ? ` ${from || '?'} → ${to || '?'}` : '';
  const counts = [lists.added.length > 0 ? `${lists.added.length} added` : '', `${lists.changed.length} changed`, `${lists.removed.length} removed`];
  return `Setting rules updated: ${pack()}${versions} (${counts.filter(Boolean).join(', ')}).`;
};

export const packDeleteSentence: LogSentence = (_entry, { by, pack, who }) =>
  by(`deleted the setting rules ${pack()} from ${who === 'You' ? 'your' : 'their'} library, so they’re no longer in this campaign`);

/** "; the load method is now Slots", when the entry's write of the campaign's settings moved it (A3, #2100); else ''. */
const loadMoved = (entry: LogEntry): string => {
  const modeOf = (row: Record<string, unknown> | null) => {
    const settings = row?.settings as { encumbrance?: { mode?: unknown } } | undefined;
    return isEncumbranceMode(settings?.encumbrance?.mode) ? settings.encumbrance.mode : null;
  };
  // An attach may write the settings twice (the choices kept, then the load method): the write that moved it.
  const moved = entry.events.filter((e) => e.targetTable === 'campaigns').find((e) => modeOf(e.after) !== null && modeOf(e.after) !== modeOf(e.before));
  return moved ? `; the load method is now ${ENCUMBRANCE_WORDS[modeOf(moved.after)!].name}` : '';
};

export const rulesAttachSentence: LogSentence = (entry, { by, pack, ruleGroupsChanged }) => {
  const kept = ruleGroupsChanged(entry).added;
  return by(`added the setting rules ${pack()}${kept.length > 0 ? `; a new choice for ${kept.join(', ')} waits for you` : ''}${loadMoved(entry)}`);
};

export const rulesOptionsSentence: LogSentence = (entry, { by, pack, names, named }) => {
  // One change may move several packs' choices (an add-on its parent hides, a preset; A1, A8) and the load method (A3).
  const links = entry.events.filter((e) => e.targetTable === 'campaign_packs');
  const packNames = [...new Set(links.map((e) => String(e.after?.pack_name ?? e.before?.pack_name ?? '') || named(names.packs, e.targetId, 'setting rules')))];
  const packs = packNames.length > 1 ? `${packNames.slice(0, -1).join(', ')} and ${packNames[packNames.length - 1]}` : pack();
  return by(`changed the optional rules of ${packs}${loadMoved(entry)}`);
};

export const rulesDetachSentence: LogSentence = (entry, { by, pack, ruleGroupsChanged }) => {
  const fallen = ruleGroupsChanged(entry).removed;
  return by(`removed the setting rules ${pack()} from the campaign${fallen.length > 0 ? `; the choice for ${fallen.join(', ')} falls back to the next pack` : ''}`);
};

export const rulesReorderSentence: LogSentence = ({ main }, { by, pack }) =>
  by(`moved the setting rules ${pack()} ${Number(main.after?.priority) > Number(main.before?.priority) ? 'up' : 'down'}`);

export const rulesPreferSentence: LogSentence = ({ main }, { by, pack }) => {
  const was = (main.before?.overrides ?? {}) as Record<string, unknown>;
  const now = (main.after?.overrides ?? {}) as Record<string, unknown>;
  const added = Object.keys(now).find((key) => !(key in was));
  if (added) return by(`chose ${pack()} for ${String(now[added])}, whatever the order`);
  const removed = Object.keys(was).find((key) => !(key in now));
  return by(`let the order of the setting rules decide ${removed ? String(was[removed]) : 'an entry'} again`);
};

export const homebrewStartSentence: LogSentence = (_entry, { by }) => by('started the campaign’s homebrew');

export const homebrewSaveSentence: LogSentence = ({ main }, { by, entryName }) =>
  main.before === null ? by(`added ${entryName()} to the campaign’s homebrew`) : by(`changed ${entryName()} in the campaign’s homebrew`);

export const homebrewDeleteSentence: LogSentence = (_entry, { by, entryName }) => by(`removed ${entryName()} from the campaign’s homebrew`);
