// The raw link finder's report (vitest.links.config.ts): the RAW-LINK lines the pages wrote
// (src/testing/setupRawLinks.ts), one line per place. The run is red when a place shows a raw mark; the tests' own
// results are only counted, since a test may expect the words its pack held without a link.

/** The places in the lines, most often seen first: `{ place, times, text, file, test, files }`, its first text and test, and every file that drew it. */
export function placesIn(lines) {
  const places = new Map();
  for (const { place, text, file, test } of lines) {
    const known = places.get(place);
    if (known) {
      known.times += 1;
      known.files.add(file);
    } else places.set(place, { place, times: 1, text, file, test, files: new Set([file]) });
  }
  return [...places.values()].sort((a, b) => b.times - a.times);
}

export default class RawLinks {
  lines = [];
  onUserConsoleLog({ content }) {
    for (const line of content.split('\n').filter((l) => l.startsWith('RAW-LINK '))) {
      const raw = JSON.parse(line.slice(9));
      // Each new place is said as it is found: a whole run takes some minutes.
      if (!this.lines.some((l) => l.place === raw.place)) console.log(`RAW ${raw.place}\n    "${raw.text.slice(0, 160)}"\n    ${raw.file}, ${raw.test}`);
      this.lines.push(raw);
    }
  }
  onTestRunEnd(modules) {
    const tests = modules.flatMap((m) => [...m.children.allTests()]);
    const notLoaded = modules.filter((m) => m.state() === 'failed' && m.children.size === 0).map((m) => m.relativeModuleId);
    const passed = tests.filter((t) => t.result().state === 'passed').length;
    const places = placesIn(this.lines);
    for (const p of places) console.log(`${p.times} × ${p.place}: ${[...p.files].join(', ')}`);
    for (const file of notLoaded) console.log(`NOT LOADED ${file}`);
    console.log(`links:raw: ${places.length} places show a raw link. ${modules.length} test files drew their screens; ${passed} of ${tests.length} tests passed with links in.`);
    process.exitCode = places.length > 0 || notLoaded.length > 0 || tests.length === 0 ? 1 : 0;
  }
}
