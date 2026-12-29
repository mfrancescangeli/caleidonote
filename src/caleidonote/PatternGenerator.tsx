import { Generator } from './Generator';
import { NoteCreator } from './NoteCreator';
import Beam from './PaintElements/Beam';
import Chord from './PaintElements/Chord';
import Note from './PaintElements/Note';
import Symbol from './PaintElements/Symbol';
import { mod } from './PaintElements/Utils';
import { generatePattern, Repetition } from './pattern/generatePattern';
import { signatureDegrees } from './pattern/music';
import { Random } from './pattern/sequence';
import { Meter, Pattern } from './pattern/types';
import { noteSpacing } from './spacing';

// clear of the clef
const startX = 70;
const repetitionGap = 20;
const minChordDistance = 70;
const chordGap = 10;
// between a chord name and what is under it
const chordClearance = 6;
// higher than this it would go out of the score
const highestChord = -102;
// between a sharp, flat or natural and the note before it: more than to its own note
const minSignDistance = 7;

// Gives one repetition at a time, or undefined if there is none ready yet
export type Source = () => Repetition | undefined;

// Turns a pattern, or anything else that gives repetitions, into symbols, one whole repetition at a time.
// That way every beam exists, and has set the stems of its notes, before any of them is drawn.
export class PatternGenerator implements Generator
{
    private creator = new NoteCreator();
    private source: Source;
    private pending: Symbol[] = [];
    private nextChordX = 0;
    // the last sharp or flat of each degree in the current bar
    private altInBar: { [degree: number]: number } = {};
    // the last key signature written; at the beginning there is none, as in C major
    private signature = 0;
    private meter: Meter | null = null;

    constructor(music: Pattern | Source, random?: Random)
    {
        if (typeof music === 'function')
        {
            this.source = music;
        }
        else
        {
            const repetitions = generatePattern(music, random);
            this.source = () => repetitions.next().value;
        }
        this.creator.moveCursor(startX);
    }

    getBackgroundSymbols = (): Symbol[] =>
    {
        return [this.creator.createStaff()];
    }

    fetchSymbol = (): { s: Symbol, linkedToPrevious: boolean } | undefined =>
    {
        if (this.pending.length === 0)
        {
            const repetition = this.source();
            this.pending = repetition ? this.layOut(repetition) : [];
        }
        const s = this.pending.shift();
        return s && { s, linkedToPrevious: false };
    }

    applyOffset = (offset: number): void =>
    {
        this.creator.moveCursor(offset);
        this.nextChordX += offset;
        this.pending.forEach(s => { s.centerX += offset; });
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
                    const top = Math.min(s.bb.top(), sign === null ? 0 : -14);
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

    private layOut = ({ items, signature, meter }: Repetition): Symbol[] =>
    {
        const creator = this.creator;
        const symbols: Symbol[] = [];
        const tuplets: { [id: number]: Note[] } = {};
        let tieFrom: Note | null = null;
        let previous: Note | null = null;
        const ties: [Note, Note][] = [];
        const chords: Chord[] = [];

        // without bar lines, each repetition is read on its own
        if (!items.some(item => item.kind === 'bar'))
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
                return;
            }

            if (item.kind === 'bar')
            {
                closeBeam();
                this.altInBar = {};
                symbols.push(creator.createBar(item.style));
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
                symbols.push(...Array.from(creator.generateRest(noteSpacing(item.denominator, item.dots))));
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
                note.natural = item.alt === 0 && !!this.altInBar[item.degree] && !tieFrom;
                this.altInBar[item.degree] = item.alt;
            }
            else if (!tieFrom)
            {
                const signed = this.needsSign(item.degree, item.alt, signature);
                note.natural = signed && item.alt === 0;
                note.alt = signed ? item.alt : 0;
                // a tied note does not count: its sign is not valid after the next bar line
                this.altInBar[item.degree] = item.alt;
            }
            if (tieFrom)
            {
                ties.push([tieFrom, note]);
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
            tieFrom = item.tied ? note : null;
            if (item.tuplet)
            {
                const { id } = item.tuplet;
                tuplets[id] = (tuplets[id] || []).concat(note);
            }
        });
        closeBeam();
        // a bar line at the end already separates the repetitions
        if (items[items.length - 1].kind !== 'bar')
        {
            creator.moveCursor(repetitionGap);
        }

        // these depend on the stems, so they come after all the beams
        ties.forEach(([from, to]) => symbols.push(creator.createTie(from, to)));
        Object.values(tuplets).forEach(notes =>
        {
            // a beam over exactly these notes shows already which ones they are
            const ownBeam = symbols.some(s => s instanceof Beam
                && s.notes.length === notes.length && s.notes.every((note, i) => note === notes[i]));
            symbols.push(creator.createNPlet(notes, !ownBeam));
        });

        this.raiseChords(chords, symbols);

        // the painter stops at the first symbol out of sight, so they must go from left to right
        const left = (s: Symbol) => s.centerX + s.bb.left();
        return symbols.sort((a, b) => left(a) - left(b));
    }
}

export default PatternGenerator;
