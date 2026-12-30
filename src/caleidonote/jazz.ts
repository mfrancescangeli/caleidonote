import { SoundingNote } from './Timeline';

// A note as it is played. loudness: 1 is a note played as written. legato: it lasts until the next one, without a gap
export type PlayedNote = { time: number, duration: number, tone: number, loudness: number, legato: boolean };

// ratio: where the second note of a pair falls when it is slow, 1/2 is straight and 2/3 is a triplet.
// accents: how far loudness goes from the one of a plain note
export type Swing = { name: string, about: string, ratio: number, accents: number };

export const swings: Swing[] = [
    { name: 'Off', about: 'exactly as written', ratio: 1/2, accents: 0 },
    { name: 'Light', about: 'a little uneven', ratio: 0.56, accents: 0.7 },
    { name: 'Medium', about: 'relaxed, with more accents', ratio: 0.61, accents: 0.85 },
    { name: 'Hard', about: 'like triplets when slow, more even when fast', ratio: 2/3, accents: 1 }
];

// In notes per second: swing is full up to the first one, and gone from the second one on.
// They are quavers at 75 and at 300 BPM
const slow = 2.5;
const fast = 10;
// The notes that make a phrase busy, in crotchets around the start of a beat
export const phraseBefore = 1;
export const phraseAfter = 2;

const tolerance = 1/64;
const same = (a: number, b: number) => Math.abs(a - b) < tolerance;
const isMultiple = (a: number, unit: number) => same(a, Math.round(a / unit) * unit);

// The crotchet that time is in: when it starts, and how long the pairs of notes to swing in it are,
// or 0 if there are none. Quavers swing, or semiquavers where there are some. Triplets are played as they are,
// and so are beats that are not crotchets, as in 6/8.
// notes: at least the ones of this beat
function pairsAt(time: number, beat: { start: number, length: number }, notes: SoundingNote[]): { start: number, pair: number }
{
    if (beat.length < tolerance || !isMultiple(beat.length, 1))
    {
        return { start: beat.start, pair: 0 };
    }
    const start = beat.start + Math.floor(time - beat.start + tolerance);
    const inside: number[] = [];
    notes.forEach(note => [note.time, note.time + note.duration].forEach(t =>
    {
        if (t > start + tolerance && t < start + 1 - tolerance)
        {
            inside.push(t - start);
        }
    }));
    if (inside.length === 0 || !inside.every(t => isMultiple(t, 1/4)))
    {
        return { start, pair: 0 };
    }
    return { start, pair: inside.every(t => same(t, 1/2)) ? 1 : 1/2 };
}

// The faster the notes, the more even they are. It counts how fast this pair is, and as much how fast the phrase
// around it goes: rests before and after it do not make it slower.
// start: of its crotchet. notes: at least the ones of the phrase
export function swingRatio(swing: Swing, start: number, pair: number, notes: SoundingNote[], beatsPerSecond: number): number
{
    const own = 2 / pair;
    const until = start + phraseAfter;
    const phrase = notes.filter(({ time }) => time > start - phraseBefore - tolerance && time < until - tolerance);
    const last = phrase[phrase.length - 1];
    const around = last ? phrase.length / (Math.min(until, last.time + last.duration) - phrase[0].time) : own;
    const speed = (own + around) / 2 * beatsPerSecond;
    const amount = Math.min(1, Math.max(0, (fast - speed) / (fast - slow)));
    return 1/2 + (swing.ratio - 1/2) * amount;
}

export type BeatAt = (time: number) => { start: number, length: number } | null;
// for the crotchet that starts there
export type RatioAt = (start: number, pair: number) => number;
export type Swung = { time: number, isOff: boolean };

// isOff: it is the second one of a pair
export function swingTime(time: number, ratioAt: RatioAt, beatAt: BeatAt, notes: SoundingNote[]): Swung
{
    const beat = beatAt(time);
    const { start, pair } = beat ? pairsAt(time, beat, notes) : { start: 0, pair: 0 };
    const isOff = pair > 0 && !isMultiple(time - start, pair);
    return { time: isOff ? time + (ratioAt(start, pair) - 1/2) * pair : time, isOff };
}

// How a jazz player could play a note. Every time a little different, but with some habits:
// - in a line, notes off the beat are louder, and some much more; a few on the beat are almost swallowed
// - the top of a line comes out
// - lines are legato. Only the last note before a rest can be short, more often off the beat
// notes: in order, with the ones around it. swingAt: where a time goes with swing. random: from 0 to 1
export function playJazz(note: SoundingNote, notes: SoundingNote[], swing: Swing, swingAt: (time: number) => Swung,
    random: () => number = Math.random): PlayedNote
{
    const { tone } = note;
    if (swing.accents === 0)
    {
        return { time: note.time, duration: note.duration, tone, loudness: 1, legato: false };
    }
    const chance = (probability: number) => random() < probability;
    const between = (from: number, to: number) => from + (to - from) * random();

    const written = note.time + note.duration;
    const { time, isOff } = swingAt(note.time);
    const end = swingAt(written).time;
    const index = notes.indexOf(note);
    const [before, after] = [notes[index - 1], notes[index + 1]];
    const isJoined = before !== undefined && same(before.time + before.duration, note.time);
    const goesOn = after !== undefined && same(after.time, written);
    const isShort = note.duration < 1 - tolerance;
    const isTop = isJoined && goesOn && tone > before.tone && tone > after.tone;

    let loudness = between(0.8, 0.95);
    let length = 1;
    if (isOff)
    {
        loudness = chance(0.5) ? between(1.15, 1.35) : between(0.85, 1);
    }
    else if (isShort && isJoined && goesOn && !isTop && chance(0.2))
    {
        loudness = between(0.4, 0.55);
    }
    if (isTop)
    {
        loudness += 0.2;
    }
    // longer notes are held
    if (!goesOn && note.duration < 1 + tolerance && chance(isOff ? 0.6 : 0.35))
    {
        loudness += isOff ? 0.15 : 0;
        length = between(0.5, 0.7);
    }
    return {
        time, duration: (end - time) * length, tone, loudness: 1 + (loudness - 1) * swing.accents,
        // the same note again needs a gap to be heard
        legato: goesOn && after.tone !== tone
    };
}
