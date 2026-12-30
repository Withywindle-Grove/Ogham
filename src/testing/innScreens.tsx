// The two pop-ups of an inn on the scenarios' own world (#2269; scenarios/inns.ts): the Heron Rest with Wren in it, on the
// stand-in database. For innPopUp.test.tsx and gmInnPopUp.test.tsx, which put the app's registry in ./services.ts.
import { render } from '@testing-library/react';
import { GmInnPopUp } from '../app/GmInnPopUp.tsx';
import { InnPopUp } from '../app/InnPopUp.tsx';
import type { CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import type { Db } from '../core/supabase.ts';
import type { TownPlaceRef } from '../modules/expedition/town.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createFakeDb } from './fakeDb.ts';
import { atTheInn, type Inns, REST } from './scenarios/inns.ts';
import type { CharacterHandle, Row } from './scenarios/sceneBuilder.ts';
import { sceneBuilder, standInWriter } from './scenarios/sceneBuilder.ts';
import { scenarioContext, type ScenarioContext, type Who } from './scenarios/scenario.ts';

export interface InnScreen {
  ctx: ScenarioContext;
  m: Inns;
  /** Each database function asked for while a pop-up is open, by name, in order. */
  asked: string[];
  /** Gives the next calls of a function this answer in place of the database's; null: the database's own again. */
  answer(name: string, with_: (() => Promise<unknown>) | null): void;
  /** Opens the player's pop-up: Wren's at the Heron Rest, unless named. */
  openAsPlayer(over?: { who?: Who; character?: CharacterHandle; name?: string; at?: TownPlaceRef }): Promise<ReturnType<typeof render>>;
  openAsGm(over?: { at?: TownPlaceRef; placeId?: string | null; make?: () => Promise<never> }): Promise<ReturnType<typeof render>>;
}

const PEOPLE: Who[] = ['gm', 'playerA', 'playerB', 'outsider', 'newcomer'];

export async function innScreen(options: Parameters<typeof atTheInn>[1] = {}): Promise<InnScreen> {
  const world = createFakeDb();
  const ids = Object.fromEntries(PEOPLE.map((who) => [who, world.addPerson(`${who}@reedmouth.test`)])) as Record<Who, string>;
  const ctx = scenarioContext({
    side: 'stand-in',
    userId: (who) => ids[who],
    signIn(who) {
      world.signInAs(ids[who]);
      return world.db;
    },
    stored: (table, match) => Promise.resolve((world.tables as unknown as Record<string, Row[]>)[table]!.filter((row) => Object.entries(match).every(([column, value]) => row[column] === value)).map((row) => ({ ...row }))),
    build: sceneBuilder(standInWriter(world), (who) => ids[who]),
  });
  const m = await atTheInn(ctx, options);
  const asked: string[] = [];
  const answers = new Map<string, () => Promise<unknown>>();
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown, options?: unknown) => unknown;
  Object.assign(world.db, {
    rpc: (name: string, args?: unknown, options?: unknown) => {
      asked.push(name);
      return answers.get(name)?.() ?? rpc(name, args, options);
    },
  });
  const signedIn = async (who: Who): Promise<{ db: Db; user: CurrentUser }> => {
    world.signInAs(ids[who]);
    const user = await loadCurrentUser(world.db);
    asked.length = 0;
    return { db: world.db, user: user! };
  };
  return {
    ctx,
    m,
    asked,
    answer: (name, with_) => void (with_ ? answers.set(name, with_) : answers.delete(name)),
    async openAsPlayer({ who = 'playerA', character = m.h.wren, name = 'Wren', at = REST } = {}) {
      const { db, user } = await signedIn(who);
      return render(
        <ToastHost>
          <InnPopUp db={db} user={user} campaignId={m.h.campaign.id} placeKey={at.key} character={{ id: character.id, name, ownerUserId: character.ownerId }} onClose={() => undefined} />
        </ToastHost>,
      );
    },
    async openAsGm({ at = REST, placeId = null, make } = {}) {
      const { db, user } = await signedIn('gm');
      const made = async () => {
        const inn = await m.h.place(at.key.slice('place:'.length));
        return { ok: true as const, value: { id: inn.id } };
      };
      return render(
        <ToastHost>
          <GmInnPopUp db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} place={{ key: at.key, placeId, make: make ?? made }} onClose={() => undefined} />
        </ToastHost>,
      );
    },
  };
}
