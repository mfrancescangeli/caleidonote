import { ChordType } from '../PaintElements/Chord';

// Degrees are diatonic steps (C=0 ... B=6, +7 per octave), alt is in semitones.
export type Pitch = { degree: number, alt: number };

// fixedSpelling: the user named this key, so C# should not silently become Db
export type Key = Pitch & { fixedSpelling: boolean };

// scale: semitones above the tonic, always seven of them
export type Mode = { name: string, scale: number[] };

export type Order = 'forward' | 'pingpong' | 'shuffle' | 'random';

export type Setting =
    { name: 'key', values: Key[], order: Order }
    | { name: 'mode', values: Mode[], order: Order }
    | { name: 'move', values: number[], order: Order }
    | { name: 'transpose', values: number[], order: Order };

// 6/8 is { count: 6, unit: 8 }
export type Meter = { count: number, unit: number };

export type Tuplet = { id: number, size: number };

// denominator and dots are what NoteCreator.length() expects
type Timed = { denominator: number, dots: number };

export type NoteItem = Timed & Pitch &
{
    kind: 'note',
    beam: number,           // notes with the same number share a beam
    tuplet: Tuplet | null,
    tied: boolean           // tied to the next note, which can be in the next repetition
};
export type RestItem = Timed & { kind: 'rest', tuplet?: Tuplet };
export type BarStyle = '|' | '||' | '|]';
export type BarItem = { kind: 'bar', style: BarStyle };
export type ChordItem = Pitch & { kind: 'chord', type: ChordType };
export type AutoChordItem = { kind: 'autoChord' };

export type LickItem = NoteItem | RestItem | BarItem | ChordItem | AutoChordItem;
export type PlayedItem = NoteItem | RestItem | BarItem | ChordItem;

export type Pattern =
{
    // outermost (slowest) first; settings in the same group change together
    groups: Setting[][],
    lick: LickItem[],
    // the key the lick is written in, for the key signature: fifths above C (F is -1). null shows none
    signature: number | null
};

// line and column start from 1
export type ParseError = { message: string, line: number, column: number };
export type ParseResult = { ok: true, pattern: Pattern } | { ok: false, error: ParseError };
