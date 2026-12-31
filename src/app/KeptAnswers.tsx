// What a service in a town answered on a thing (#2682; docs/specs/town.md, TWN9; twn-82, approved 2026-12-30): after
// Collect the GM's answer stands in the thing's pop-up on the Pack tab, with the service's name as its label. Read when
// the pop-up opens, in a campaign that can have a town alone (`mayHaveTowns`). The database says who may read it
// (public.left_item_answers): never before its day, and nothing here says that one is missing.
import type { Db } from '../core/supabase.ts';
import { loadLeftAnswers } from '../modules/requests/townLeftItems.ts';
import { NotRead } from './NotRead.tsx';
import { useOpenRead } from './useOpenRead.tsx';
import './KeptAnswers.css';

/** `on`: `mayHaveTowns`. `asPlayer`: in the GM's view as a player, that player. */
interface KeptAnswersProps {
  db: Db;
  campaignId: string;
  lineId: string;
  asPlayer?: string | undefined;
}
export const KeptAnswers = ({ on, ...at }: KeptAnswersProps & { on: boolean }) => (on ? <Answers {...at} /> : null);

function Answers({ db, campaignId, lineId, asPlayer }: KeptAnswersProps) {
  const { value, failed, again } = useOpenRead(`${campaignId}|${lineId}|${asPlayer ?? ''}`, async () => (await loadLeftAnswers(db, campaignId, asPlayer))?.filter((kept) => kept.lineId === lineId) ?? null);
  // Said for every thing alike, so it does not tell that this one has an answer.
  if (failed) return <NotRead what="the answers from services" onRetry={again} />;
  return value?.map((kept, n) => (
    <p key={n} className="book-line item-popup__line kept-answer">
      <span className="book-label">{kept.service}</span> {kept.answer}
    </p>
  ));
}
