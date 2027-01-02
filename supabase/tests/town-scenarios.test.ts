// The first half of the town's shared scenarios on the real database (src/testing/scenarios/town*.scenario.ts); the second
// is in town-scenarios-half-two.test.ts. The others are in scenarios.test.ts and its own second half
// (src/testing/scenarios/databaseFiles.ts says why there are four files, and shares the scenarios out).
import { runScenarios } from './scenarioRuns.ts';

runScenarios('town-scenarios.test.ts');
