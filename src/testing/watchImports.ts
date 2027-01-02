// Watches the packs a test saves: each `import_pack` call's arguments, and the request id its event tag carried (the id
// all of one command's events share, so an Update's is the one its Undo must name, #568). Every call still runs.
import { vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { EVENT_HEADER } from '../core/eventTags.ts';

type SetHeader = (name: string, value: string) => unknown;

export function watchImports(db: Db): { args: unknown; requestId: string }[] {
  const real = db.rpc.bind(db) as unknown as (name: string, args: unknown) => { setHeader: SetHeader };
  const saves: { args: unknown; requestId: string }[] = [];
  vi.spyOn(db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const call = real(name, args);
    if (name !== 'import_pack') return call;
    const setHeader = call.setHeader.bind(call);
    // One save a call: tagged twice (updatePack), it is sent with the last tag.
    let save: (typeof saves)[number] | undefined;
    call.setHeader = (header, value) => {
      if (header === EVENT_HEADER) {
        if (!save) saves.push((save = { args, requestId: '' }));
        save.requestId = (JSON.parse(atob(value)) as { requestId: string }).requestId;
      }
      return setHeader(header, value);
    };
    return call;
  }) as never);
  return saves;
}
