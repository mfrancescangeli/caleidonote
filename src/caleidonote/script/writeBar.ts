import { ChordItem, Meter, NoteItem, Pitch, PlayedItem, Tuplet } from '../pattern/types';

// Writes a rhythm the way it is easiest to read: every beat can be seen, notes are beamed by beat,
// and the ones that go over a beat are split and tied.

// A tick is 1/64 of a semibreve, the shortest note that can be drawn
const ticksPerWhole = 64;
const quarter = 16;

type Event = { ticks: number, tuplet: Tuplet | null };
// What happens in a bar, one thing after the other. ticks are the written ones, before the tuplet.
// The last note can be tied to the next bar
export type BarEvent = Event & ({ rest: true } | { rest: false, pitch: Pitch, tied: boolean });

// A chord name, and where it goes
export type BarChord = { at: number, chord: ChordItem };

// How long each beat is. In 6/8 and the like a beat is three quavers, in 5/8 and 7/8 they are uneven
export function beatsOf({ count, unit }: Meter): number[]
{
    const unitTicks = ticksPerWhole / unit;
    if (unit <= 4)
    {
        return Array(count * unitTicks / quarter).fill(quarter);
    }
    if (count % 3 === 0)
    {
        return Array(count / 3).fill(3 * unitTicks);
    }
    const twos = Array(Math.floor(count / 2)).fill(2 * unitTicks);
    if (count % 2 === 0)
    {
        return twos;
    }
    if (count === 1)
    {
        return [unitTicks];
    }
    // 5 is 3+2, the others end with the 3: 7 is 2+2+3
    const three = 3 * unitTicks;
    return count === 5 ? [three, 2 * unitTicks] : twos.slice(1).concat(three);
}

// The note or rest that lasts this long, or null if it takes more than one
export function written(ticks: number): { denominator: number, dots: number } | null
{
    for (const dots of [0, 1])
    {
        const base = dots ? ticks * 2/3 : ticks;
        if (base >= 1 && base <= ticksPerWhole && Math.log2(base) % 1 === 0 && (!dots || base > 1))
        {
            return { denominator: ticksPerWhole / base, dots };
        }
    }
    return null;
}

// Whether a single note or rest from start is easy to read. whole: it is not a part of a longer one
function isReadable(start: number, ticks: number, rest: boolean, whole: boolean, meter: Meter, starts: number[]): boolean
{
    const length = written(ticks);
    if (!length)
    {
        return false;
    }
    const end = start + ticks;
    const beat = starts.filter(s => s <= start).pop() as number;
    const nextBeat = starts.find(s => s > start) as number;
    const byQuarters = meter.unit <= 4;

    if (end <= nextBeat)
    {
        const inBeat = start - beat;
        if (rest)
        {
            return length.dots > 0 ? inBeat === 0 : inBeat % ticks === 0;
        }
        // a note that starts between two semiquavers does not go over the next quaver
        return inBeat % 4 === 0 || inBeat + ticks <= (Math.floor(inBeat / 8) + 1) * 8;
    }

    // over more than one beat
    if (start !== beat)
    {
        return false;
    }
    const endsOnBeat = starts.includes(end);
    if (rest)
    {
        return endsOnBeat && (byQuarters ? length.dots === 0 && start % ticks === 0 : start % ticks === 0);
    }
    if (endsOnBeat)
    {
        return true;
    }
    // like a dotted crotchet, unless it hides the middle of 4/4
    const hidesMiddle = meter.count === 4 && meter.unit === 4 && start === quarter;
    return whole && byQuarters && end % (quarter/2) === 0 && !hidesMiddle;
}

function split(start: number, ticks: number, rest: boolean, meter: Meter, starts: number[]): number[]
{
    const parts: number[] = [];
    while (ticks > 0)
    {
        let part = ticks;
        while (part > 1 && !isReadable(start, part, rest, part === ticks, meter, starts))
        {
            --part;
        }
        parts.push(part);
        start += part;
        ticks -= part;
    }
    return parts;
}

const tupletRatio = (size: number) =>
    size === 2 ? 3/2 : size === 4 || size === 8 ? 3/4 : Math.pow(2, Math.floor(Math.log2(size))) / size;

// Rests next to each other, and tied notes, become one, so that they can be split again in a better way
function join(events: BarEvent[]): BarEvent[]
{
    const joined: BarEvent[] = [];
    events.forEach(event =>
    {
        const last = joined[joined.length - 1];
        if (last && !last.tuplet && !event.tuplet && ((last.rest && event.rest) || (!last.rest && last.tied && !event.rest)))
        {
            joined[joined.length - 1] = { ...event, ticks: last.ticks + event.ticks };
        }
        else
        {
            joined.push(event);
        }
    });
    return joined;
}

// chords: from left to right
export function writeBar(events: BarEvent[], meter: Meter, chords: BarChord[] = []): PlayedItem[]
{
    const items: PlayedItem[] = [];
    // where each beat starts, and the end of the bar
    const starts = [0];
    beatsOf(meter).forEach(beat => starts.push(starts[starts.length - 1] + beat));
    const beatAt = (at: number) => starts.filter(start => start <= at + 0.001).length;

    let at = 0;
    let chordsWritten = 0;
    const writeChords = () =>
    {
        while (chordsWritten < chords.length && chords[chordsWritten].at <= at + 0.001)
        {
            items.push(chords[chordsWritten++].chord);
        }
    };
    let tupletStart = 0;
    let tuplet: Tuplet | null = null;
    const addNote = (pitch: Pitch, length: { denominator: number, dots: number }, tied: boolean, beam: number, inTuplet: Tuplet | null) =>
    {
        const note: NoteItem = { kind: 'note', degree: pitch.degree, alt: pitch.alt, ...length, tied, beam, tuplet: inTuplet };
        items.push(note);
    };

    join(events).forEach(event =>
    {
        if (event.tuplet)
        {
            if (!tuplet || tuplet.id !== event.tuplet.id)
            {
                tuplet = event.tuplet;
                tupletStart = at;
            }
            const length = written(event.ticks);
            if (!length)
            {
                throw new Error('A tuplet has a length that cannot be written as one note');
            }
            writeChords();
            // all of its notes stay together
            if (event.rest)
            {
                items.push({ kind: 'rest', ...length, tuplet });
            }
            else
            {
                addNote(event.pitch, length, event.tied, beatAt(tupletStart), tuplet);
            }
            at += event.ticks * tupletRatio(tuplet.size);
            return;
        }

        at = Math.round(at);
        // a chord needs something under it, so a note does not go over the place of the next one
        const end = at + event.ticks;
        const cuts = chords.map(chord => chord.at).filter(cut => cut > at && cut < end).concat(end);
        const parts: number[] = [];
        let from = at;
        cuts.forEach(cut =>
        {
            parts.push(...split(from, cut - from, event.rest, meter, starts));
            from = cut;
        });
        parts.forEach((ticks, i) =>
        {
            const length = written(ticks) as { denominator: number, dots: number };
            writeChords();
            if (event.rest)
            {
                items.push({ kind: 'rest', ...length });
            }
            else
            {
                addNote(event.pitch, length, i + 1 < parts.length || event.tied, beatAt(at), null);
            }
            at += ticks;
        });
    });
    items.push({ kind: 'bar', style: '|' });
    return items;
}
