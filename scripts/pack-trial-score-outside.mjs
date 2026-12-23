// Where a run's tool calls went (spec pack-creator-test-book, "The run itself"; the review of PR 1948): the places
// outside the run's folder that a call opens. Such a call may have read the key under a name that the score does not
// know, so the report shows it for a person to read. A shell's command is followed step by step from the folder it
// started in, because "cd ../.. && grep -rn bell ." names no place at all.
//
// It reads commands as words, not as a shell does: a script that the run wrote and then starts is not looked into, and a
// path with a space in it is cut there.
import { own } from './pack-trial-score-shapes.mjs';

/** A text as an address: one kind of slash, no quotes, small letters, and a drive of Windows as "c:/" (Git's shell writes "/c/"). */
export const asAddress = (text) =>
  text
    .replace(/%2f/gi, '/')
    .replace(/(?<![\w.:/~\\-])\/([a-z])\//gi, '$1:/')
    .replaceAll('\\', '/')
    .replace(/["'`]/g, '')
    .replace(/\/(?:\.?\/)+/g, '/')
    .toLowerCase();

const SHELL = /^(?:bash|powershell)$/i;
/** The words of a call that open something: the path of a file tool, the command of a shell. Not what is written there. */
export const openedBy = (tool, input) =>
  ['file_path', 'notebook_path', 'path', 'command', ...(tool === 'Glob' ? ['pattern'] : [])].map((name) => own(input, name)).filter((text) => typeof text === 'string');

const HOME = '~';
/** A person's own folder, as a shell may write it. */
const HOMES = /^(?:~|\$\{?home\}?|\$env:(?:userprofile|home)|%userprofile%|%homepath%)(?=[\\/]|$)/i;
/** A place named from the top of the machine. The machine's own folders (/usr, /tmp) hold no work of ours. */
const FROM_TOP = /^(?:~|[a-z]:|\/(?:home|users|root|mnt|media|volumes|opt|srv|workspace)(?=\/|$)|\/$)/;
/** Places of Windows that hold no work of ours: programs and temporary files. */
const HARMLESS = /^(?:[a-z]:\/(?:program|windows|python)|.*\/appdata\/(?:local\/(?:temp|programs|python|microsoft\/windowsapps)|roaming\/(?:python|npm))|.*\/site-packages)(?![a-z-])/;
/** Commands that list or search a folder: only after one of them is "/" or "/c" a place, and not a sign or an option. */
const LISTS = /^\W*(?:cd|pushd|chdir|set-location|push-location|sl|ls|dir|gci|get-childitem|find|grep|rg|tree|du)\b/i;
const GOES = /^[\s({]*(?:cd|pushd|chdir|set-location|push-location|sl)(?:\s+(?:\/d|-\w+))*(?:\s+("[^"]*"|'[^']*'|[^\s)}]+))?/i;

const isInside = (place, folder) => place === folder || place.startsWith(`${folder}/`);

/** One path of a text as a place, from the folder <at>: "." and ".." are taken out. */
function placeFrom(at, path) {
  const bare = path.replace(/["'`]/g, '').replace(HOMES, HOME);
  const address = asAddress(/^(?:\/[c-h]|[c-h]:)$/i.test(bare) ? `${bare.replace(/[/:]/g, '')}:/` : bare);
  const whole = FROM_TOP.test(address) || address.startsWith('/') ? address : `${at}/${address}`;
  const steps = [];
  for (const step of whole.split('/')) {
    if (step === '..') {
      if (steps.length > 1) steps.pop();
    } else if (step !== '.' && (step !== '' || steps.length === 0)) steps.push(step);
  }
  return steps.length === 1 && steps[0] === '' ? '/' : steps.join('/');
}

/** The words of a command that can be a path from the top, or one that steps up. */
function pathsIn(step) {
  const words = step.match(/[^\s"'`;|&()<>=,]+/g) ?? [];
  return words.filter(
    (word) =>
      HOMES.test(word) ||
      /^[c-h]:[\\/]/i.test(word) ||
      /^\/(?:[c-h]\/|(?:home|users|root|mnt|media|volumes|opt|srv|workspace)(?:\/|$))/i.test(word) ||
      word.split(/[\\/]/).includes('..') ||
      (/^(?:[\\/]|\/[c-h]|[c-h]:)$/i.test(word) && LISTS.test(step)),
  );
}

/**
 * The places outside a run's folder that a call opens. `roots`: the run's folder, by each path it had, as addresses;
 * `cwd`: the folder the call started in.
 */
export function outside({ tool, input, cwd }, roots) {
  // Claude Code's own folder for this run, where it keeps the run's records and long results.
  const kept = roots.map((root) => `/.claude/projects/${root.replace(/[^a-z0-9]/g, '-')}`);
  const isOurs = (place) => roots.some((root) => isInside(place, root)) || HARMLESS.test(place) || kept.some((folder) => place.includes(folder));
  const start = cwd ? placeFrom('', cwd) : roots[0];
  const found = [];
  const open = (place) => {
    if (!isOurs(place)) found.push(place);
  };
  if (!SHELL.test(tool)) {
    for (const path of openedBy(tool, input)) {
      const place = placeFrom(start, path);
      if (FROM_TOP.test(asAddress(path).replace(HOMES, HOME)) || path.split(/[\\/]/).includes('..')) open(place);
    }
    return found;
  }
  let at = start;
  for (const step of String(own(input, 'command') ?? '').split(/&&|\|\||[;|\n]/)) {
    if (step.trim() === '') continue;
    const goes = GOES.exec(step);
    if (goes) {
      const to = goes[1] ?? HOME;
      at = /^-$/.test(to) ? start : placeFrom(at, to);
      continue;
    }
    if (/^\s*(?:popd|pop-location)\b/i.test(step)) {
      at = start;
      continue;
    }
    // A step in a folder outside the run's opens that folder, whatever it names.
    if (!roots.some((root) => isInside(at, root))) open(at);
    for (const path of pathsIn(step)) open(placeFrom(at, path));
  }
  return found;
}
