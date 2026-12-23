# The trial's results

One row for each run of the pack-creation skill on the test book. `npm run pack:trial -- score <folder> --records <folder> --save` adds a row at the end. Without `--save` the score adds nothing.

- **Compare only rows with the same `Book`.** Another stamp is another book, and its score says nothing about this one.
- **The last row of a `Run` counts.** `Run` is a mark made from the built packs. When a fault in the right packs is corrected, the same packs are scored again and get a new row with the same `Run`. The rows above it stay, and no longer count.
- **One row is one run.** Two runs of the same skill can differ, and nobody knows yet by how much. A small difference between two rows says nothing.
- **A leak is not in the score.** Read `Leaks` first.
- `Skill` is the commit of the skill. `Models` is what the run wrote about itself.
- `Started` is what `run.json` says under `session`: how the session was started, and whether the machine also holds the checkout.
- `Key opened`: "no" says that no tool call in the run's session records names the right packs, our repositories or their checkouts, or any other place outside the run's folder. "not checked" says that the records could not show it: the report then says why, and a person reads those calls. A run that did open them is void and gets no row.
- `Tokens`: "weighted" counts as `npm run usage:report` does; "output" is what the models wrote.

| Date | Run | Skill | Book | Models | Started | Key opened | Leaks | Build score | Traps handled | Questions asked | Tokens |
|---|---|---|---|---|---|---|---|---|---|---|---|

## The reviewer

One row for each review of the packs that `npm run pack:trial -- prepare <folder> --review faulty` (or `clean`) lays out. `npm run pack:trial -- score <folder> --review --save` adds a row at the end of this table.

- **Planted faults found** is counted by a script: a finding names the fault's entry and its field, or its entry and its page with a field of the same group.
- **Other findings** are for a person to judge. On the `clean` packs each one is a false finding, or a true fault of the right packs. A true one is fixed there.
- **One row is one review.** Another review by the same model can differ, and nobody knows yet by how much.
- `Review` is a mark made from the report: the same report, scored again, has the same one. The last row of a `Review` counts.

| Date | Review | Skill | Book | Models | Started | Packs | Planted faults found | Other findings |
|---|---|---|---|---|---|---|---|---|
