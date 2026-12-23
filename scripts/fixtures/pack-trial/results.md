# The trial's results

One row for each run of the pack-creation skill on the test book. `npm run pack:trial -- score <folder> --records <folder> --save` adds a row at the end. Without `--save` the score adds nothing.

- **Compare only rows with the same `Book`.** Another stamp is another book, and its score says nothing about this one.
- **The last row of a `Run` counts.** `Run` is a mark made from the built packs. When a fault in the right packs is corrected, the same packs are scored again and get a new row with the same `Run`. The rows above it stay, and no longer count.
- **One row is one run.** Two runs of the same skill can differ, and nobody knows yet by how much. A small difference between two rows says nothing.
- **A leak is not in the score.** Read `Leaks` first.
- `Skill` is the commit of the skill. `Models` is what the run wrote about itself.
- `Key opened`: "no" says that no tool call in the run's session records names the right packs or our repositories. "not checked" says that the records could not show it. A run that did open them is void and gets no row.
- `Tokens`: "weighted" counts as `npm run usage:report` does; "output" is what the models wrote.

| Date | Run | Skill | Book | Models | Key opened | Leaks | Build score | Traps handled | Questions asked | Tokens |
|---|---|---|---|---|---|---|---|---|---|---|
