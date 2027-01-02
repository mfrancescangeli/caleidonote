import { readOldExercise, writeExercise } from './exercise';
import { withPracticeOf } from './piece';

// The text has everything: see piece.ts
export type NamedPattern = { name: string, text: string };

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
    ({ name, text: `---\n${writeExercise({ rhythm, notes, keys, range, beats, signature: true })};` });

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

// with a part in code. Most of them use the music above it, each in a different way
export const codeExamples: NamedPattern[] =
[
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
        name: 'A lick, and a new answer every time',
        text: [
            'swing: medium',
            'key: chromatic shuffle',
            '',
            'lick = "Cm7" C2_EGF _E2C4z2 |',
            'scale = C D _E F G A _B c d _e',
            '---',
            'play(lick);',
            '// the answer: one bar made up with the notes of the scale',
            "const rhythms = { 'x2x': 4, 'x4': 2, 'z2x': 1, '(3x2xx': 1 };",
            "bar(fillBar(rhythms), walk(scale, 2), { chord: 'Cm7' });",
        ].join('\n')
    },
    {
        name: 'A lick, forwards, backwards and mixed',
        text: [
            'key: fourths',
            'lick = C D E G A c d e',
            '---',
            "const quavers = 'x2xxx x2xxx';",
            'bar(quavers, lick);',
            'bar(quavers, notesOf(lick).reverse());',
            'bar(quavers, shuffle(notesOf(lick)));',
        ].join('\n')
    },
    {
        name: 'ii-V-I lines in random keys',
        text: [
            'swing: medium',
            '% change these to play on other chords',
            'changes = "Dm7" | "G7" | "Cmaj7" | "Cmaj7" |',
            '---',
            "const rhythms = { 'x2x': 5, 'x4': 1, 'x2x1x': 1, '(3x2xx': 1, 'z2x': 1 };",
            '// all of the changes, then again in another key',
            'const solo = line(() => chords(changes, random(-5, 6)));',
            '',
            'forever(() => bar(fillBar(rhythms), solo));',
        ].join('\n')
    },
    {
        name: 'Diminished scale, new every time',
        text: [
            'key: chromatic shuffle',
            'scale = C D _E F ^F ^G A B c',
            '---',
            "const rhythms = { 'x2x': 4, 'x4': 1, 'xxxx': 1 };",
            '// up and down the scale, 1 or 2 notes at a time',
            'const melody = walk(scale, 2);',
            '// two bars in each key',
            "times(2, () => bar(fillBar(rhythms), melody, { chord: 'Cdim7' }));",
        ].join('\n')
    },
    {
        name: 'Syncopated lines',
        text: [
            'scale = C D E F G A B c d e f g',
            '---',
            '// how often each rhythm comes up. x3 and x6 go across the beats',
            "const rhythms = { 'x4': 2, 'x2': 3, 'x3': 3, 'x6': 1, 'x1x': 2, 'z2': 1, '(3x2xx': 1 };",
            '// goes up and down the scale, at most 2 places at a time',
            'const melody = walk(scale, 2);',
            '',
            'forever(() => bar(fillBar(rhythms), melody));',
        ].join('\n')
    },
    {
        name: 'Random rhythms on one note',
        text: [
            '% with more notes, they are played in turn',
            'note = B',
            '---',
            '// each rhythm is one beat: x is a note, z a rest,',
            '// and the numbers are lengths in semiquavers',
            "const rhythms = ['x4', 'x2x', 'x2x1x', 'xxx2', 'xx2x1', 'x3x1', 'z2x', 'xxxx'];",
            '',
            'bar(fillBar(rhythms), note);',
        ].join('\n')
    },
    {
        name: 'Changing meters',
        text: [
            'scale = G A B c d e f g',
            '---',
            "set({ meter: pick('4/4 3/4 6/8 7/8') });",
            'const melody = walk(scale);',
            '',
            '// two bars in each meter',
            "times(2, () => bar(fillBar({ 'x2': 4, 'x4': 2, 'x1x': 2, 'x6': 1 }), melody));",
        ].join('\n')
    },
    {
        name: 'Random chords, only code',
        text: [
            '---',
            "const rhythms = { 'x2x': 4, 'x4': 2, 'xx2x1': 1, 'x3x1': 1 };",
            '// approach: how often the note before a chord note leads into it',
            '// chromatic: how often it does so by a semitone',
            "const solo = line(() => randomChord('maj7 m7 7'), { range: 'C a', approach: 0.8, chromatic: 0.5 });",
            '',
            'forever(() => bar(fillBar(rhythms), solo));',
        ].join('\n')
    },
];

function isNamedPattern(value: any): value is NamedPattern
{
    return !!value && typeof value.name === 'string' && typeof value.text === 'string';
}

// Scripts and exercises used to be other kinds: only code, and only numbers
function fromOldKind({ name, text, kind }: NamedPattern & { kind?: string }): NamedPattern
{
    return {
        name,
        text: kind === 'script' ? `---\n${text}`
            : kind === 'exercise' ? withPracticeOf(text, `---\n${writeExercise(readOldExercise(text))};`) : text
    };
}

export function loadPatterns(): NamedPattern[]
{
    try
    {
        const stored = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
        return Array.isArray(stored) ? stored.filter(isNamedPattern).map(fromOldKind) : [];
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
