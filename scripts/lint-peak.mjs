// Loaded into each lint group's Node process (`node --import <this file's URL> …`; scripts/lint.mjs). When the process
// ends it prints one line to stderr with two measures of its memory:
//   - live heap: the most JavaScript memory still in use right after a full garbage collection, from V8's own record
//     of each collection (GCProfiler). This is about what the lint needs; when it nears the heap cap
//     (--max-old-space-size), the group runs out of memory. Under a higher cap V8 collects less often and keeps more,
//     so the same group reads a little higher there.
//   - peak RSS: the most memory the process held. V8 grows its heap lazily up to the cap, so this sits near the cap
//     even when the live heap is well under it.
// The line starts with LINT_PEAK so scripts/lint.mjs can find it.
import { GCProfiler, getHeapStatistics } from 'node:v8';

const profiler = new GCProfiler();
profiler.start();

const mb = (bytes) => Math.round(bytes / 1024 / 1024);
process.on('exit', () => {
  const full = (profiler.stop()?.statistics ?? []).filter((gc) => gc.gcType === 'MarkSweepCompact');
  // A run so short that it never collected in full has its heap at the end as its live heap.
  const live = full.length > 0 ? full.reduce((most, gc) => Math.max(most, gc.afterGC.heapStatistics.usedHeapSize), 0) : getHeapStatistics().used_heap_size;
  process.stderr.write(`LINT_PEAK live=${mb(live)} rss=${Math.round(process.resourceUsage().maxRSS / 1024)}\n`);
});
