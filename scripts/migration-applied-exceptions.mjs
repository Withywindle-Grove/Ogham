// Migrations let through the stamp order check (migration-stamp-order.mjs) and the realtime-write check
// (migration-realtime-writes.mjs) by name, once, on Francis's ruling. Each was applied to the test project before its
// branch was pushed, so the checks saw it as new; an applied migration is never renamed or edited (CLAUDE.md, Database
// changes), so neither check can be satisfied by changing the file. A new entry needs Francis's ruling, named in its
// reason. The main push still reads them by eye: one stamped older than main's newest goes with `--include-all` and
// the overlap report (`npm run migrations:pending`), and a seen-stamp bump goes in a quiet hour (docs/testing.md, Backups).

/** Stamp -> why it is let through. */
export const APPLIED_EXCEPTIONS = new Map([
  [
    '20261211080000',
    'KG-2 #968 (keep pack gaps): applied to the test project before DT-A pushed 20261211130000; its seen-stamp bump makes devices refetch the setting so no player keeps a secret condition entry. Francis, card 2026-12-11 10:26 UTC.',
  ],
  ['20261211090000', 'KG-2 #968 (keep pack gaps): applied to the test project before DT-A pushed 20261211130000. Francis, card 2026-12-11 10:26 UTC.'],
  ['20261211100000', 'KG-2 #968 (keep pack gaps): applied to the test project before DT-A pushed 20261211130000. Francis, card 2026-12-11 10:26 UTC.'],
  ['20270102000450', '#2469 (PR 2476): applied to the test and the main project before PR 2482 brought 20270102000490 to main. Francis, card 2026-12-29 19:20 UTC.'],
  ['20270102000190', '#2414 (PR 2394): applied to the test project; main then got a later stamp first. Francis, message 2026-12-30 00:00 UTC.'],
  ['20270102000250', '#2429 (PR 2394): applied to the test project; main then got a later stamp first. Francis, message 2026-12-30 00:00 UTC.'],
  ['20270102000320', '#2367 (PR 2394): applied to the test project; main then got a later stamp first. Francis, message 2026-12-30 00:00 UTC.'],
  [
    '20270102000580',
    '#2505 (PR 2394): applied to the test project, so its one-argument btrim (copied from the live private.plain_link_text; it shapes a mark\'s words, not who sees them) cannot be edited. Francis, message 2026-12-30 00:00 UTC.',
  ],
  ['20270102000620', '#1862 (PR 2538): applied to the test project on 2026-12-29 and to the main project on 2026-12-30; PR 2550 brings 20270102000900 to main first, and an applied migration is never renamed. Francis, card 2026-12-30 00:22 UTC.'],
  ['20270102000920', 'The larger portrait copy (PR 2554): applied to the test and the main project on 2026-12-30; PR 2519 then brought 20270102001000 to main first, and an applied migration is never renamed. Francis, card 2026-12-30 14:51 UTC.'],
  ['20270102001540', 'Weather rolls, a small repair (PR 2743): applied to the test and the main project on 2026-12-31; PR 2732 then had 20270102001555 on GitHub first, and an applied migration is never renamed. Francis, card 2026-12-31 12:08 UTC.'],
  ['20270102001550', 'Weather rolls, the older rows (PR 2743): applied to the test and the main project on 2026-12-31; PR 2732 then had 20270102001555 on GitHub first, and an applied migration is never renamed. Francis, card 2026-12-31 12:08 UTC.'],
  ['20270102001560', 'The creation record: applied to the test and the main project before its branch was pushed; other branches brought later stamps first, and an applied migration is never renamed. Francis, card 2026-12-31 12:08 UTC.'],
  ['20270102001570', '#2285 (PR 2748): applied to the test and the main project on 2026-12-31; level up (PR 2737) then brought 20270102001580 to main first, and an applied migration is never renamed. Francis, card 2026-12-31 21:14 UTC.'],
  ['20270102001571', '#2415 (PR 2748): applied to the test and the main project on 2026-12-31; level up (PR 2737) then brought 20270102001580 to main first, and an applied migration is never renamed. Francis, card 2026-12-31 21:14 UTC.'],
  ['20270102001572', '#2388 (PR 2748): applied to the test and the main project on 2026-12-31; level up (PR 2737) then brought 20270102001580 to main first, and an applied migration is never renamed. Francis, card 2026-12-31 21:14 UTC.'],
  ['20270102001573', '#2390 (PR 2748): applied to the test and the main project on 2026-12-31; level up (PR 2737) then brought 20270102001580 to main first, and an applied migration is never renamed. Francis, card 2026-12-31 21:14 UTC.'],
]);

/** Whether a migration file (name or stamp first) is let through, by the given list. */
export function isExcepted(file, exceptions = APPLIED_EXCEPTIONS) {
  return exceptions.has(String(file).split('_')[0]);
}
