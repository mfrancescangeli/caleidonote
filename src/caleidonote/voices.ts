import { bass, Clef, treble } from './clefs';

// The sounds that notes can have, made of a few simple waves

// times: how many times higher than the note. level: how loud, for a note of loudness 1.
// fade: how quickly it dies away while the note is held, in seconds; without it, it does not.
// detune: in hundredths of a semitone
type Wave = { type: OscillatorType, times: number, level: number, fade?: number, detune?: number };

export type Voice = {
    name: string,
    about: string,
    waves: Wave[],
    // in seconds
    attack: number,
    release: number,
    // takes away what is higher than this many times the note; the louder, the more is left
    filter?: number,
    // the same colour however loud it is
    steady?: boolean
};

const ePiano: Voice =
{
    name: 'E-piano', about: 'soft, and fades away', attack: 0.005, release: 0.04,
    waves: [
        { type: 'triangle', times: 1, level: 0.3, fade: 1.5 },
        { type: 'sine', times: 2, level: 0.08, fade: 0.4 },
        { type: 'sine', times: 4, level: 0.04, fade: 0.12 }
    ]
};

const horn: Voice =
{
    name: 'Horn', about: 'held, and brighter on accents', attack: 0.025, release: 0.03, filter: 4,
    waves: [{ type: 'sawtooth', times: 1, level: 0.32, fade: 6 }]
};

const organ: Voice =
{
    name: 'Organ', about: 'held, always the same', attack: 0.008, release: 0.02, steady: true,
    waves: [
        { type: 'sine', times: 0.5, level: 0.1 },
        { type: 'sine', times: 1, level: 0.16 },
        { type: 'sine', times: 2, level: 0.12 },
        { type: 'sine', times: 3, level: 0.08 }
    ]
};

// lighter: held chords would cover the melody, and be muddy with something lower than the bass
const chordOrgan: Voice =
{
    ...organ, about: 'held, until the next chord',
    waves: [
        { type: 'sine', times: 1, level: 0.12 },
        { type: 'sine', times: 2, level: 0.08 },
        { type: 'sine', times: 3, level: 0.04 }
    ]
};

const vibes: Voice =
{
    name: 'Vibes', about: 'clear, and rings a little', attack: 0.002, release: 0.09,
    waves: [
        { type: 'sine', times: 1, level: 0.25, fade: 1.2 },
        { type: 'sine', times: 4, level: 0.065, fade: 0.25 },
        { type: 'sine', times: 10, level: 0.015, fade: 0.04 }
    ]
};

// too slow for a melody
const strings: Voice =
{
    name: 'Strings', about: 'held, with a soft start', attack: 0.15, release: 0.12, filter: 3.5, steady: true,
    waves: [
        { type: 'sawtooth', times: 1, level: 0.16, detune: -6 },
        { type: 'sawtooth', times: 1, level: 0.16, detune: 6 }
    ]
};

export const voices = [ePiano, horn, organ, vibes];
export const chordVoices = [ePiano, vibes, chordOrgan, strings];

// Music is written for the instrument, and sounds higher or lower than that. semitones: how much
// The clef too depends on the instrument
export const instruments: { name: string, semitones: number, clef: Clef, about: string }[] =
[
    { name: 'C', semitones: 0, clef: treble, about: 'sounds as written' },
    { name: 'B\u266d', semitones: -2, clef: treble, about: 'a written C sounds as B\u266d, like a trumpet' },
    { name: 'E\u266d', semitones: -9, clef: treble, about: 'a written C sounds as E\u266d, like an alto sax' },
    { name: 'Bass clef', semitones: 0, clef: bass, about: 'two octaves lower, sounds as written, like a cello or a trombone' }
];
