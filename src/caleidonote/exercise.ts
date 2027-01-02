// Exercises are code written from a few numbers: the higher, the harder. In the text they are one line, like
// exercise({ rhythm: 3, notes: 2, keys: 1, range: 1 }), and sliders change its numbers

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
        about: ['one octave, from C to C', 'an octave and a half', 'almost two octaves', 'more than two octaves',
            'almost three octaves'],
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

// All of the code that an exercise stands for, to change more than its numbers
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
export const easiest: Exercise = { rhythm: 1, notes: 1, keys: 1, range: 1, beats: 4, signature: true };

// exercise({ rhythm: 1 ... }) in the code plays the same as exerciseScript: this is how. The worker makes it a function of
// its own, with everything that scripts can use. It is made of the same lists, and a test checks that both do the same
export const exerciseLibrary = `
const levelNames = ${JSON.stringify(levelNames)};
const easiest = ${JSON.stringify(easiest)};
const allRhythms = [${rhythms.join(', ')}];
const allKeys = ${JSON.stringify(keys)};
const ranges = ${JSON.stringify(ranges)};
const leaps = ${JSON.stringify(leaps)};
const progressions = [${progressions.map(({ chords, approach, chromatic }) =>
    `{ phrase: ([I, ii, iii, IV, V, vi]) => ${chords}, approach: ${approach}, chromatic: ${chromatic} }`).join(', ')}];

return (numbers = {}) =>
{
    const exercise = Object.assign({}, easiest, numbers);
    const unknown = Object.keys(exercise).find(name => !(name in easiest));
    if (unknown)
    {
        throw new Error('Unknown option "' + unknown + '" for exercise. There are: ' + Object.keys(easiest).join(', '));
    }
    const check = (name, min, max) =>
    {
        if (!Number.isInteger(exercise[name]) || exercise[name] < min || exercise[name] > max)
        {
            throw new Error('exercise needs ' + name + ' to be a whole number from ' + min + ' to ' + max);
        }
    };
    levelNames.forEach(name => check(name, 1, ${maxLevel}));
    check('beats', ${minBeats}, ${maxBeats});

    const { rhythm, notes, beats, signature } = exercise;
    const range = ranges[exercise.range - 1];
    set({ meter: beats + '/4' });
    const rhythms = allRhythms[rhythm - 1];
    const keys = shuffle(allKeys[exercise.keys - 1]);
    // four bars in each key. Ties do not go to the next one
    const playKey = (key, melody) => times(4, i => bar(fillBar(rhythms), melody, Object.assign(
        signature ? { signature: key } : {}, rhythm >= ${tiesFrom} ? { tie: i < 3 && chance(0.4) } : {})));
    if (notes <= leaps.length)
    {
        keys.forEach(key => playKey(key, walk(scaleIn(key, range), leaps[notes - 1])));
        return;
    }
    const { phrase, approach, chromatic } = progressions[notes - 1 - leaps.length];
    const phrases = keys.map(key => phrase(chordsIn(key)));
    const solo = line([].concat(...phrases), { range, approach, chromatic });
    keys.forEach(key => playKey(key, solo));
};`;

// As it is in the code. What is as usual is left out
export function writeExercise(exercise: Exercise): string
{
    const numbers = levelNames.map(name => `${name}: ${exercise[name]}`)
        .concat(exercise.beats === easiest.beats ? [] : `beats: ${exercise.beats}`, exercise.signature ? [] : 'signature: false');
    return `exercise({ ${numbers.join(', ')} })`;
}

export type FoundExercise = { exercise: Exercise, start: number, end: number };

// The first exercise in some code, and where it is. null if there is none that sliders could show: its values must be written there
export function findExercise(code: string): FoundExercise | null
{
    // comments and strings are skipped
    const expression = /\/\/.*|\/\*[^]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[^]|[^`\\])*`|\bexercise\(\s*(?:\{([^{}]*)\}\s*)?\)/g;
    for (let m = expression.exec(code); m; m = expression.exec(code))
    {
        if (!m[0].startsWith('exercise'))
        {
            continue;
        }
        const exercise = { ...easiest };
        const isRead = (m[1] || '').split(',').filter((part, i, all) => part.trim() || i < all.length - 1).every(part =>
        {
            const value = /^\s*(\w+)\s*:\s*(\d+|true|false)\s*$/.exec(part);
            const name = value && value[1] as keyof Exercise;
            if (!value || !name || !easiest.hasOwnProperty(name) || (name === 'signature') !== /^[tf]/.test(value[2]))
            {
                return false;
            }
            const number = Number(value[2]);
            Object.assign(exercise, { [name]: name === 'signature' ? value[2] === 'true' : number });
            return name === 'signature' || (name === 'beats' ? number >= minBeats && number <= maxBeats : number >= 1 && number <= maxLevel);
        });
        return isRead ? { exercise, start: m.index, end: m.index + m[0].length } : null;
    }
    return null;
}

// Exercises used to be saved as lines like "rhythm: 3". What is missing or impossible gets the easiest value
export function readOldExercise(text: string): Exercise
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
