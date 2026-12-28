import { chooseTonic, chordOnStep, drawable, major, scalePitch } from './music';
import { generateSteps, Random, Step } from './sequence';
import { LickItem, Mode, Pattern, Pitch, PlayedItem } from './types';

// One repetition of the lick, with the final pitches
export type Repetition = { tonic: Pitch, mode: Mode, move: number, items: PlayedItem[] };

const initial: Step =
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

function play(lick: LickItem[], step: Step): Repetition
{
    const { mode, move } = step;
    const tonic = chooseTonic(step.key, step.transpose, mode);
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
    return { tonic, mode, move, items };
}

// Endless: ask for one repetition at a time
export function* generatePattern(pattern: Pattern, random: Random = Math.random): Generator<Repetition>
{
    for (const step of generateSteps(pattern.groups, initial, random))
    {
        yield play(pattern.lick, step);
    }
}
