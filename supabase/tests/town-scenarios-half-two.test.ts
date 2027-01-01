// The second half of the town's shared scenarios on the real database; the first is in town-scenarios.test.ts
// (src/testing/scenarios/databaseFiles.ts says why there are two files, and shares the scenarios out).
import { runScenarios } from './scenarioRuns.ts';

runScenarios('town-scenarios-half-two.test.ts');
