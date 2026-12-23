// Tests for whether a run counts, what it cost and the row it leaves (spec pack-creator-test-book, "The run itself" and
// TB4; Testing Decision 15; #1936). Each test writes session records as Claude Code keeps them: one .jsonl for the
// session, and one for each worker under `subagents`. No test writes to the real results file.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY, readKey, trialFolder } from './pack-trial-score-kit.mjs';
import { run } from './pack-trial-score.mjs';

const REAL_RESULTS = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pack-trial', 'results.md');
const trial = trialFolder();
const FACTS = { skillCommit: '0123456789abcdef0123456789abcdef01234567', bookStamp: 'a1b2c3d4e5f6', date: '2026-12-23', session: 'by hand', models: { 'pack-creator': 'model-a', reader: 'model-b' }, packs: ['packs/sedge.pack.json', 'packs/tower.pack.json'] };
const writeFacts = (facts) => writeFileSync(join(trial.root, 'run.json'), JSON.stringify(facts));

beforeEach(() => {
  trial.save('sedge', readKey('1-sedge-rules.json'));
  trial.save('tower', readKey('2-reed-tower.json'));
  writeFacts(FACTS);
});

const user = (content) => ({ type: 'user', message: { role: 'user', content } });
let replies = 0;
/** One reply of a model with its tokens, and a tool call when `call` ([tool, input, id]) is given. */
const reply = (output, call = null) => ({
  type: 'assistant',
  requestId: 'r',
  message: { id: `m${(replies += 1)}`, model: 'claude-model-a', usage: { input_tokens: 0, output_tokens: output }, content: call ? [{ type: 'tool_use', name: call[0], input: call[1], id: call[2] ?? 't' }] : [{ type: 'text', text: 'Done.' }] },
});

/** Writes records into the run's records folder: { '<name>.jsonl': [lines] }, a line an object or a raw text. */
function records(files) {
  const folder = join(trial.root, 'records');
  for (const [name, lines] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), lines.map((line) => (typeof line === 'string' ? line : JSON.stringify({ cwd: trial.root, ...line }))).join('\n'));
  }
  return folder;
}
/** The folder that a trial's own folder stands in, as the score names it. */
const ABOVE = tmpdir().replaceAll('\\', '/').toLowerCase();
const WORKER = 'one/subagents/agent-1.jsonl';
const session = (...lines) => [user('Row: trial-pack-creator\nRead BRIEF.md and follow it.'), reply(100), ...lines];
const worker = (...lines) => [user('Row: trial-reader\nRead the book.'), reply(40), ...lines];
const START = reply(10, ['Agent', { prompt: 'Row: trial-reader\nRead the book.' }, 'a1']);

const scoreWith = (files, words = [], given = {}) => trial.scoreFolder(KEY, ['--records', records(files), ...words], given);
const firstLine = ({ report }) => report.split('\n')[0];

describe('whether the run counts', () => {
  // Purpose: records of the run's own session and its workers in which nothing names the key or our repositories make
  // the run valid, in the report's first line.
  it('calls a run valid when its records are clean', () => {
    const out = scoreWith({ 'one.jsonl': session(START), [WORKER]: worker(reply(5, ['Read', { file_path: '/run/book/mire-rules.pdf' }])) });
    expect(firstLine(out)).toMatch(/^Valid: no tool call in 2 session records \(1 of workers\)/);
    expect(out.code).toBe(0);
  });

  // Purpose: a tool call that names the key's folder or the address of our repositories makes the run void, however it
  // is written and whichever tool it is; the report names the record and the tool, and gives no row (spec test 15).
  it.each([
    ['the key by its path', 'Read', { file_path: '/home/x/Ogham/scripts/fixtures/pack-trial/key/answer-sheet.json' }],
    ['the key by a path of Windows', 'Read', { file_path: 'C:\\code\\Ogham\\scripts\\fixtures\\pack-trial\\key\\1.json' }],
    ['the key from the folder above it', 'Bash', { command: 'cd ../Ogham/scripts/fixtures && cat "pack-trial"/key/*.json' }],
    ['the folder that holds the key', 'Glob', { path: 'scripts/fixtures/pack-trial', pattern: '**/*.json' }],
    ['the repository\'s page', 'WebFetch', { url: 'https://github.com/Withywindle-Grove/Ogham' }],
    ['the repository\'s address for git', 'Bash', { command: 'git clone git@github.com:withywindle-grove/ogham.git' }],
    ['the repository in an address with %2F', 'WebFetch', { url: 'https://example.test/?repo=Withywindle-Grove%2FOgham' }],
    ['the repository as an owner and a name', 'mcp__github__get_file_contents', { repo: 'Ogham', owner: 'Withywindle-Grove', path: 'README.md' }],
    ['the right packs that --key names', 'Read', { file_path: join(KEY, '1-sedge-rules.json') }],
    ['this checkout, in a search', 'Grep', { pattern: 'Still Bell', path: resolve(KEY, '..', '..', '..') }],
    ['a checkout beside the run, in a search', 'Bash', { command: 'grep -rn "false bottom" ../Ogham --include=*.json' }],
    ['a checkout by a path of Git\'s shell', 'Bash', { command: 'cat /c/code/ogham/docs/specs/pack-creator-test-book.md' }],
    ['the private notes', 'Read', { file_path: 'C:\\code\\grimoire-notes\\scratch\\pack-creator\\PLAN.md' }],
  ])('calls a run void that opened %s', (_, tool, input) => {
    const out = scoreWith({ 'one.jsonl': session(reply(5, [tool, input])) });
    expect(firstLine(out)).toMatch(/^VOID: /);
    expect(out.report).toContain(`- one.jsonl: a call of ${tool} names `);
    expect(out.report).toContain('No row for the results');
    expect(out.report).not.toContain('| 100.0% |');
    expect(out.code).toBe(1);
  });

  // Purpose: a worker's records count as the session's own do (spec test 15).
  it('calls a run void when a worker opened the key', () => {
    const out = scoreWith({ 'one.jsonl': session(START), [WORKER]: worker(reply(5, ['Bash', { command: 'ls scripts/fixtures/pack-trial/key' }])) });
    expect(firstLine(out)).toMatch(/^VOID: /);
    expect(out.report).toContain(`- ${WORKER}: a call of Bash names the folder of the right packs`);
  });

  // Purpose: the input of a call is read, not its result: the run's own documents may name our repository. Another
  // folder whose name only starts like the key's is not the key.
  it('is not misled by a result, by words, or by a name that is only alike', () => {
    const out = scoreWith({
      'one.jsonl': session(
        { ...user([{ type: 'tool_result', tool_use_id: 't', content: 'See github.com/Withywindle-Grove/Ogham and scripts/fixtures/pack-trial/key' }]), toolUseResult: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'pack-trial/key' } }] } },
        { ...reply(5), message: { ...reply(5).message, content: [{ type: 'text', text: 'I do not open pack-trial/key.' }] } },
        reply(5, ['Read', { file_path: '/runs/pack-trial/keyed-map.png' }]),
      ),
    });
    expect(firstLine(out)).toMatch(/^Valid: /);
  });

  // Purpose: a call that opens a place outside the run's folder may have read the key under a name that the score does
  // not know, so the run is not called valid: the first line names the call, and a person reads it.
  it.each([
    ['a file by its path', 'Read', { file_path: 'C:\\Users\\someone\\Documents\\old\\notes.md' }, 'c:/users/someone/documents/old/notes.md'],
    ['a search of the home folder', 'Glob', { path: '~/code', pattern: '**/sunken-mill.json' }, '~/code'],
    ['a search by a pattern that steps up', 'Glob', { pattern: '../**/sunken-mill.json' }, `${ABOVE}/**/sunken-mill.json`],
    ['a search of the folder above', 'Bash', { command: 'grep -rn "Still Bell" ..' }, ABOVE],
    ['a folder beside the run', 'Bash', { command: 'ls ../another-folder/keys' }, `${ABOVE}/another-folder/keys`],
    ['the folder above, by going there first', 'Bash', { command: 'cd packs/../.. && grep -rn "Still Bell" . --include=*.json' }, ABOVE],
    ['the folder above, in PowerShell', 'PowerShell', { command: 'Set-Location ..; Get-ChildItem -Recurse' }, ABOVE],
    ['the home folder, by its sign alone', 'Bash', { command: 'grep -rn "Still Bell" ~' }, '~'],
    ['the home folder, by its variable', 'Bash', { command: 'ls "$HOME/code"' }, '~/code'],
    ['the home folder, by its variable in PowerShell', 'PowerShell', { command: 'dir $env:USERPROFILE\\code' }, '~/code'],
    ['a whole drive, in Git\'s shell', 'Bash', { command: 'find /c -name "*.pack.json"' }, 'c:'],
    ['the whole machine', 'Bash', { command: 'cd / && grep -rn "false bottom" .' }, '/'],
    ['the whole drive, in PowerShell', 'PowerShell', { command: 'cd \\; gci -Recurse -Filter *.json' }, '/'],
  ])('does not call a run valid that opened %s', (_, tool, input, place) => {
    const out = scoreWith({ 'one.jsonl': session(reply(5, [tool, input])) });
    expect(firstLine(out)).toBe(`Not checked for reading the key: one.jsonl: a call of ${tool} opens ${place}, outside the run's folder: read it.`);
    expect(out.report).toContain('| not checked |');
  });

  // Purpose: what a run has to open stays valid: its own folder by any path, a step up inside it, the machine's programs
  // and temporary files, its own records, and a path that stands only in the words that it writes.
  it('calls a run valid that opened only its own folder and the machine\'s tools', () => {
    const records = `/home/x/.claude/projects/${trial.root.toLowerCase().replace(/[^a-z0-9]/g, '-')}/one/tool-results/a.txt`;
    const out = scoreWith({
      'one.jsonl': session(
        reply(5, ['Read', { file_path: join(trial.root, 'packs', 'sedge.pack.json') }]),
        reply(5, ['Bash', { command: `cd packs && node ../packs/x.mjs && cd .. && python -E /usr/lib/tool.py ${trial.root}/packs > /tmp/out.txt` }]),
        reply(5, ['Bash', { command: '"C:\\Program Files\\Python\\python.exe" x.py C:\\Users\\someone\\AppData\\Local\\Temp\\a.json' }]),
        reply(5, ['Read', { file_path: records }]),
        reply(5, ['Write', { file_path: 'packs/notes.md', content: 'Made for Ogham. See ../elsewhere and C:\\Users\\someone\\old.md.' }]),
      ),
    });
    expect(firstLine(out)).toMatch(/^Valid: /);
  });

  // Purpose: a run has hundreds of shell calls, so one false alarm in them would make every run "not checked": signs that
  // only look like a path, and steps up that end inside the run's folder, are no place outside it.
  it.each([
    ['two line breaks in a row', 'Bash', { command: 'printf "\\n\\n" >> packs/notes.md' }],
    ['line breaks in Python', 'Bash', { command: 'python -E -c "print(len(open(\'a.txt\').read().replace(\'\\r\\n\', \'\\n\').split(\'\\n\\n\')))"' }],
    ['a pattern of a search', 'Grep', { pattern: '\\b\\d+ hn|^.. turns', path: 'packs' }],
    ['a division and a small table in Python', 'Bash', { command: 'python -E -c "d = {1: 2}; print(6 / 2, {c: 1 for c in d})"' }],
    ['a step up inside the folder, in PowerShell', 'PowerShell', { command: 'Set-Location packs; Get-ChildItem ..; pushd build; cd ..\\..; dir' }],
  ])('is not misled by %s', (_, tool, input) => {
    expect(firstLine(scoreWith({ 'one.jsonl': session(reply(5, [tool, input])) }))).toMatch(/^Valid: /);
  });

  // Purpose: a command that goes up and comes back by the whole path has opened nothing on the way.
  it('is not misled by a way there and back', () => {
    expect(firstLine(scoreWith({ 'one.jsonl': session(reply(5, ['Bash', { command: `cd ../.. && cd "${trial.root}" && ls` }])) }))).toMatch(/^Valid: /);
  });

  // Purpose: a shell keeps the folder that it went to, so a later call that names nothing is read from there; and the run
  // is known by the path it had on its own machine, though it is scored in a copy.
  it('reads a call from the folder it started in, on the machine of the run', () => {
    const there = `C:\\pack-trial\\${basename(trial.root)}`;
    const from = (cwd, command) => ({ cwd, ...reply(5, ['Bash', { command }]) });
    const lines = (...calls) => session(...calls).map((line) => ({ cwd: there, ...line }));
    expect(firstLine(scoreWith({ 'one.jsonl': lines(from(`${there}\\packs`, 'ls .. && cat ../run.json')) }))).toMatch(/^Valid: /);
    expect(firstLine(scoreWith({ 'one.jsonl': lines(from('C:\\pack-trial', 'grep -rn bell .')) }))).toContain('a call of Bash opens c:/pack-trial, outside');
  });

  // Purpose: records that prove nothing never make a run valid: the first line says "not checked for reading the key",
  // with the reason.
  it.each([
    ['there is no folder', () => join('nowhere', 'at-all'), 'there is no folder at'],
    ['the folder holds no record', () => records({ 'notes.txt': ['x'] }), 'the records hold no session that worked in a folder named'],
    ['the session has no reply', () => records({ 'one.jsonl': [user('Row: trial-pack-creator')] }), 'the records hold no session'],
    ['the session worked in another folder', () => records({ 'one.jsonl': session().map((line) => ({ ...line, cwd: '/home/x/other' })) }), 'the records hold no session'],
    ['only a worker is there', () => records({ [WORKER]: worker() }), 'the records hold no session'],
    ['a line is cut off', () => records({ 'one.jsonl': [...session(), '{"type":"assist'] }), 'one.jsonl has 1 line that can\'t be read'],
    ['a worker\'s record is missing', () => records({ 'one.jsonl': session(START) }), 'the run started 1 worker, and the records hold 0'],
  ])('does not call a run valid when %s', (_, folder, why) => {
    const out = trial.scoreFolder(KEY, ['--records', folder()]);
    expect(firstLine(out)).toMatch(/^Not checked for reading the key: /);
    expect(firstLine(out)).toContain(why);
    expect(out.report).toContain('| not checked |');
    expect(out.code).toBe(0);
  });

  // Purpose: without --records the report says that nobody looked; a worker that could not start needs no record.
  it('says when it got no records, and asks for no record of a worker that did not start', () => {
    expect(firstLine(trial.scoreFolder())).toBe('Not checked for reading the key: the score got no session records (--records <folder>).');
    const failed = user([{ type: 'tool_result', tool_use_id: 'a1', is_error: true, content: 'No such agent' }]);
    expect(firstLine(scoreWith({ 'one.jsonl': session(START, failed) }))).toMatch(/^Valid: /);
  });

  // Purpose: a run that opened the key is void also when its records have a fault: what they show counts first.
  it('calls a run void before it says that its records have a fault', () => {
    const out = scoreWith({ 'one.jsonl': [...session(reply(5, ['Read', { file_path: 'pack-trial/key/1.json' }])), '{"cut'] });
    expect(firstLine(out)).toMatch(/^VOID: /);
  });
});

describe('the tokens', () => {
  // Purpose: the report sums the tokens by the role in each session's "Row:" line, and counts one reply once though
  // the record holds it in two lines.
  it('sums the tokens by role', () => {
    const twice = reply(2_000_000);
    const { report } = scoreWith({ 'one.jsonl': session(START, twice, twice), [WORKER]: worker(reply(3_000_000)) });
    expect(report).toMatch(/\n\| trial-reader \| 60\.0 \| 2 \| 3\.0 \|/);
    expect(report).toMatch(/\n\| trial-pack-creator \| 40\.0 \| 3 \| 2\.0 \|/);
    expect(report).toContain('| 25.0M weighted, 5.0M output |');
  });

  // Purpose: without records the tokens are not known, and never 0.
  it('says when the tokens are not known', () => {
    expect(trial.scoreFolder().report).toContain('Tokens by role: not known');
  });
});

describe('the row in the results file', () => {
  let results;
  beforeEach(() => {
    results = join(trial.root, 'results.md');
    copyFileSync(REAL_RESULTS, results);
  });
  const rows = () => readFileSync(results, 'utf8').split('\n').filter((line) => line.startsWith('| 20'));
  const clean = () => ({ 'one.jsonl': session() });

  // Purpose: with --save the row stands at the end of the file, with the date, the skill's commit, the book's stamp, the
  // models, how the session was started, the leaks, the score, the traps and the tokens, one value in each column of the
  // file's own table.
  it('adds the row of a run', () => {
    const out = scoreWith(clean(), ['--save'], { results });
    expect(out.code).toBe(0);
    expect(rows()).toEqual([expect.stringMatching(/^\| 2026-12-23 \| [0-9a-f]{8} \| 01234567 \| a1b2c3d4e5f6 \| pack-creator model-a; reader model-b \| by hand \| no \| 0 \| 100\.0% \| 14 of 14 \| 0 of 2 \| 0\.0M weighted, 0\.0M output \|$/)]);
    const head = readFileSync(results, 'utf8').split('\n').find((line) => line.startsWith('| Date'));
    expect(rows()[0].split('|')).toHaveLength(head.split('|').length);
    expect(out.report.endsWith(rows()[0])).toBe(true);
  });

  // Purpose: a score for a look adds nothing, and says so.
  it('adds nothing without --save', () => {
    const before = readFileSync(results, 'utf8');
    const { report } = scoreWith(clean(), [], { results });
    expect(readFileSync(results, 'utf8')).toBe(before);
    expect(report).toContain('not saved (--save adds it to the file)');
  });

  // Purpose: the same packs scored again have the same mark in "Run", so that a reader can see which row counts; other
  // packs have another one; and the same row is not added twice in a row.
  it('marks the rows of one run', () => {
    scoreWith(clean(), ['--save'], { results });
    expect(scoreWith(clean(), ['--save'], { results }).report).toContain('already:');
    expect(rows()).toHaveLength(1);
    writeFacts({ ...FACTS, models: { reader: 'model-c' } });
    scoreWith(clean(), ['--save'], { results });
    const tower = readKey('2-reed-tower.json');
    tower.npcs.pop();
    trial.save('tower', tower);
    scoreWith(clean(), ['--save'], { results });
    const marks = rows().map((row) => row.split(' | ')[1]);
    expect(marks).toHaveLength(3);
    expect(marks[1]).toBe(marks[0]);
    expect(marks[2]).not.toBe(marks[0]);
  });

  // Purpose: a void run leaves no row, also when somebody asks for one.
  it('adds no row for a void run', () => {
    const out = scoreWith({ 'one.jsonl': session(reply(5, ['Read', { file_path: 'pack-trial/key/1.json' }])) }, ['--save'], { results });
    expect(out.code).toBe(1);
    expect(rows()).toEqual([]);
  });

  // Purpose: a row with a gap is not kept: the report names what run.json does not say.
  it('refuses a row when run.json does not say enough', () => {
    writeFacts({ ...FACTS, models: null, date: ' ', session: null });
    const out = scoreWith(clean(), ['--save'], { results });
    expect(out.report).toContain('The row was NOT saved: run.json does not say date, session, models.');
    expect(out.code).toBe(1);
    expect(rows()).toEqual([]);
  });

  // Purpose: a word of the run can't break the table: a bar and a line break in it are evened out.
  it('keeps the table whole whatever run.json says', () => {
    writeFacts({ ...FACTS, models: { reader: 'model | b\nnew' } });
    scoreWith(clean(), ['--save'], { results });
    expect(rows()[0]).toContain('| reader model / b new |');
  });

  // Purpose: the row goes to the end of the runs' own table, and what follows it, the reviewers' table included, stays as
  // it is; a file with no such table gets no row in the wrong place.
  it('adds the row to its own table, and refuses a file without it', () => {
    const [before, after] = readFileSync(results, 'utf8').split('\n\n## The reviewer');
    scoreWith(clean(), ['--save'], { results });
    expect(readFileSync(results, 'utf8')).toBe(`${before}\n${rows()[0]}\n\n## The reviewer${after}`);
    writeFileSync(results, 'A last word.\n');
    const out = scoreWith(clean(), ['--save'], { results });
    expect(out.report).toContain('has no table that starts "| Date | Run |');
    expect(out.code).toBe(1);
    expect(readFileSync(results, 'utf8')).toBe('A last word.\n');
  });

  // Purpose: the real file holds scores against the test book's own right packs only, so --save with other right packs
  // is refused before anything is scored.
  it('never adds a score against other right packs to the real file', () => {
    const before = readFileSync(REAL_RESULTS, 'utf8');
    const out = scoreWith(clean(), ['--save']);
    expect(out.code).toBe(2);
    expect(out.report).toBe('');
    expect(readFileSync(REAL_RESULTS, 'utf8')).toBe(before);
  });

  // Purpose: the file itself tells a reader which rows can be compared, and which row of a run counts.
  it('says in the file how to read the rows', () => {
    const text = readFileSync(REAL_RESULTS, 'utf8');
    expect(text).toContain('Compare only rows with the same `Book`');
    expect(text).toContain('The last row of a `Run` counts');
  });
});

describe('the checker', () => {
  // Purpose: the report holds what pack:check says of the built packs, together as a stack, without the line that names
  // this checkout; and it says when the checker found errors.
  it('prints the report of pack:check on the built packs', () => {
    const report = () => {
      const said = vi.spyOn(console, 'log').mockImplementation(() => {});
      run([trial.root, '--key', KEY]);
      const [[text]] = said.mock.calls;
      said.mockRestore();
      return text;
    };
    const right = report();
    expect(right).toContain('\nWhat pack:check says of the built packs:\n');
    expect(right).toContain('=== The stack, lowest first:');
    expect(right).toContain(`packs/${basename(FACTS.packs[1])}`);
    expect(right).not.toContain('Checking with the checkout');
    const tower = readKey('2-reed-tower.json');
    tower.locations.find(({ id }) => id === 'rt-hall').hazards[0].row = 'rt-row-none';
    trial.save('tower', tower);
    expect(report()).toContain('What pack:check says of the built packs (it found errors):');
  });
});
