import { mod } from './PaintElements/Utils';
import { sharp, flat } from './noteNames';

// Where a note goes on the staff, as in Note
export type Place = { pitch: number, alt: number };

const naturals = [0, 2, 4, 5, 7, 9, 11];
// More ledger lines than this cannot be read, or fit
const lowest = -6;
const highest = 18;

// Lines and spaces from middle C. tone: of a note without sharps or flats
const stepsTo = (tone: number) => 7 * Math.floor(tone / 12) + naturals.indexOf(mod(tone, 12));

// Where to write what was played instead of a note. tone: of the written one, as it is written.
// distance: from there to what was played, in semitones. name: of what was played
export function placeOf(written: Place, tone: number, distance: number, name: string): Place
{
    const alt = name.includes(sharp) ? 1 : name.includes(flat) ? -1 : 0;
    let pitch = written.pitch + stepsTo(tone + distance - alt) - stepsTo(tone - written.alt);
    while (pitch < Math.min(lowest, written.pitch - 6))
    {
        pitch += 7;
    }
    while (pitch > Math.max(highest, written.pitch + 6))
    {
        pitch -= 7;
    }
    return { pitch, alt };
}
