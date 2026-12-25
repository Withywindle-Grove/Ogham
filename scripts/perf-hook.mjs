// A sent hook in the request counter's campaign (scripts/perf-run.mjs; the Scene's final review, N15): a player who has
// one opens the Scene with more requests than one who has none, and without it the counter could not see them.
import { createClient } from '@supabase/supabase-js';

const HOOK = 'ferry-bell';
const WORDS = 'A note under the ferry bell.';

/**
 * The GM sends player `player`'s character a hook of an invented pack, its giver named. The pack is then taken off the
 * campaign and removed: a send stands by itself, and the counts of the other devices are those of a campaign without a pack.
 */
export async function seedHook(project, world, player) {
  const [gm, ...players] = world.people;
  const db = createClient(project.url, project.key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${gm.session.access_token}` } },
  });
  const campaign = world.campaignId;
  const must = ({ data, error }, what) => {
    if (error) throw new Error(`Couldn't ${what}: ${error.message}`);
    return data;
  };
  const pack = must(
    await db.rpc('import_pack', {
      meta: { name: 'The Reed Ferry', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' },
      entries: [{ kind: 'adventureHook', pack_entry_id: HOOK, name: 'The ferryman owes a toll', data: { text: WORDS, pays: '', giver: { name: 'Old Moss', role: 'ferryman' }, order: 0 } }],
      replace_pack_id: null,
    }),
    'make the hook’s pack',
  );
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: pack, option_choices: {}, priority: 1 }), 'attach the hook’s pack');
  const [actor] = must(await world.admin.from('actors').select('id').eq('campaign_id', campaign).eq('owner_user_id', players[player].id), 'find the hook’s character');
  must(await db.rpc('send_hook', { campaign, pack, hook_key: HOOK, body: WORDS, pays: '', to_actor: actor.id }), 'send the hook');
  must(await world.admin.from('campaign_packs').delete().eq('campaign_id', campaign).eq('pack_id', pack), 'take the hook’s pack off');
  must(await world.admin.from('packs').delete().eq('id', pack), 'remove the hook’s pack');
  const givers = must(await world.admin.from('hook_send_givers').select('name').eq('campaign_id', campaign), 'read the hook’s giver');
  if (givers.length !== 1) throw new Error(`The hook was sent with ${givers.length} givers, not one.`);
}
