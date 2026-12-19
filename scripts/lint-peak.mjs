// Loaded into each lint group's Node process (`node --import ./scripts/lint-peak.mjs …`; scripts/lint.mjs). When the
// process ends it prints one line to stderr with two measures of its memory:
//   - live heap: the most JavaScript memory still in use just after a full garbage collection. This is what the lint
//     needs; when it nears the heap cap (--max-old-space-size), the group runs out of memory.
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
// The observer must not keep a finished lint alive.
observer.unref?.();

const mb = (bytes) => Math.round(bytes / 1024 / 1024);
process.on('exit', () => {
  // A run so short that it never collected in full has its heap at the end as its live heap.
  const live = liveHeap || getHeapStatistics().used_heap_size;
  process.stderr.write(`LINT_PEAK live=${mb(live)} rss=${Math.round(process.resourceUsage().maxRSS / 1024)}\n`);
});
