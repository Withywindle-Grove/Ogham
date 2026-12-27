// The Scene's shared parts (spec scene-build; #1654; page 97, 97-G1, 97-G5, 97-G9, 97-H1, approved 2026-12-21) in the
// component gallery: the raised tile's looks, rows whose words shrink and then wrap, and the time diagram by day, by
// night, at its edges and with no hours. In the book's faces, as the Scene is. Invented words only.
import type { ReactElement, ReactNode } from 'react';
import { timeUnits } from '../modules/expedition/clock.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Icon, StepIcon, WeatherSymbol } from '../ui/icons.tsx';
import { DieGlyph } from '../ui/dice.tsx';
import { RaisedTile, RaisedTilePlaceholder, RaisedTiles } from '../ui/RaisedTile.tsx';
import { StarLine } from '../ui/StarLine.tsx';
import { TimeDiagram } from '../ui/TimeDiagram.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const nothing = () => {};
const UNITS = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const at = (hour: number, minute = 0) => hour * UNITS.hour! + minute * 60;

const WREN = 'Wren'; // words: names
const BARTHOLOMEW = 'Bartholomew Underhill'; // words: names

const caller = <Icon name="knight-banner" size={56} />;
const rain = <WeatherSymbol name="rain" size={56} />;
const encounter = <Icon name="crossed-swords" size={56} />;
const roll = <Icon name="rolling-dices" size={56} />;

export function RaisedTileSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <BookFaces>
      <Specimen name="Quiet, quiet with its own colour, and glowing">
        <div className="gallery__scene">
          <RaisedTiles>
            <RaisedTile icon={caller} word="No caller" name="Caller: No caller" open={false} onClick={nothing} />
            <RaisedTile icon={rain} tone="info" word="Drizzle" name="Drizzle, the weather" onClick={nothing} />
            <RaisedTile look="glowing" icon={encounter} word="Encounter" onClick={nothing} />
          </RaisedTiles>
        </div>
      </Specimen>
      <Specimen name="Quiet, and the accent across two columns">
        <div className="gallery__scene">
          <RaisedTiles>
            <RaisedTile icon={roll} word="Rules" open={false} onClick={nothing} />
            <RaisedTile look="accent" icon={<StepIcon name="travel" size={56} />} word="Move on" open={false} wide onClick={nothing} />
          </RaisedTiles>
        </div>
      </Specimen>
      <Specimen name="Open: the ink ring, its own small tiles under its row">
        <div className="gallery__scene">
          <RaisedTiles>
            <RaisedTile icon={caller} word="No caller" name="Caller: No caller" open onClick={nothing} />
            <RaisedTile icon={rain} tone="info" word="Drizzle" name="Drizzle, the weather" onClick={nothing} />
            <RaisedTile icon={encounter} word="Encounter" onClick={nothing} />
          </RaisedTiles>
          <RaisedTiles columns={2} label="Caller">
            <RaisedTile icon={<Icon name="three-friends" size={56} />} word="Elect caller" onClick={nothing} />
            <RaisedTile icon={<Icon name="quill-ink" size={56} />} word="Notes" onClick={nothing} />
          </RaisedTiles>
        </div>
      </Specimen>
      <Specimen name="A place kept for later: its picture alone, no word and no button (the row Rules opens)">
        <div className="gallery__scene">
          <RaisedTiles label="Rules">
            <RaisedTilePlaceholder icon={<Icon name="pointy-hat" size={56} />} />
            <RaisedTile icon={<Icon name="treasure-map" size={56} />} word="Region" onClick={nothing} />
            <RaisedTile icon={<Icon name="mountain-climbing" size={56} />} word="Adventure" onClick={nothing} />
          </RaisedTiles>
        </div>
      </Specimen>
      <Specimen name="A longer word: the whole row shrinks together before anything wraps">
        <div className="gallery__scene">
          <RaisedTiles>
            <RaisedTile icon={caller} word={WREN} name={`Caller: ${WREN}`} open={false} onClick={nothing} />
            <RaisedTile look="glowing" icon={roll} word="Roll for weather" onClick={nothing} />
            <RaisedTile icon={encounter} word="Encounter" onClick={nothing} />
          </RaisedTiles>
        </div>
      </Specimen>
      <Specimen name="Too long at the smallest size: it wraps between words">
        <div className="gallery__scene">
          <RaisedTiles>
            <RaisedTile icon={caller} word={BARTHOLOMEW} name={`Caller: ${BARTHOLOMEW}`} open={false} onClick={nothing} />
            <RaisedTile icon={<WeatherSymbol name="fog" size={56} />} tone="info" word="Freezing fog" name="Weather: Freezing fog" onClick={nothing} />
            <RaisedTile icon={encounter} word="Encounter" onClick={nothing} />
          </RaisedTiles>
        </div>
      </Specimen>
      <Specimen name="The Player tab's three groups, one open, over an unavailable tile; the star line (99-P4, 99-P5)">
        <div className="gallery__scene">
          <StarLine label="Pinned" />
          <RaisedTiles>
            <RaisedTile icon={<Icon name="queen-crown" size={56} />} tone="group-gold" word="Character" open={false} onClick={nothing} />
            <RaisedTile icon={<Icon name="tower-flag" size={56} />} tone="group-red" word="Domain" open onClick={nothing} />
            <RaisedTile icon={<DieGlyph die={20} size={56} />} tone="group-blue" word="Rules" open={false} onClick={nothing} />
          </RaisedTiles>
          <RaisedTiles label="Domain">
            <RaisedTile icon={<Icon name="two-coins" size={56} />} word="Purse" onClick={nothing} />
            <RaisedTile icon={<Icon name="rally-the-troops" size={56} />} word="Retinue" unavailable onClick={nothing} />
            <RaisedTile icon={<Icon name="medieval-gate" size={56} />} word="Strongholds" unavailable onClick={nothing} />
          </RaisedTiles>
        </div>
      </Specimen>
      <Specimen name="The time diagram: the afternoon, as a button that opens Advance time">
        <div className="gallery__scene">
          <TimeDiagram seconds={at(15, 20)} units={UNITS} onAdvance={nothing} />
        </div>
      </Specimen>
      <Specimen name="Sunrise at the right, the last hour of day at the left, and the night's moon: pictures only">
        <div className="gallery__scene">
          <TimeDiagram seconds={at(6)} units={UNITS} />
          <TimeDiagram seconds={at(17, 59)} units={UNITS} />
          <TimeDiagram seconds={at(23, 10)} units={UNITS} />
        </div>
      </Specimen>
      <Specimen name="A clock without hours: the morning, at its part of the day">
        <div className="gallery__scene">
          <TimeDiagram seconds={at(9)} units={UNITS} hours={false} onAdvance={nothing} />
        </div>
      </Specimen>
    </BookFaces>
  );
}
