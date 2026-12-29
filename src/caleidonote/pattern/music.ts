import { ChordType } from '../PaintElements/Chord';
import { mod } from '../PaintElements/Utils';
import { Key, Mode, Pitch } from './types';

export const majorScale = [0, 2, 4, 5, 7, 9, 11];

export const modes: { [name: string]: number[] } =
{
    lydian: [0, 2, 4, 6, 7, 9, 11],
    ionian: majorScale,
    major: majorScale,
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    aeolian: [0, 2, 3, 5, 7, 8, 10],
    eolian: [0, 2, 3, 5, 7, 8, 10],
    minor: [0, 2, 3, 5, 7, 8, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    locrian: [0, 1, 3, 5, 6, 8, 10],
    harmonicminor: [0, 2, 3, 5, 7, 8, 11],
    melodicminor: [0, 2, 3, 5, 7, 9, 11],
};

export const major: Mode = { name: 'major', scale: majorScale };

export function toTone(pitch: Pitch): number
{
    return Math.floor(pitch.degree / 7) * 12 + majorScale[mod(pitch.degree, 7)] + pitch.alt;
}

// The same pitch named after a given degree
function spellAs(tone: number, degree: number): Pitch
{
    return { degree, alt: tone - toTone({ degree, alt: 0 }) };
}

// Only single sharps and flats can be drawn, so anything beyond moves to a neighbouring letter
export function drawable(pitch: Pitch): Pitch
{
    let result = pitch;
    while (Math.abs(result.alt) > 1)
    {
        result = spellAs(toTone(pitch), result.degree + Math.sign(result.alt));
    }
    return result;
}

// Position in a scale: step counts scale notes from the tonic
export function scalePitch(tonic: Pitch, mode: Mode, step: number): Pitch
{
    const tone = toTone(tonic) + Math.floor(step / 7) * 12 + mode.scale[mod(step, 7)];
    return spellAs(tone, tonic.degree + step);
}

const letterFifths = [0, 2, 4, -1, 1, 3, 5];

// How many fifths a note is above C: the sharps of its major key, or its flats if negative
export function fifths({ degree, alt }: Pitch): number
{
    return letterFifths[mod(degree, 7)] + 7 * alt;
}

// F C G D A E B, the order in which sharps are added. Flats go the other way
const sharpOrder = [3, 0, 4, 1, 5, 2, 6];

// The degrees (C=0 ... B=6) that a key signature alters, in the order they are written
export function signatureDegrees(signature: number): number[]
{
    const order = signature > 0 ? sharpOrder : sharpOrder.slice().reverse();
    return order.slice(0, Math.abs(signature));
}

const modeFifths: [string, number][] =
[
    ['major', 0], ['mixolydian', -1], ['dorian', -2], ['minor', -3], ['lydian', 1], ['phrygian', -4], ['locrian', -5]
];

// What a mode adds to the signature of the major key on the same tonic.
// Scales without a signature of their own take the one of the most similar mode
export function modeSignature(mode: Mode): number
{
    if (mode.name.endsWith('minor'))
    {
        return -3;
    }
    const shared = (name: string) => modes[name].filter((tone, i) => tone === mode.scale[i]).length;
    return modeFifths.reduce((best, next) => shared(next[0]) > shared(best[0]) ? next : best)[1];
}

function accidentals(tonic: Pitch, mode: Mode): { count: number, canDraw: boolean }
{
    const alts = mode.scale.map((_, step) => Math.abs(scalePitch(tonic, mode, step).alt));
    return { count: alts.reduce((a, b) => a + b, 0), canDraw: Math.max(...alts) <= 1 };
}

// Moves the key by some semitones, and names it so that the scale is as easy to read as possible.
// With a key signature, it is the signature that has to be easy: written is the one of the lick as typed
export function chooseTonic(key: Key, transpose: number, mode: Mode, written: number | null = null): Pitch
{
    const signature = (tonic: Pitch) => fifths(tonic) + (written || 0) + modeSignature(mode);
    const fits = written === null ? accidentals(key, mode).canDraw : Math.abs(signature(key)) <= 7;
    if (key.fixedSpelling && transpose === 0 && fits)
    {
        return { degree: key.degree, alt: key.alt };
    }

    const tone = toTone(key) + transpose;
    const octaveStart = Math.floor(tone / 12) * 7;
    let best: Pitch = { degree: key.degree, alt: key.alt };
    let bestCost = Infinity;
    for (let degree = octaveStart - 1; degree <= octaveStart + 7; ++degree)
    {
        const tonic = spellAs(tone, degree);
        if (written !== null)
        {
            // the tonic is where C goes, so it can be a double flat that is never drawn:
            // F# major up to Ab moves C to Ebb
            const size = Math.abs(signature(tonic)) + (signature(tonic) > 0 ? 0.5 : 0);
            if (size < bestCost)
            {
                best = tonic;
                bestCost = size;
            }
            continue;
        }
        if (Math.abs(tonic.alt) > 1)
        {
            continue;
        }
        const { count, canDraw } = accidentals(tonic, mode);
        // on a tie prefer flats, as the rest of the app does
        const cost = count + (canDraw ? 0 : 100) + (tonic.alt > 0 ? 0.5 : 0);
        if (cost < bestCost)
        {
            best = tonic;
            bestCost = cost;
        }
    }
    return best;
}

export const chordTypes: { [name: string]: ChordType } =
{
    '': ChordType.maj, 'maj': ChordType.maj,
    'maj7': ChordType.maj7, 'M7': ChordType.maj7, 'maj9': ChordType.maj9,
    'm': ChordType.m, 'min': ChordType.m, '-': ChordType.m,
    'm6': ChordType.m6, '-6': ChordType.m6,
    'm7': ChordType.m7, 'min7': ChordType.m7, '-7': ChordType.m7,
    'mMaj7': ChordType.mMaj7, 'mmaj7': ChordType.mMaj7,
    'aug': ChordType.aug, '+': ChordType.aug, 'aug7': ChordType.aug7, '+7': ChordType.aug7,
    'aug9': ChordType.aug9, '+9': ChordType.aug9, 'augMaj7': ChordType.augMaj7, 'augmaj7': ChordType.augMaj7,
    'dim': ChordType.dim, 'dim7': ChordType.dim7, 'hdim': ChordType.hdim, 'm7b5': ChordType.hdim,
    'sus4': ChordType.sus4, '6': ChordType._6, '7': ChordType._7, '7b5': ChordType._7b5,
    '9': ChordType._9, '11': ChordType._11,
};

const seventhChords: { [intervals: string]: ChordType } =
{
    '4,7,11': ChordType.maj7, '4,7,10': ChordType._7, '3,7,10': ChordType.m7,
    '3,7,11': ChordType.mMaj7, '3,6,10': ChordType.hdim, '3,6,9': ChordType.dim7,
    '4,8,11': ChordType.augMaj7, '4,8,10': ChordType.aug7, '4,6,10': ChordType._7b5,
};

const triads: { [intervals: string]: ChordType } =
{
    '4,7': ChordType.maj, '3,7': ChordType.m, '3,6': ChordType.dim, '4,8': ChordType.aug, '5,7': ChordType.sus4,
};

// The chord obtained by stacking thirds on a note of the scale.
// Unusual custom scales can give chords that have no name here: better none than a wrong one.
export function chordOnStep(mode: Mode, step: number): ChordType | null
{
    const tone = (s: number) => Math.floor(s / 7) * 12 + mode.scale[mod(s, 7)];
    const intervals = [2, 4, 6].map(third => tone(step + third) - tone(step));
    const seventh = seventhChords[intervals.join()];
    if (seventh !== undefined)
    {
        return seventh;
    }
    const triad = triads[intervals.slice(0, 2).join()];
    return triad === undefined ? null : triad;
}
