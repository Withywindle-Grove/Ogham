// Tests for the Claude Code hook that keeps a worker's brief in a file (scripts/guard-briefs.mjs).
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LONG_PROMPT, MESSAGE, decide, namesBriefFile } from './guard-briefs.mjs';

const agent = (subagent_type, prompt) => ({ tool_name: 'Agent', tool_input: { subagent_type, prompt, description: 'a worker' } });
const longText = 'Build the row as the ticket says. '.repeat(Math.ceil((LONG_PROMPT + 1) / 34));

describe('the brief-in-a-file guard', () => {
  it('blocks a builder or reviewer whose long prompt names no Markdown file, with the one-line message', () => {
    expect(longText.length).toBeGreaterThan(LONG_PROMPT);
    expect(decide(agent('builder', longText))).toBe(MESSAGE);
    expect(decide(agent('reviewer', longText))).toBe(MESSAGE);
  });

  it('lets a long prompt through when it names its brief file by a path', () => {
    expect(decide(agent('builder', `Row: #12\nRead your brief first: /tmp/scratch/row-12/brief.md\n${longText}`))).toBeNull();
    expect(decide(agent('reviewer', `${longText} C:\\scratch\\rev\\brief-review.md`))).toBeNull();
  });

  it('lets a short prompt through, brief file or not', () => {
    expect(decide(agent('builder', 'Row: #12\nRead your brief first and follow it exactly.'))).toBeNull();
    expect(decide(agent('builder', 'x'.repeat(LONG_PROMPT)))).toBeNull();
  });

  it('lets any other worker through, however long its prompt', () => {
    expect(decide(agent('scout', longText))).toBeNull();
    expect(decide(agent(undefined, longText))).toBeNull();
    expect(decide({})).toBeNull();
  });

  it('counts only a path to a .md file as naming the brief, not the word alone or another file', () => {
    expect(namesBriefFile('see scratch/brief.md')).toBe(true);
    expect(namesBriefFile('the brief at `scratch/row-12/brief-a.md`')).toBe(true);
    expect(namesBriefFile('the brief.md file')).toBe(false);
    expect(namesBriefFile('/tmp/brief.txt')).toBe(false);
  });

  it('blocks with exit code 2 and the message on stderr when Claude Code runs it, and lets a short call through with 0', () => {
    const script = fileURLToPath(new URL('./guard-briefs.mjs', import.meta.url));
    const run = (input) => spawnSync(process.execPath, [script], { input: JSON.stringify(input), encoding: 'utf8' });
    const blocked = run(agent('builder', longText));
    expect(blocked.status).toBe(2);
    expect(blocked.stderr.trim()).toBe(MESSAGE);
    expect(run(agent('builder', 'Row: #12')).status).toBe(0);
  });
});
