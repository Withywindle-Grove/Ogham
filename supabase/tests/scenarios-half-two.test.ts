// The second half of the shared scenarios on the real database, but the town's; the first is in scenarios.test.ts
// (src/testing/scenarios/databaseFiles.ts says why there are two files, and shares the scenarios out).
import { runScenarios } from './scenarioRuns.ts';

runScenarios('scenarios-half-two.test.ts');
