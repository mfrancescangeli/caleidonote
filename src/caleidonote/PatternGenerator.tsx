import { Clef, treble } from './clefs';
import { Generator } from './Generator';
import { NoteCreator } from './NoteCreator';
import Beam from './PaintElements/Beam';
import Chord, { chordName } from './PaintElements/Chord';
import { nameOfDegree } from './noteNames';
import Note from './PaintElements/Note';
import Rest from './PaintElements/Rest';
import Symbol from './PaintElements/Symbol';
import { mod } from './PaintElements/Utils';
import { generatePattern, Repetition } from './pattern/generatePattern';
import { signatureDegrees, toTone } from './pattern/music';
import { Random } from './pattern/sequence';
import { Meter, NoteItem, Pattern, RestItem, Tuplet } from './pattern/types';
import { beatsOf } from './script/writeBar';
import { duration, noteSpacing } from './spacing';
import { Beat, SoundingNote } from './Timeline';
import { SoundingChord } from './voicing';

// leaves some time before the first note gets to where it is played
const startX = 260;
const repetitionGap = 20;
const minChordDistance = 70;
const chordGap = 10;
// between a chord name and what is under it
const chordClearance = 6;
// higher than this it would go out of the score
const highestChord = -102;
// between a sharp, flat or natural and the note before it: more than to its own note
const minSignDistance = 7;
// ties start at least this far from the middle of the note, and go this high
const tieStart = 8;
const tieHeight = 16;

const leftOf = (s: Symbol) => s.centerX + s.bb.left();

// Floating point leaves tuplets a little off
const tolerance = 0.001;
const ticksPerCrotchet = 16;

// Gives one repetition at a time, or undefined if there is none ready yet
export type Source = () => Repetition | undefined;

export function patternSource(pattern: Pattern, random?: Random): Source
{
    const repetitions = generatePattern(pattern, random);
    return () => repetitions.next().value;
}

// Turns a pattern, or anything else that gives repetitions, into symbols, one whole repetition at a time.
// That way every beam exists, and has set the stems of its notes, before any of them is drawn.
export class PatternGenerator implements Generator
{
    clef: Clef;
    private creator: NoteCreator;
    private source: Source;
    private pending: Symbol[] = [];
    // the last note, if it is tied to the next repetition, and what waits because it goes after that tie
    private tieFrom: Note | null = null;
    private afterTie: Symbol[] = [];
    private nextChordX = 0;
    // the last sharp or flat of each degree in the current bar
    private altInBar: { [degree: number]: number } = {};
    // the last key signature written; at the beginning there is none, as in C major
    private signature = 0;
    private meter: Meter | null = null;
    // in crotchets, up to the end of what is laid out
    private time = 0;
    private nextBeat = 0;
    private atBarStart = false;
    private beatInBar = 0;
    private beats: Beat[] = [];
    private notes: SoundingNote[] = [];
    private chords: SoundingChord[] = [];
    private lastNote: SoundingNote | null = null;

    constructor(music: Pattern | Source, random?: Random, clef: Clef = treble)
    {
        this.clef = clef;
        this.creator = new NoteCreator(clef);
        this.source = typeof music === 'function' ? music : patternSource(music, random);
        this.creator.moveCursor(startX);
    }

    getBackgroundSymbols = (): Symbol[] =>
    {
        return [this.creator.createStaff()];
    }

    fetchSymbol = (): { s: Symbol, linkedToPrevious: boolean } | undefined =>
    {
        while (this.pending.length === 0)
        {
            const repetition = this.source();
            if (!repetition)
            {
                return undefined;
            }
            // the painter stops at the first symbol out of sight, so they must go from left to right
            const symbols = this.afterTie.concat(this.layOut(repetition)).sort((a, b) => leftOf(a) - leftOf(b));
            const end = this.tieFrom ? this.tieFrom.centerX + tieStart : Infinity;
            this.pending = symbols.filter(s => leftOf(s) < end);
            this.afterTie = symbols.filter(s => leftOf(s) >= end);
        }
        return { s: this.pending.shift() as Symbol, linkedToPrevious: false };
    }

    takeBeats = (): Beat[] =>
    {
        const { beats } = this;
        this.beats = [];
        return beats;
    }

    takeNotes = (): SoundingNote[] =>
    {
        const { notes } = this;
        this.notes = [];
        return notes;
    }

    takeChords = (): SoundingChord[] =>
    {
        const { chords } = this;
        this.chords = [];
        return chords;
    }

    private addSoundingNote = (item: NoteItem, time: number, symbol: Note): void =>
    {
        const length = duration(item.denominator, item.dots, item.tuplet);
        if (this.lastNote && this.lastNote.open)
        {
            this.lastNote.duration += length;
            this.lastNote.open = item.tied;
            this.lastNote.symbols.push(symbol);
        }
        else
        {
            this.lastNote = { time, duration: length, tone: toTone(item) + 12 * this.clef.octaves, open: item.tied,
                name: nameOfDegree(item.degree, item.alt), symbols: [symbol] };
            this.notes.push(this.lastNote);
        }
    }

    // The beats from this.time to the end. They are counted from each bar line; without any, they just go on.
    // onsets: where each note or rest starts, with the end as the last one. barTimes: where the bars end
    private addBeats = (onsets: { time: number, x: number }[], barTimes: number[], meter?: Meter): void =>
    {
        const end = onsets[onsets.length - 1].time;
        const add = (time: number, accent: boolean, backbeat: boolean) =>
        {
            const next = Math.max(1, onsets.findIndex(onset => onset.time > time + tolerance));
            const [from, to] = [onsets[next - 1], onsets[next]];
            this.beats.push({ time, x: from.x + (to.x - from.x) * (time - from.time) / (to.time - from.time), accent, backbeat });
        };

        let start = this.time;
        barTimes.concat(end).forEach((until, i) =>
        {
            if (until > start + tolerance)
            {
                const lengths = meter ? beatsOf(meter).map(ticks => ticks / ticksPerCrotchet) : [];
                // 0 if it is not known. In odd bars, all of the beats but the first one are like 2 and 4
                const count = lengths.length || (this.atBarStart && i < barTimes.length ? Math.round(until - start) : 0);
                if (this.atBarStart)
                {
                    this.nextBeat = start;
                    this.beatInBar = 0;
                }
                for (let n = 0; this.nextBeat < until - tolerance; ++n)
                {
                    add(this.nextBeat, this.atBarStart && n === 0, count % 2 === 1 ? this.beatInBar > 0 : this.beatInBar % 2 === 1);
                    ++this.beatInBar;
                    this.nextBeat += lengths[n] || 1;
                }
                this.atBarStart = false;
            }
            start = until;
            this.atBarStart = this.atBarStart || i < barTimes.length;
        });
        this.time = end;
    }

    applyOffset = (offset: number): void =>
    {
        this.beats.forEach(beat => { beat.x += offset; });
        this.creator.moveCursor(offset);
        this.nextChordX += offset;
        this.pending.concat(this.afterTie).forEach(s => { s.centerX += offset; });
    }

    // Chord names are all at the same height, above the highest thing that one of them has below
    private raiseChords = (chords: Chord[], symbols: Symbol[]): void =>
    {
        const margin = 8;   // half a note, or the flag on its right
        let y = Infinity;
        chords.forEach(chord =>
        {
            const left = chord.centerX + chord.bb.left();
            const right = chord.centerX + chord.bb.right();
            y = Math.min(y, chord.centerY);
            symbols.forEach(s =>
            {
                const sign = s instanceof Note ? s.signLeft() : null;
                const symbolLeft = s.centerX + (sign === null ? s.bb.left() - margin : sign);
                const symbolRight = s.centerX + s.bb.right() + margin;
                if (!(s instanceof Chord) && symbolLeft < right && symbolRight > left)
                {
                    // a sharp or natural is taller than its note
                    const top = Math.min(s.bb.top(), sign === null ? 0 : -14, s === this.tieFrom ? -tieHeight : 0);
                    y = Math.min(y, s.centerY + top - chordClearance);
                }
            });
        });
        chords.forEach(chord => { chord.centerY = Math.max(y, highestChord); });

        // what comes next does not know about these names, so it starts after the last one
        if (chords.length > 0)
        {
            const last = chords[chords.length - 1];
            this.creator.moveCursorTo(last.centerX + last.bb.right() + chordGap);
        }
    }

    // Whether a note needs a sign, with a key signature: only if it is not what one would read without
    private needsSign = (degree: number, alt: number, signature: number): boolean =>
    {
        const inSignature = signatureDegrees(signature).includes(mod(degree, 7)) ? Math.sign(signature) : 0;
        const inBar = this.altInBar[degree];
        return alt !== (inBar === undefined ? inSignature : inBar);
    }

    private layOut = ({ items, signature, meter, isBarred }: Repetition): Symbol[] =>
    {
        const creator = this.creator;
        const symbols: Symbol[] = [];
        const tuplets: { [id: number]: Symbol[] } = {};
        const addToTuplet = (s: Symbol, tuplet?: Tuplet | null) =>
        {
            if (tuplet)
            {
                tuplets[tuplet.id] = (tuplets[tuplet.id] || []).concat(s);
            }
        };
        let previous: Note | null = null;
        const ties: [Note, Note][] = [];
        const chords: Chord[] = [];
        let time = this.time;
        const onsets: { time: number, x: number }[] = [];
        const barTimes: number[] = [];
        const addOnset = (s: Symbol, { denominator, dots, tuplet }: NoteItem | RestItem) =>
        {
            onsets.push({ time, x: s.centerX });
            time += duration(denominator, dots, tuplet);
        };
        const hasBars = isBarred || items.some(item => item.kind === 'bar');
        if (time === 0 && hasBars)
        {
            this.atBarStart = true;
        }

        // without bar lines, each repetition is read on its own
        if (!hasBars)
        {
            this.altInBar = {};
        }

        // the current one stays next to the clef, so only changes are written
        if (signature !== null && signature !== this.signature)
        {
            symbols.push(creator.createSignature(signature, this.signature));
            this.signature = signature;
            this.altInBar = {};
        }

        if (meter && !(this.meter && this.meter.count === meter.count && this.meter.unit === meter.unit))
        {
            symbols.push(creator.createTimeSignature(meter));
            this.meter = meter;
        }

        let beam: number | null = null;
        const closeBeam = () =>
        {
            if (beam !== null)
            {
                symbols.push(...Array.from(creator.endGroup()));
                beam = null;
            }
        };

        items.forEach(item =>
        {
            if (item.kind === 'chord')
            {
                const chord = creator.chord(item.degree, item.alt, item.type);
                // keep chord names from being written over each other
                const missing = this.nextChordX - chord.centerX;
                if (missing > 0)
                {
                    chord.centerX += missing;
                    creator.moveCursor(missing);
                }
                this.nextChordX = chord.centerX + Math.max(minChordDistance, chord.bb.w + chordGap);
                symbols.push(chord);
                chords.push(chord);
                this.chords.push({ time, root: toTone(item), type: item.type, name: chordName(item.degree, item.alt, item.type) });
                return;
            }

            if (item.kind === 'bar')
            {
                closeBeam();
                this.altInBar = {};
                symbols.push(creator.createBar(item.style));
                barTimes.push(time);
                return;
            }

            // quarter notes and longer have no beam, and interrupt the current one
            const canBeam = item.denominator >= 8;
            if (!canBeam || (item.kind === 'note' && item.beam !== beam))
            {
                closeBeam();
            }
            creator.length(item.denominator, item.dots);
            if (item.kind === 'rest')
            {
                const [rest] = Array.from(creator.generateRest(noteSpacing(item.denominator, item.dots, item.tuplet)));
                symbols.push(rest);
                addToTuplet(rest, item.tuplet);
                addOnset(rest, item);
                this.tieFrom = null;
                return;
            }

            if (canBeam && beam === null)
            {
                creator.startGroup();
                beam = item.beam;
            }
            const [note] = Array.from(creator.generateNote(item.degree, item.alt,
                noteSpacing(item.denominator, item.dots, item.tuplet)));
            symbols.push(note);
            if (signature === null)
            {
                // sharps and flats are always written, so only going back to a plain note needs a sign
                note.natural = item.alt === 0 && !!this.altInBar[item.degree] && !this.tieFrom;
                this.altInBar[item.degree] = item.alt;
            }
            else if (!this.tieFrom)
            {
                const signed = this.needsSign(item.degree, item.alt, signature);
                note.natural = signed && item.alt === 0;
                note.alt = signed ? item.alt : 0;
                // a tied note does not count: its sign is not valid after the next bar line
                this.altInBar[item.degree] = item.alt;
            }
            if (this.tieFrom)
            {
                ties.push([this.tieFrom, note]);
                // a tie carries the sharp or flat over, so it is not written again
                note.alt = 0;
            }
            const signLeft = note.signLeft();
            if (signLeft !== null && previous)
            {
                const missing = previous.centerX + previous.headRight() + minSignDistance
                    - (note.centerX + signLeft);
                if (missing > 0)
                {
                    note.centerX += missing;
                    creator.moveCursor(missing);
                }
            }
            previous = note;
            this.tieFrom = item.tied ? note : null;
            addToTuplet(note, item.tuplet);
            this.addSoundingNote(item, time, note);
            addOnset(note, item);
        });
        closeBeam();
        // a bar line at the end already separates the repetitions
        if (items[items.length - 1].kind !== 'bar')
        {
            creator.moveCursor(repetitionGap);
        }

        symbols.forEach(beam => beam instanceof Beam && symbols.forEach(rest =>
        {
            if (rest instanceof Rest && Math.abs(rest.centerX - beam.centerX) < beam.bb.w/2)
            {
                beam.clear(rest);
            }
        }));

        // these depend on the stems, so they come after all the beams
        ties.forEach(([from, to]) => symbols.push(creator.createTie(from, to)));
        Object.values(tuplets).forEach(all =>
        {
            const notes = all.filter(s => s instanceof Note);
            // a beam over exactly these notes shows already which ones they are
            const ownBeam = all[0] instanceof Note && all[all.length - 1] instanceof Note && symbols.some(s => s instanceof Beam
                && s.notes.length === notes.length && s.notes.every((note, i) => note === notes[i]));
            symbols.push(creator.createNPlet(all, !ownBeam));
        });

        this.raiseChords(chords, symbols);
        this.addBeats(onsets.concat({ time, x: creator.getCursor() }), barTimes, meter);
        return symbols;
    }
}

export default PatternGenerator;
