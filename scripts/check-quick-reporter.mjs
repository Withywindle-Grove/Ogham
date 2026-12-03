// A vitest reporter for the quick check (scripts/check-quick.mjs): it writes to the file OGHAM_QUICK_PROGRESS how many
// test files the run holds ("total N") and one "done <file>" line as each one ends, so when the budget stops the run
// the quick check can say how many related test files did not run (retro of loop 7b, change 1).
import { appendFileSync, writeFileSync } from 'node:fs';

export default class QuickProgress {
  file = process.env.OGHAM_QUICK_PROGRESS;

  onTestRunStart(specifications) {
    if (this.file) writeFileSync(this.file, `total ${new Set(specifications.map((spec) => spec.moduleId)).size}\n`);
  }

  onTestModuleEnd(testModule) {
    if (this.file) appendFileSync(this.file, `done ${testModule.moduleId}\n`);
  }
}
