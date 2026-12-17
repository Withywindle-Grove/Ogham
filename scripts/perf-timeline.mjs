// The timing kit's timeline reader (#879, SB-1): prints one device's requests in one step of a perf-feel run
// (scripts/perf-feel.mjs), as a timeline from the step's mark, to see which request waited for which.
// node scripts/perf-timeline.mjs <records.json> <mark: cold|open|turn|give|warm|reopen> <device> [untilMark]
import { readFileSync } from 'node:fs';
const [file, markName, device, untilName] = process.argv.slice(2);
const { marks, records } = JSON.parse(readFileSync(file, 'utf8'));
const at = marks.find((m) => m.name === markName).at;
const next = untilName ? marks.find((m) => m.name === untilName).at : (marks.find((m) => m.at > at)?.at ?? Infinity);
const rs = records.filter((r) => r.device === device && r.start >= at && r.start < next).sort((a, b) => a.start - b.start);
for (const r of rs) {
  const u = new URL(r.url);
  const path = u.pathname.replace(/^\/(rest|auth|storage|realtime)\/v1\//, '$1 ').slice(0, 60);
  const q = u.search.length > 0 ? ` ?${u.search.length}ch` : '';
  console.log(`${String(r.start - at).padStart(6)} → ${String(r.end - at).padStart(6)}  (${String(r.end - r.start).padStart(5)} ms) ${r.method.padEnd(5)} ${u.host.includes('supabase') ? '' : '[app] '}${path}${q} ${Math.round((r.bytes ?? 0) / 1024)}kB`);
}
