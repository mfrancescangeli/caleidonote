import { chooseTonic, chordOnStep, drawable, fifths, major, modeSignature, scalePitch } from './music';
import { generateSteps, Random, Step } from './sequence';
import { Meter, Mode, Pattern, Pitch, PlayedItem } from './types';

// One repetition of the lick, with the final pitches.
// signature: number of sharps, or of flats if negative; null if it is not to be shown.
// meter: only where bars are counted, which is in scripts
export type Repetition =
    { tonic: Pitch, mode: Mode, move: number, signature: number | null, meter?: Meter, items: PlayedItem[],
        // its bar lines have been added, so there can be a whole repetition without any: see addBars.ts
        isBarred?: boolean };

export const initialStep: Step =
{
    key: { degree: 0, alt: 0, fixedSpelling: true },
    mode: major,
    move: 0,
    transpose: 0
};

function alter(pitch: Pitch, alt: number): Pitch
{
    return drawable({ degree: pitch.degree, alt: pitch.alt + alt });
}

function play({ lick, signature: written }: Pattern, step: Step): Repetition
{
    const { mode, move } = step;
    const tonic = chooseTonic(step.key, step.transpose, mode, written);
    const signature = written === null ? null : written + fifths(tonic) + modeSignature(mode);
    const autoChord = chordOnStep(mode, move);
    const items: PlayedItem[] = [];
    lick.forEach(item =>
    {
        switch (item.kind)
        {
            case 'note':
                items.push({ ...item, ...alter(scalePitch(tonic, mode, item.degree + move), item.alt) });
                break;
            case 'rest':
            case 'bar':
                items.push(item);
                break;
            case 'chord':
                // written chords follow the key but not the mode, which would change what they are
                items.push({ ...item, ...alter(scalePitch(tonic, major, item.degree), item.alt) });
                break;
            case 'autoChord':
                if (autoChord !== null)
                {
                    items.push({ kind: 'chord', type: autoChord, ...drawable(scalePitch(tonic, mode, move)) });
                }
                break;
        }
    });
    return { tonic, mode, move, signature, items };
}

// Endless: ask for one repetition at a time.
// start: the values of the settings that the pattern does not have
export function* generatePattern(pattern: Pattern, random: Random = Math.random, start: Step = initialStep): Generator<Repetition>
{
    for (const step of generateSteps(pattern.groups, start, random))
    {
        yield play(pattern, step);
    }
}
