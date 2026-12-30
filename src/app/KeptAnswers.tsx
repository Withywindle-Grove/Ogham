// What a service in a town answered on a thing (#2682; docs/specs/town.md, TWN9; twn-82, approved 2026-12-30): after
// Collect the GM's answer stands in the thing's pop-up on the Pack tab, with the service's name as its label. Read when
// the pop-up opens. The database says who may read it (public.left_item_answers): never before its day, and nothing here
// says that one is missing.
import type { Db } from '../core/supabase.ts';
import { loadLeftAnswers } from '../modules/requests/townLeftItems.ts';
import { useOpenRead } from './useOpenRead.tsx';
import './KeptAnswers.css';

/** `asPlayer`: in the GM's view as a player, that player. */
export function KeptAnswers({ db, campaignId, lineId, asPlayer }: { db: Db; campaignId: string; lineId: string; asPlayer?: string | undefined }) {
  const { value } = useOpenRead(`${campaignId}|${lineId}|${asPlayer ?? ''}`, async () => (await loadLeftAnswers(db, campaignId, asPlayer))?.filter((kept) => kept.lineId === lineId) ?? null);
  return value?.map((kept, n) => (
    <p key={n} className="book-line item-popup__line kept-answer">
      <span className="book-label">{kept.service}</span> {kept.answer}
    </p>
  ));
}
