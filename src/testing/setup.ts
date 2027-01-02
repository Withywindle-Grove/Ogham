// Before every app test (vite.config.ts `test.setupFiles`). Guided creation keeps each pick on the device as it's
// made (after-test A12), so a test that walks part-way would leave its picks for the next test in the file, which
// would then open on "Continue where you left off". Each test starts with nothing kept, and no roles kept.
import { cleanup, configure } from '@testing-library/react';
import { afterAll, beforeEach } from 'vitest';
import { forgetAllKept } from '../app/keptCreation.ts';
import { forgetRoles } from '../app/rolesKept.ts';

// findBy… and waitFor wait up to 5 s, not Testing Library's 1 s: on a loaded CI runner the first render of a
// screen can take longer than 1 s, which failed tests that pass alone (2026-11-09: playersStandard, whoTheyAre).
// A test that passes is no slower; only a failing wait takes longer to report.
configure({ asyncUtilTimeout: 5000 });

beforeEach(() => {
  if (typeof localStorage !== 'undefined') forgetAllKept();
  // The roles the sign-in kept (#969): a stand-in database gives the same person ids in every test.
  forgetRoles();
});

// A file's last page goes before the file's window does: an answer that came after it was drawn into a page with no
// window, and "window is not defined" failed a run whose tests had all passed (PR 2848, patronClassAlignment).
afterAll(cleanup);
