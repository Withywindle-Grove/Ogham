// The town's shared scenarios on the real database: every src/testing/scenarios/town*.scenario.ts (scenarioRuns.ts says why
// they have a file of their own). The others are in scenarios.test.ts. The database job gives each file to a part by the
// hash of its path; under this name the two files fall in different parts, this one in the quickest.
import { runScenarios } from './scenarioRuns.ts';

runScenarios('town');
