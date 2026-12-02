// Says why the CI triage's Claude step gave no answer (.github/workflows/check.yml, job triage, "Why the triage
// failed"). The action hides Claude's own output, because it can hold what the tools read, and with --json-schema it
// stops before it prints the run's errors; on 2 December 2026 that left a failure with no reason on the run's page.
// This reads the run's execution file (the action writes it to $RUNNER_TEMP/claude-execution-output.json, failure
// or not) and prints only the final result's status, its error fields and the start of its text, cut short. The
// repository is public: the whole file is never printed.
// Usage: node .github/scripts/triage-why.mjs [execution file]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** How much of the result's own text is printed. */
export const TEXT_LIMIT = 300;

const cut = (text, limit = TEXT_LIMIT) => (text.length > limit ? `${text.slice(0, limit)}…` : text);

/**
 * The lines that say why a run gave no answer, from the run's messages (the execution file's array). Tolerant of
 * fields that are missing: it names what it finds and says when there is no result at all.
 * @param {unknown} messages
 * @returns {string[]}
 */
export function whyFailed(messages) {
  if (!Array.isArray(messages)) return ['The execution file holds no list of messages.'];
  const lines = [];
  // An API error is marked on the assistant message that met it (for example billing_error or rate_limit).
  const errors = [...new Set(messages.filter((m) => m?.type === 'assistant' && m.error).map((m) => String(m.error)))];
  if (errors.length > 0) lines.push(`API error: ${errors.join(', ')}`);
  const result = messages.findLast((m) => m?.type === 'result');
  if (!result) {
    lines.push('No result message: Claude stopped before it finished.');
    return lines;
  }
  const status = [`subtype ${result.subtype}`, `is_error ${result.is_error}`];
  if (result.stop_reason) status.push(`stop_reason ${result.stop_reason}`);
  if (result.api_error_status) status.push(`api_error_status ${result.api_error_status}`);
  status.push(`turns ${result.num_turns}`);
  lines.push(`Result: ${status.join(', ')}`);
  if (Array.isArray(result.errors) && result.errors.length > 0) {
    lines.push(`Errors: ${cut(result.errors.map(String).join('; '))}`);
  }
  if (typeof result.result === 'string' && result.result.trim()) {
    lines.push(`Text: ${cut(result.result.trim().replace(/\s+/g, ' '))}`);
  }
  if (result.structured_output == null) lines.push('No structured_output in the result.');
  return lines;
}

/** The lines for a file on disk, or a line saying it isn't there or can't be read. */
export function whyFailedFromFile(file) {
  if (!file || !existsSync(file)) return [`No execution file at ${file || '(none given)'}.`];
  try {
    return whyFailed(JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    return [`The execution file could not be read: ${cut(String(error), 120)}`];
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2] || (process.env.RUNNER_TEMP ? join(process.env.RUNNER_TEMP, 'claude-execution-output.json') : '');
  const lines = whyFailedFromFile(file);
  for (const line of lines) console.log(line);
  // One annotation, so the reason shows on the run's page without opening the job (% and line breaks escaped, as
  // workflow commands need).
  console.log(`::warning title=CI triage gave no answer::${lines.join(' | ').replace(/%/g, '%25').replace(/\r?\n/g, ' ')}`);
}
