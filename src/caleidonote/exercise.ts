// Exercises are scripts written from a few numbers: the higher, the harder

export type Level = 'rhythm' | 'notes' | 'keys' | 'range';
export type Exercise = { [level in Level]: number } & { beats: number, signature: boolean };

export const maxLevel = 5;
export const minBeats = 2;
export const maxBeats = 6;

type Description = { name: string, about: string[] };

export const levels: { [level in Level]: Description } =
{
    rhythm: {
        name: 'Rhythm',
        about: ['crotchets and minims', 'quavers', 'dotted crotchets and rests', 'semiquavers and triplets', 'syncopation, across the beats and the bar line'],
    },
    notes: {
        name: 'Notes',
        about: ['by step along the scale', 'the scale, with small leaps', 'notes of the chords, joined by the scale',
            'ii-V-I, with some approach notes', 'two chords in a bar, mostly approached by semitones'],
    },
    keys: {
        name: 'Keys',
        about: ['only C', 'C, G and F', 'up to two sharps or flats', 'up to four sharps or flats', 'all twelve'],
    },
    range: {
        name: 'Range',
        about: ['one octave, from middle C', 'up to the top line', 'one ledger line below and above', 'two ledger lines',
            'three ledger lines'],
    },
};

const rhythms = [
    "{ 'x4': 4, 'x8': 1 }",
    "{ 'x2x': 3, 'x4': 3, 'x8': 1 }",
    "{ 'x2x': 4, 'x4': 2, 'x6x2': 2, 'z2x': 1, 'z4': 1 }",
    "{ 'x2x': 3, 'x4': 1, 'xxxx': 1, 'x2x1x': 1, 'xxx2': 1, 'x3x1': 1, '(3x2xx': 1, 'z2x': 1 }",
    "{ 'x2': 3, 'x3': 3, 'x1x': 2, 'x4': 1, 'x6': 1, 'z2': 1, '(3x2xx': 1, '(3x2zx': 0.5, '(3z2xx': 0.5 }",
];
// The first level with notes tied to the next bar
const tiesFrom = 5;
// Each one is played once before they start again
const keys = ['C C C C', 'C G F', 'C G F D Bb', 'C G F D Bb A Eb E Ab', 'C G F D Bb A Eb E Ab B Db Gb'];
const ranges = ['C c', 'C f', 'C a', "A, c'", "F, e'"];
// How far the scale can leap, for the first levels of notes
const leaps = [1, 4];
// Four bars of chords for the other ones, and how to play on them
const progressions = [
    { chords: '[I, pick([iii, IV, vi]), ii, V]', approach: 0, chromatic: 0 },
    { chords: '[ii, V, I, I]', approach: 0.6, chromatic: 0.4 },
    { chords: '[[ii, V], [iii, vi], [ii, V], I]', approach: 1, chromatic: 0.8 },
];

export function exerciseScript(exercise: Exercise): string
{
    const range = `"${ranges[exercise.range - 1]}"`;
    const ties = exercise.rhythm >= tiesFrom;
    const options = [
        ...(exercise.signature ? ['signature: key'] : []),
        // not to the next key
        ...(ties ? ['tie: i < 3 && chance(0.4)'] : []),
    ].join(', ');
    const end = options && `, { ${options} }`;
    const each = ties ? 'i' : '()';
    const start = [
        `set({ meter: '${exercise.beats}/4' });`,
        '// how often each rhythm comes up',
        `const rhythms = ${rhythms[exercise.rhythm - 1]};`,
        '// four bars in each key',
        `const keys = shuffle('${keys[exercise.keys - 1]}');`,
        '',
    ];
    if (exercise.notes <= leaps.length)
    {
        return [
            ...start,
            'keys.forEach(key => {',
            `  const melody = walk(scaleIn(key, ${range}), ${leaps[exercise.notes - 1]});`,
            `  times(4, ${each} => bar(fillBar(rhythms), melody${end}));`,
            '});',
        ].join('\n');
    }
    const { chords, approach, chromatic } = progressions[exercise.notes - 1 - leaps.length];
    return [
        ...start,
        'const phrases = keys.map(key => {',
        '  const [I, ii, iii, IV, V, vi] = chordsIn(key);',
        `  return ${chords};`,
        '});',
        `const solo = line([].concat(...phrases), { range: ${range}, approach: ${approach}, chromatic: ${chromatic} });`,
        `keys.forEach(key => times(4, ${each} => bar(fillBar(rhythms), solo${end})));`,
    ].join('\n');
}

const levelNames = Object.keys(levels) as Level[];

// As it is saved
export function writeExercise(exercise: Exercise): string
{
    return levelNames.map(name => `${name}: ${exercise[name]}`)
        .concat(`beats: ${exercise.beats}`, `signature: ${exercise.signature ? 'yes' : 'no'}`).join('\n');
}

// What is missing or impossible gets the easiest value
export function readExercise(text: string): Exercise
{
    const number = (name: string, min: number, max: number, otherwise: number) =>
    {
        const m = new RegExp(`^${name}: *(\\d+)`, 'm').exec(text);
        return m ? Math.min(max, Math.max(min, Number(m[1]))) : otherwise;
    };
    const level = (name: Level) => number(name, 1, maxLevel, 1);
    return {
        rhythm: level('rhythm'),
        notes: level('notes'),
        keys: level('keys'),
        range: level('range'),
        beats: number('beats', minBeats, maxBeats, 4),
        signature: !/^signature: *no/m.test(text),
    };
}
