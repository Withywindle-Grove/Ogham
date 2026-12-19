// Loaded into each lint group's Node process (`node --import ./scripts/lint-peak.mjs …`; scripts/lint.mjs). When the
// process ends it prints one line to stderr with two measures of its memory:
//   - live heap: the most JavaScript memory in use, read soon after each full garbage collection (on a later turn, so
//     it varies by a few hundred MB between runs). This is about what the lint needs; when it nears the heap cap
//     (--max-old-space-size), the group runs out of memory.
//   - peak RSS: the most memory the process held. V8 grows its heap lazily up to the cap, so this sits near the cap
//     even when the live heap is well under it.
// The line starts with LINT_PEAK so scripts/lint.mjs can find it.
import { PerformanceObserver, constants } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';

let liveHeap = 0;
const observer = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.detail?.kind === constants.NODE_PERFORMANCE_GC_MAJOR) {
      liveHeap = Math.max(liveHeap, getHeapStatistics().used_heap_size);
    }
  }
});
observer.observe({ entryTypes: ['gc'] });

const mb = (bytes) => Math.round(bytes / 1024 / 1024);
process.on('exit', () => {
  // A run so short that it never collected in full has its heap at the end as its live heap.
  const live = liveHeap || getHeapStatistics().used_heap_size;
  process.stderr.write(`LINT_PEAK live=${mb(live)} rss=${Math.round(process.resourceUsage().maxRSS / 1024)}\n`);
});
