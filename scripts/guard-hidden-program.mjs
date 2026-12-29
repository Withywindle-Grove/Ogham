// Finds a command whose program is not in its words (#2444): `$(cat file) -c x`, `P=$(cat file); $P -c x`,
// `cat file | bash`. scripts/guard-db-push.mjs refuses such a command in a cloud thread, because it judges a command by
// its program. A variable that the same text gives a plain value (`P=node; $P x.mjs`, `for s in lint test; do npm run $s`)
// is read, not refused. A script file named in the words (`bash x.sh`, `source x.sh`) is not opened, so what is in it is
// not judged. It stops a mistake; it is not a lock.

/** Stands in a word for text that only the shell knows: a command's output, or (FEED) a file made from one. */
const UNKNOWN = '\u0001';
const FEED = '\u0002';

const ASSIGN = /^(\w+)(?:\[[^\]]*\])?(\+?)=([\s\S]*)$/;
const SHELL = /^(?:bash|sh|zsh|dash|ksh)$/;
/** Shell words, and programs that run the command after them. */
const BEFORE = /^(?:-[\s\S]*|\d+[smh]?|do|then|else|elif|if|while|until|!|\{|env|time|nohup|command|builtin|exec|npx|bunx|sudo|nice|timeout|xargs|check-slot\.sh)$/;

/** The options of those programs that take the next word as their value: that word is not the program. */
const TAKES_VALUE = {
  env: /^-[uC]$/,
  nice: /^-n$/,
  sudo: /^-[ughpC]$/,
  time: /^-[fo]$/,
  timeout: /^-[sk]$/,
  xargs: /^-[InLPdaEs]$/,
};

/** A variable in a word: `$name`, `${name}`, `${name[@]}`. */
const VARIABLE = /\$(?:\{(\w+)(?:\[[^\]]*\])?\}|(\w+))/g;

const baseName = (word) => word.replace(/^.*[\\/]/s, '');

/**
 * Every simple command of a text, those inside `$(...)`, backquotes and brackets included:
 * `{ words, piped, fromFile, bodies }`. `piped`: its input comes from the command before it. `fromFile`: from a file.
 * `bodies`: the heredocs and here-strings it reads. Redirects and their targets are not among the words.
 */
export function simpleCommands(text) {
  const all = [];
  let i = 0;

  /** Reads commands up to `closer` (or the end), adds them to `all`, and gives back those of this level. */
  function read(closer) {
    const own = [];
    const heredocs = [];
    let command;
    let word = null;
    let redirect = '';
    let inTest = false; // Between `[[` and `]]`, where `&&`, `|`, `<` and brackets end no command.
    const start = (piped = false) => {
      command = { words: [], piped, fromFile: false, bodies: [] };
      inTest = false;
    };
    start();
    const endWord = () => {
      if (word === null) return;
      if (redirect === '<<<') command.bodies.push(word);
      else if (redirect === '<<') heredocs.push({ end: word, command });
      else if (redirect === '<') command.fromFile = true;
      else if (redirect === '') {
        command.words.push(word);
        if (word === '[[' || word === ']]') inTest = word === '[[';
      }
      redirect = '';
      word = null;
    };
    const endCommand = (piped = false) => {
      endWord();
      redirect = '';
      if (command.words.length > 0) {
        own.push(command);
        all.push(command);
      }
      start(piped);
    };
    const add = (part) => {
      word = (word ?? '') + part;
    };

    while (i < text.length) {
      const c = text[i];
      const next = text[i + 1];
      if (c === closer) break;
      if (c === '\\') {
        if (next !== '\n') add(next ?? '');
        i += 2;
      } else if (c === "'") {
        const end = text.indexOf("'", i + 1);
        add(text.slice(i + 1, end < 0 ? text.length : end));
        i = end < 0 ? text.length : end + 1;
      } else if (c === '"') {
        i++;
        add('');
        while (i < text.length && text[i] !== '"') {
          if (text[i] === '\\' && /["\\$`\n]/.test(text[i + 1] ?? '')) {
            if (text[i + 1] !== '\n') add(text[i + 1]);
            i += 2;
          } else if (text[i] === '$' || text[i] === '`') add(expansion());
          else add(text[i++]);
        }
        i++;
      } else if (c === '$' && (next === "'" || next === '"')) i++;
      else if (c === '$' || c === '`') add(expansion());
      else if (c === '#' && word === null) {
        while (i < text.length && text[i] !== '\n') i++;
      } else if (c === '\n') {
        endWord();
        i++;
        for (const { end, command: reader } of heredocs.splice(0)) reader.bodies.push(heredoc(end));
        endCommand(command.piped && command.words.length === 0); // After `|`, the command may start on the next line.
      } else if (/\s/.test(c) || (inTest && /[&|()<>]/.test(c))) {
        endWord();
        i++;
      } else if ((c === '<' || c === '>') && next === '(') {
        i += 2;
        read(')');
        i++;
        add(FEED);
      } else if (c === '<' || c === '>' || (c === '&' && next === '>')) {
        if (word !== null && /^\d+$/.test(word)) word = null; // `2>`: the number is part of the redirect.
        endWord();
        redirect = /^(?:<<<|<<-?|<>|<&|<|&>>?|>>|>&|>\||>)/.exec(text.slice(i, i + 3))[0];
        i += redirect.length;
        if (redirect === '<<-') redirect = '<<';
      } else if (c === '(' && word !== null && ASSIGN.test(word) && word.endsWith('=')) {
        i++;
        const items = read(')'); // A list, not commands.
        for (const item of items) all.splice(all.indexOf(item), 1);
        i++;
        add(items.flatMap((item) => item.words).join(' '));
      } else if (c === '(' && next === '(' && word === null) {
        arithmetic();
      } else if (c === '(') {
        const { piped } = command;
        endCommand();
        i++;
        const inside = read(')');
        if (piped && inside.length > 0) inside[0].piped = true;
        i++;
      } else if (c === ')') {
        endWord();
        start(); // No bracket is open: a pattern of `case`, not a command.
        i++;
      } else if (c === ';' || c === '&' || c === '|') {
        const pipe = c === '|' && next !== '|';
        endCommand(pipe);
        i += c === next || (pipe && next === '&') ? 2 : 1;
      } else {
        add(c);
        i++;
      }
    }
    endCommand();
    return own;
  }

  /** Reads `$name`, `${...}`, `$(...)` or backquotes at `i`: a variable stays as text, a command's output is UNKNOWN. */
  function expansion() {
    if (text[i] === '`') {
      const end = /(?<!\\)`/g;
      end.lastIndex = i + 1;
      const at = end.exec(text)?.index ?? text.length;
      all.push(...simpleCommands(text.slice(i + 1, at)));
      i = at + 1;
      return UNKNOWN;
    }
    if (text.startsWith('$((', i)) {
      i++;
      arithmetic();
      return '0';
    }
    if (text[i + 1] === '(') {
      i += 2;
      read(')');
      i++;
      return UNKNOWN;
    }
    const name = /^\$(?:\{[^}]*\}?|\w+|[@*#?$!-])?/.exec(text.slice(i))[0];
    i += name.length;
    // `${X:-...}` and the like can give any text.
    return name.startsWith('${') && !/^\$\{\w+(?:\[[^\]]*\])?\}$/.test(name) ? UNKNOWN : name;
  }

  /** Steps over `((...))`. */
  function arithmetic() {
    let depth = 0;
    do {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
      i++;
    } while (depth > 0 && i < text.length);
  }

  /** Reads a heredoc's lines up to its end word. */
  function heredoc(end) {
    const lines = [];
    while (i < text.length) {
      const stop = text.indexOf('\n', i);
      const line = text.slice(i, stop < 0 ? text.length : stop);
      i = stop < 0 ? text.length : stop + 1;
      if (line.replace(/^\t+/, '') === end) break;
      lines.push(line);
    }
    return lines.join('\n');
  }

  read('');
  return all;
}

/** The variables a text sets, each with every value it is given. */
function variables(found, known) {
  const values = new Map(known);
  const set = (name, value) => values.set(name, new Set(values.get(name)).add(value));
  for (const { words } of found) {
    for (const word of words) {
      const match = ASSIGN.exec(word);
      if (match) set(match[1], match[2] ? UNKNOWN : match[3]);
    }
    const loop = words.indexOf('for');
    if (loop >= 0 && words[loop + 2] === 'in') for (const value of words.slice(loop + 3)) set(words[loop + 1], value);
    const reads = words.findIndex((word) => /^(?:read|mapfile|readarray)$/.test(word));
    if (reads >= 0) for (const name of words.slice(reads + 1)) if (/^[A-Za-z_]\w*$/.test(name)) set(name, UNKNOWN);
  }
  return values;
}

/** What a word can be once its variables are filled in; a variable with no known value, or with too many, stays as it is. */
function filled(word, values) {
  let options = [word];
  for (let round = 0; round < 8; round++) {
    const next = options.flatMap((option) => {
      const match = [...option.matchAll(VARIABLE)].find((found) => values.has(found[1] ?? found[2]));
      if (!match) return [option];
      const after = option.slice(match.index + match[0].length);
      return [...values.get(match[1] ?? match[2])].map((value) => option.slice(0, match.index) + value + after);
    });
    if (next.length > 200 || next.some((option) => option.length > 2000)) break; // A variable that names itself grows.
    options = [...new Set(next)];
  }
  return options;
}

/** True when the program a word names can't be read from it: its last path part holds a variable or a command's output. */
const unread = (word) => word === '{}' || ['$', UNKNOWN, FEED].some((sign) => baseName(word).includes(sign));

/** Where a command's own program stands in its words, after settings, shell words and wrappers; -1 when it runs none. */
function programAt(words) {
  let at = 0;
  let wrapper = '';
  while (at < words.length) {
    const word = words[at];
    const name = baseName(word);
    if (name === 'command' && /^-[vV]$/.test(words[at + 1] ?? '')) return -1; // It looks a program up.
    const slotNext = SHELL.test(name) && baseName(words[at + 1] ?? '') === 'check-slot.sh';
    if (name === 'function') at++; // `function f { ... }`: its name.
    else if (word.startsWith('-')) {
      if (TAKES_VALUE[wrapper]?.test(word)) at++;
    } else if (wrapper === 'timeout') wrapper = ''; // How long.
    else if (BEFORE.test(name)) wrapper = name;
    else if (!ASSIGN.test(word) && !slotNext) return at;
    at++;
  }
  return -1;
}

/**
 * Judges the commands of a text by their programs. `isDatabase(words)` says whether a command, as its words, is one the
 * guard knows. Gives `'database'` when a filled-in command is one, `'hidden'` when a program can't be read, else null.
 * A text nested so deep that judging it takes more than `budget.left` steps counts as one that can't be read.
 */
export function hiddenProgram(text, isDatabase, known = new Map(), budget = { left: 500 }) {
  if (budget.left-- <= 0) return 'hidden';
  const found = simpleCommands(text);
  const values = variables(found, known);
  const worst = (verdicts) => (verdicts.includes('database') ? 'database' : (verdicts.find((verdict) => verdict) ?? null));
  const options = new Map();
  const fill = (word) => {
    if (!options.has(word)) options.set(word, filled(word, values));
    return options.get(word);
  };
  /** The words a word gives once filled in: a variable without quotes can hold more than one, or none. */
  const split = (option) => option.split(/\s+/).filter((part) => part !== '');
  const inner = (inside) => hiddenProgram(inside, isDatabase, values, budget);

  /** `done`: how many of the first words have their variables filled in already. */
  const judge = (command, done = 0) => {
    const at = programAt(command.words);
    if (at < 0) return null;
    const head = command.words[at];
    const rest = command.words.slice(at + 1);
    if (at >= done && fill(head)[0] !== head) {
      // A variable can hold a whole command (`CMD="npx x"; $CMD`) or nothing, so its words are judged from the start.
      return worst(
        fill(head).map((option) => {
          if (budget.left-- <= 0) return 'hidden';
          return judge({ ...command, words: [...split(option), ...rest] }, split(option).length);
        }),
      );
    }
    if (unread(head)) return 'hidden';
    const args = rest.flatMap((word) => (fill(word)[0] === word ? [word] : fill(word).flatMap(split)));
    return isDatabase([head, ...args]) ? 'database' : judgeProgram(baseName(head), rest, command);
  };

  /** Judges a command whose program is known: what it runs may still be hidden. `typed`: its arguments as typed. */
  const judgeProgram = (name, typed, { piped, fromFile, bodies }) => {
    if (/^(?:npm|pnpm|yarn|bun)$/.test(name)) {
      // The script stands after `run`, before the script's own arguments (`--`); `npm exec --` names a program after it.
      const own = typed.includes('--') ? typed.slice(0, typed.indexOf('--')) : typed;
      const verb = own.findIndex((word) => /^(?:run|run-script|exec|x|dlx)$/.test(word));
      const script = verb < 0 ? typed[0] : typed.slice(verb + 1).find((word) => !word.startsWith('-'));
      return script !== undefined && fill(script).some(unread) ? 'hidden' : null;
    }
    if (name === 'eval') return inner(typed.join(' '));
    if (name === 'source' || name === '.') return typed[0]?.includes(FEED) ? 'hidden' : null;
    if (!SHELL.test(name)) return null;
    const own = typed.filter((word, n) => !/^[-+]\w*[oO]$/.test(typed[n - 1] ?? '')); // `-o pipefail`: the option's value.
    const script = own.find((word) => !/^[-+]/.test(word));
    if (own.some((word) => /^-\w*c\w*$/.test(word))) return inner(script ?? '');
    const readsInput = script === undefined || own.includes('-s') || /^\/dev\/(?:stdin|fd\/0)$/.test(script);
    if (!readsInput) return script.includes(FEED) ? 'hidden' : null;
    if (bodies.length > 0) return worst(bodies.map(inner));
    return piped || fromFile ? 'hidden' : null;
  };

  return worst(found.map((command) => judge(command)));
}
