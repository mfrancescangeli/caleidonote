import { mod } from './PaintElements/Utils';
import { ChordType } from './PaintElements/Chord';

// A chord name as it is heard. time: in crotchets. root: semitones above middle C, in any octave. name: as written
export type SoundingChord = { time: number, root: number, type: ChordType, name?: string };
// tones: the bass is the first one
export type PlayedChord = { time: number, duration: number, tones: number[] };

// What is played over the bass, in semitones from it: what makes the chord what it is
const intervals: { [type: number]: number[] } =
{
    [ChordType.maj]: [4, 7],
    [ChordType.maj7]: [4, 7, 11],
    [ChordType.maj9]: [4, 11, 14],
    [ChordType.m]: [3, 7],
    [ChordType.m6]: [3, 7, 9],
    [ChordType.m7]: [3, 7, 10],
    [ChordType.mMaj7]: [3, 7, 11],
    [ChordType.aug]: [4, 8],
    [ChordType.aug7]: [4, 8, 10],
    [ChordType.aug9]: [4, 10, 14],
    [ChordType.augMaj7]: [4, 8, 11],
    [ChordType.dim]: [3, 6],
    [ChordType.dim7]: [3, 6, 9],
    [ChordType.hdim]: [3, 6, 10],
    [ChordType.sus4]: [5, 7],
    [ChordType._6]: [4, 7, 9],
    [ChordType._7]: [4, 7, 10],
    [ChordType._7b5]: [4, 6, 10],
    [ChordType._9]: [4, 10, 14],
    [ChordType._11]: [5, 10, 14]
};

// Both an octave wide, so every note has one place there and chords stay near each other.
// Mostly under the melody, but not so low that they become muddy, or that a phone cannot play them
const lowestBass = -17;     // G
const lowestTone = -7;      // F

const placeFrom = (lowest: number, tone: number) => lowest + mod(tone - lowest, 12);

export function voicing({ root, type }: SoundingChord): number[]
{
    return [placeFrom(lowestBass, root)]
        .concat(intervals[type].map(interval => placeFrom(lowestTone, root + interval)).sort((a, b) => a - b));
}
