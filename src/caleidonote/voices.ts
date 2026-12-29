// The sounds that notes can have, made of a few simple waves

// times: how many times higher than the note. level: how loud, for a note of loudness 1.
// fade: how quickly it dies away while the note is held, in seconds; without it, it does not
type Wave = { type: OscillatorType, times: number, level: number, fade?: number };

export type Voice = {
    name: string,
    about: string,
    waves: Wave[],
    // in seconds
    attack: number,
    release: number,
    // takes away what is higher than this many times the note; the louder, the more is left
    filter?: number
};

export const voices: Voice[] =
[
    {
        name: 'E-piano', about: 'soft, and fades away', attack: 0.005, release: 0.04,
        waves: [
            { type: 'triangle', times: 1, level: 0.3, fade: 1.5 },
            { type: 'sine', times: 2, level: 0.08, fade: 0.4 },
            { type: 'sine', times: 4, level: 0.04, fade: 0.12 }
        ]
    },
    {
        name: 'Horn', about: 'held, and brighter on accents', attack: 0.025, release: 0.03, filter: 4,
        waves: [{ type: 'sawtooth', times: 1, level: 0.32, fade: 6 }]
    },
    {
        name: 'Organ', about: 'held, always the same', attack: 0.008, release: 0.02,
        waves: [
            { type: 'sine', times: 0.5, level: 0.1 },
            { type: 'sine', times: 1, level: 0.16 },
            { type: 'sine', times: 2, level: 0.12 },
            { type: 'sine', times: 3, level: 0.08 }
        ]
    },
    {
        name: 'Vibes', about: 'clear, and rings a little', attack: 0.002, release: 0.09,
        waves: [
            { type: 'sine', times: 1, level: 0.25, fade: 1.2 },
            { type: 'sine', times: 4, level: 0.065, fade: 0.25 },
            { type: 'sine', times: 10, level: 0.015, fade: 0.04 }
        ]
    }
];

// Music is written for the instrument, and sounds higher or lower than that. semitones: how much
export const instruments =
[
    { name: 'C', semitones: 0, about: 'sounds as written' },
    { name: 'B\u266d', semitones: -2, about: 'a written C sounds as B\u266d, like a trumpet' },
    { name: 'E\u266d', semitones: -9, about: 'a written C sounds as E\u266d, like an alto sax' }
];
