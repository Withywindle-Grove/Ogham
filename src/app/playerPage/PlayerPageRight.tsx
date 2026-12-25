// The new Player tab's right, under Saves (#1833): what is intrinsic, as today's page shows it, in three places the
// hosted sheet draws into: Abilities and traits; Skills, Languages and the sheet's other rows; Details. #1837 makes them
// the star line, the pins and the three tiles.
import type { Ref } from 'react';

export function PlayerPageRight({ traits, more, details }: { traits: Ref<HTMLDivElement>; more: Ref<HTMLDivElement>; details: Ref<HTMLDivElement> }) {
  return (
    <>
      <div className="player__slot" ref={traits} />
      <div className="player__slot" ref={more} />
      <div className="player__slot" ref={details} />
    </>
  );
}
