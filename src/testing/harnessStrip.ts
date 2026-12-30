// The layout page's procedure strip of seven steps, invented (plan dec-9-the-whole-scene S7; page 02, S5), or none:
//   &strip=long   long names, two with text (taps), one with no icon the app knows (its number);
//   &strip=words  (scene-test-small-fixes) one named in two words ("Wandering monsters", a tap) and one in a single
//                 14-letter word, so the checks can tell a label wrapped between words from one broken inside a word.
// Without it the strip shows the procedure the setting gives, else the app's own five. The harbour has them as its own;
// with &stripAt=setting the harbour's setting has them too, and so has the quay's (?town=…), where the strip still
// stands: between expeditions (#1670).
const STEPS: Record<string, Record<string, unknown>[]> = {
  words: [
    { id: 'describe', name: 'Describe', icon: 'trumpet-flag' },
    { id: 'wander', name: 'Wandering monsters', icon: 'monster', text: 'Something is abroad in the dark: roll where the tide table says.' },
    { id: 'lantern', name: 'Lanternkeeping', icon: 'hourglass' },
    { id: 'question', name: 'Question', icon: 'crystal-ball' },
    { id: 'act', name: 'Act', icon: 'listen' },
    { id: 'tide', name: 'Reckon the tide', icon: 'water-splash' },
    { id: 'resolve', name: 'Resolve', icon: 'locked-chest' },
  ],
  long: [
    { id: 'look', name: 'Look across the water', icon: 'crystal-ball' },
    { id: 'moor', name: 'Moor or cast off', icon: 'water-splash', text: { blocks: [{ p: 'Tie off at the posts; a boat left loose drifts to the bar by the next turn.' }] } },
    { id: 'listen', name: 'Listen for the bell buoy', icon: 'listen' },
    { id: 'wade', name: 'Wade the shallows', icon: 'not-an-icon' },
    { id: 'tide', name: 'Reckon the tide', icon: 'hourglass', text: 'The water rises at dusk and falls at dawn.' },
    { id: 'call', name: 'Call to the ferryman', icon: 'trumpet-flag' },
    { id: 'count', name: 'Count heads', icon: 'locked-chest' },
  ],
};

const asked = (name: string) => new URLSearchParams(window.location.search).get(name);

/** The `procedure` field a place or a rules set takes: the steps asked for, else none. */
export const stripProcedure = (): { procedure?: Record<string, unknown>[] } => {
  const steps = STEPS[asked('strip') ?? ''];
  return steps ? { procedure: steps } : {};
};

/** The same for a setting's rules set, only with &stripAt=setting. */
export const settingStripProcedure = () => (asked('stripAt') === 'setting' ? stripProcedure() : {});
