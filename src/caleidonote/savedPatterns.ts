import { writeExercise } from './exercise';

// The text has everything: see piece.ts. The one of an exercise has its numbers instead of music and code: see exercise.ts
export type NamedPattern = { name: string, text: string, kind?: 'exercise' };

const storageKey = 'caleidonote.patterns';

export const examples: NamedPattern[] =
[
    { name: 'All keys, shuffled', text: 'key: chromatic shuffle\n"C" CDEG' },
    { name: 'All modes from C', text: 'key: C\nmode: lydian ionian mixolydian dorian aeolian phrygian locrian\nCDEF GABc' },
    { name: 'Up and down the scale, round the fourths', text: 'key: fourths\nmove: 0..7 pingpong\n"auto" CDEG' },
    { name: 'ii-V-I in all keys', text: 'transpose: 0..11 shuffle\nkey: D G C & mode: dorian mixolydian ionian\n"auto" CDEG' },
    {
        name: 'A bit of everything',
        text: [
            '% ii-V-I with a bit of everything',
            'transpose: -5..6 shuffle',
            'L: 1/16',
            '"Dm7" D2F A3c1 (3c2BA z^F |',
            '"G7" GB df _a4 g- |',
            '"Cmaj7" g e c8 ||',
        ].join('\n')
    },
    {
        name: 'Longer pattern with key signature',
        text: [
            '% the notes are written in C, and so is the signature',
            'signature: C',
            'transpose: -5..6 shuffle',
            '"Dm7" D2F Ac BA G^F |',
            '"G7" G2B df _a4 g |',
            '"Cmaj7" e2d cB c8 ||',
        ].join('\n')
    },
];

const exercise = (name: string, rhythm: number, notes: number, keys: number, range: number, beats = 4): NamedPattern =>
    ({ name, kind: 'exercise', text: writeExercise({ rhythm, notes, keys, range, beats, signature: true }) });

export const exerciseExamples: NamedPattern[] =
[
    exercise('1. First notes', 1, 1, 1, 1),
    exercise('2. Quavers in easy keys', 2, 1, 2, 2),
    exercise('3. Small leaps in three', 2, 2, 3, 3, 3),
    exercise('4. Dotted rhythms and chord notes', 3, 3, 3, 3),
    exercise('5. ii-V-I with approach notes', 3, 4, 4, 3),
    exercise('6. Semiquavers and triplets', 4, 4, 4, 4),
    exercise('7. Everything at once', 5, 5, 5, 5),
];

// with a part in code
export const codeExamples: NamedPattern[] =
[
    {
        name: 'Random rhythms on one note',
        text: [
            '---',
            '// each rhythm is one beat: x is a note, z a rest,',
            '// and the numbers are lengths in semiquavers',
            "const rhythms = ['x4', 'x2x', 'x2x1x', 'xxx2', 'xx2x1', 'x3x1', 'z2x', 'xxxx'];",
            '',
            'bar(fillBar(rhythms));',
        ].join('\n')
    },
    {
        name: 'Syncopated lines',
        text: [
            '---',
            '// how often each rhythm comes up. x3 and x6 go across the beats',
            "const rhythms = { 'x4': 2, 'x2': 3, 'x3': 3, 'x6': 1, 'x1x': 2, 'z2': 1, '(3x2xx': 1 };",
            '// goes up and down this list, at most 2 places at a time',
            "const melody = walk('C D E F G A B c d e f g', 2);",
            '',
            'forever(() => bar(fillBar(rhythms), melody));',
        ].join('\n')
    },
    {
        name: 'ii-V-I lines in random keys',
        text: [
            'swing: medium',
            '---',
            "const rhythms = { 'x2x': 5, 'x4': 1, 'x2x1x': 1, '(3x2xx': 1, 'z2x': 1 };",
            '// four bars, then again in another key',
            "const solo = line(() => chords('Dm7 G7 Cmaj7 Cmaj7', random(-5, 6)));",
            '',
            'forever(() => bar(fillBar(rhythms), solo));',
        ].join('\n')
    },
    {
        name: 'Random chords',
        text: [
            '---',
            "const rhythms = { 'x2x': 4, 'x4': 2, 'xx2x1': 1, 'x3x1': 1 };",
            '// approach: how often the note before a chord note leads into it',
            '// chromatic: how often it does so by a semitone',
            "const solo = line(() => randomChord('maj7 m7 7'), { range: \"C a\", approach: 0.8, chromatic: 0.5 });",
            '',
            'forever(() => bar(fillBar(rhythms), solo));',
        ].join('\n')
    },
    {
        name: 'My licks, in random keys',
        text: [
            'swing: medium',
            '% the key changes every time the code starts again',
            'key: chromatic shuffle',
            '',
            'first = "C" C2DEG c8 |',
            'second = "C" c2cBG E8 |',
            'third = "C" (3C4EG c8 |',
            '---',
            'play(pick([first, second, third]));',
        ].join('\n')
    },
    {
        name: 'Changing meters',
        text: [
            '---',
            "set({ meter: pick('4/4 3/4 6/8 7/8') });",
            "const notes = walk('G A B c d e f g');",
            '',
            '// two bars in each meter',
            "times(2, () => bar(fillBar({ 'x2': 4, 'x4': 2, 'x1x': 2, 'x6': 1 }), notes));",
        ].join('\n')
    },
];

function isNamedPattern(value: any): value is NamedPattern
{
    return !!value && typeof value.name === 'string' && typeof value.text === 'string';
}

// Scripts used to be another kind, with only code
function fromScript(pattern: NamedPattern): NamedPattern
{
    return (pattern.kind as string) === 'script' ? { name: pattern.name, text: `---\n${pattern.text}` } : pattern;
}

export function loadPatterns(): NamedPattern[]
{
    try
    {
        const stored = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
        return Array.isArray(stored) ? stored.filter(isNamedPattern).map(fromScript) : [];
    }
    catch (e)
    {
        // storage is blocked or its content is damaged
        return [];
    }
}

// Both read the list again first, since another tab may have changed it.
// They return the new list, and throw if the browser refuses to store it.

export function savePattern(pattern: NamedPattern): NamedPattern[]
{
    return store(loadPatterns().filter(p => p.name !== pattern.name).concat(pattern));
}

export function deletePattern(name: string): NamedPattern[]
{
    return store(loadPatterns().filter(p => p.name !== name));
}

function store(patterns: NamedPattern[]): NamedPattern[]
{
    const sorted = patterns.sort((a, b) => a.name.localeCompare(b.name));
    window.localStorage.setItem(storageKey, JSON.stringify(sorted));
    return sorted;
}
