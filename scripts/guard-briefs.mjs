// Claude Code hook (.claude/settings.json, PreToolUse on Agent): a builder's or reviewer's brief lives in a file, so a
// container restart can't lose it (driver.md, Brief every worker; retro of loop 7b, setting-format, change 4). It blocks
// a `builder` or `reviewer` worker whose prompt is longer than LONG_PROMPT characters and names no `.md` file path: that
// prompt is a brief written inline. A short prompt, or one that names its brief file, goes through.
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

/** The workers whose brief must be a file. */
export const BRIEFED = ['builder', 'reviewer'];

/** A prompt this long is a brief, not a pointer to one. */
export const LONG_PROMPT = 1500;

export const MESSAGE = 'Put the brief in a file and name it in the prompt (driver.md, Brief every worker).';

/** True when the text names a Markdown file by a path (a folder, then a name ending in .md). */
export function namesBriefFile(text) {
  return /[\\/][^\s`'"()<>]*\.md\b/i.test(text);
}

/** The block message, or null to let the call through. */
export function decide(input) {
  const tool = input?.tool_input ?? {};
  if (!BRIEFED.includes(tool.subagent_type)) return null;
  const prompt = typeof tool.prompt === 'string' ? tool.prompt : '';
  if (prompt.length <= LONG_PROMPT || namesBriefFile(prompt)) return null;
  return MESSAGE;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let input = {};
  try {
    // Read stdin as a stream: a plain synchronous read can fail on Windows pipes.
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    const BOM = String.fromCharCode(0xfeff);
    input = JSON.parse(text.replace(BOM, '').trim() || '{}');
  } catch {
    process.exit(0); // Not a tool call we understand: let it through.
  }
  const message = decide(input);
  if (message) {
    console.error(message);
    process.exit(2);
  }
  process.exit(0);
}
