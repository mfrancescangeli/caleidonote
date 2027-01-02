import { Snippet, SnippetKind } from './insertSnippet';
import { codeExamples, examples } from './savedPatterns';

// One line of the cheatsheet: what can be clicked, and what it does
export type Entry = { snippets: (Snippet & { label?: string })[], about: string };
export type Section = { title: string, entries: Entry[] };

const entry = (kind: SnippetKind, texts: string[], about: string): Entry =>
    ({ snippets: texts.map(text => ({ kind, text })), about });

export const cheatsheet: Section[] =
[
    {
        title: 'Notes',
        entries: [
            entry('notes', ['C', 'c'], 'middle C, and an octave higher (two octaves lower in bass clef)'),
            entry('notes', ['C,', "c'"], 'further octaves down and up'),
            entry('notes', ['^F', '_B'], 'sharp, flat'),
            entry('notes', ['(3CDE', '(3CzE'], 'triplet, also with rests; any number from 2 to 9'),
            entry('notes', ['C-C'], 'tie; it can go over a bar line'),
            entry('notes', ['CD EF'], 'a space breaks the beam'),
            entry('notes', ['|', '||', '|]'], 'bar line: single, double, final. Without any, there is one every 4 crotchets'),
        ]
    },
    {
        // these names hold for the default L: 1/16
        title: 'Lengths, unless you change L:',
        entries: [
            entry('notes', ['C4 D E F'], 'a length holds until you write another'),
            entry('notes', ['C1'], 'semiquaver (1/16), the length you start with'),
            entry('notes', ['C2', 'C3'], 'quaver (1/8), dotted'),
            entry('notes', ['C4', 'C6'], 'semiminim, or crotchet (1/4), dotted'),
            entry('notes', ['C8', 'C12'], 'minim (1/2), dotted'),
            entry('notes', ['C16'], 'semibreve (1/1)'),
            entry('notes', ['C/'], 'demisemiquaver (1/32)'),
            entry('notes', ['z', 'z4', 'z8'], 'rests, which work the same way'),
            entry('setting', ['L: 1/4'], 'you start with semiminims, and C2 is a minim'),
            entry('setting', ['L: 1/8', 'L: 1/16'], 'you start with quavers, semiquavers'),
        ]
    },
    {
        title: 'Chords',
        entries: [
            entry('notes', ['"C"', '"Dm7"', '"G7"', '"Cmaj7"', '"Bm7b5"'], 'chord name, before its first note'),
            entry('notes', ['"auto"'], 'the chord of the scale you are on'),
        ]
    },
    {
        title: 'Settings: what changes each time',
        entries: [
            entry('setting', ['key: C F Bb', 'key: chromatic', 'key: fourths', 'key: fifths'], 'the key'),
            entry('setting', ['mode: dorian', 'mode: mixolydian', 'mode: lydian', 'mode: phrygian', 'mode: locrian',
                'mode: major', 'mode: minor', 'mode: harmonicminor', 'mode: melodicminor'], 'the scale; you can list several'),
            entry('setting', ['mode: [1 2 b3 4 5 6 b7]'], 'your own scale'),
            entry('setting', ['move: 0..7', 'move: 0 2 4'], 'the starting note, in steps of the scale'),
            entry('setting', ['transpose: 0..11', 'transpose: 0..12 by 2'], 'everything, in semitones'),
        ]
    },
    {
        title: 'Key signature, for longer patterns',
        entries: [
            entry('setting', ['signature: C', 'signature: F', 'signature: Am'],
                'shows the signature. Say which key you wrote the notes in: it is transposed with them'),
            entry('notes', ['|'], 'a sharp, flat or natural holds until the bar line'),
        ]
    },
    {
        title: 'How to practise it',
        entries: [
            entry('setting', ['tempo: 120', 'swing: medium', 'metronome: on', 'clicks: 2 and 4'],
                'set when you open it, above the music. The pins next to the controls write these'),
            entry('setting', ['play notes: on', 'play chords: on', 'chords only: on', 'practice: on', 'bars: 16'], 'what is left out stays as you have it'),
        ]
    },
    {
        title: 'Order',
        entries: [
            entry('order', ['pingpong'], 'there and back'),
            entry('order', ['shuffle'], 'each one once, in a new order every time'),
            entry('order', ['random'], 'any one, any time'),
        ]
    },
    {
        title: 'Combining settings',
        entries: [
            entry('pattern', ['key: fourths\nmove: 0..7\n"auto" CDEG'], 'on separate lines, the last one changes fastest'),
            entry('pattern', ['key: D G C & mode: dorian mixolydian ionian\n"auto" CDEG'], '& makes them change together'),
            entry('comment', ['% comment'], 'ignored'),
        ]
    },
    {
        title: 'Complete patterns',
        entries: examples.map(({ name, text }): Entry =>
            ({ snippets: [{ kind: 'pattern', text, label: name }], about: '' }))
    },
];

// for the part below the line of dashes
export const codeCheatsheet: Section[] =
[
    {
        title: 'Code, with the music above',
        entries: [
            entry('code', ['play(music);'], 'all the music. The settings above it change every time the code starts again'),
            entry('pattern', ['one = CDEG c4 |\ntwo = c2BG E4 |\n---\nplay(pick([one, two]));'], 'music with a name, to choose from'),
            entry('code', ['play(music, { transpose: random(-5, 6) });'], 'the same, somewhere else'),
            entry('code', ["bar('x4 x4 x4 x4', music);", 'walk(music, 2)'], 'only its notes, with another rhythm or in another order'),
            entry('code', ['notesOf(music)', 'shuffle(notesOf(music))', 'notesOf(music).reverse()'], 'its notes as a list: as they are, mixed, backwards'),
            entry('pattern', ["changes = \"Dm7\" | \"G7\" | \"Cmaj7\" |\n---\nconst solo = line(changes);\nforever(() => bar(fillBar('x2x x4'), solo));"],
                'only its chords, to play something on them'),
        ]
    },
    {
        title: 'Exercises',
        entries: [
            entry('pattern', ['---\nexercise({ rhythm: 2, notes: 1, keys: 2, range: 1 });'], 'made up from a few numbers, from 1 to 5. Sliders change them'),
            entry('code', ['exercise({ rhythm: 3, notes: 3, keys: 1, range: 2, beats: 3, signature: false });'], 'also how many crotchets in a bar, and no key signature'),
        ]
    },
    {
        title: 'Playing',
        entries: [
            entry('code', ["bar('x4 x2x x4 x4', 'C D E');"], 'one bar: its rhythm, and its notes in order'),
            entry('code', ["bar('x4 x4 x4 x4', () => pick('C E G'));"], 'asks for each note'),
            entry('code', ["play('\"Dm7\" DFAc');"], 'music, written here'),
        ]
    },
    {
        title: 'Rhythms',
        entries: [
            entry('code', ["'x4'", "'x2x'", "'x3x1'", "'z2x'", "'(3x2xx'"],
                'x is a note, z a rest. Lengths work as in patterns, and start from a semiquaver in each rhythm'),
            entry('code', ["bar(fillBar(['x4', 'x2x', 'xxxx']));"], 'chosen at random until the bar is full'),
            entry('code', ["bar(fillBar({ 'x4': 3, 'x2x': 1 }));"], 'the same, with x4 three times as often'),
        ]
    },
    {
        title: 'Random choices',
        entries: [
            entry('code', ["pick('C D E')", "pick(['x4', 'x2x'])", "pick({ C: 3, D: 1 })"], 'one of them; numbers say how often'),
            entry('code', ["walk('C D E F G A B c', 2)"], 'as the notes of bars: moves by 1 or 2 places at a time'),
            entry('code', ['random(1, 4)'], 'a whole number, from 1 to 4'),
            entry('code', ['chance(0.25)'], 'true one time out of four'),
            entry('code', ["shuffle('C D E')"], 'all of them, in a new order'),
        ]
    },
    {
        title: 'Over the bar line',
        entries: [
            entry('code', ["bar('x4 x4 x4 x4-', 'C D E F');"], 'ties the last note to the first of the next bar'),
            entry('code', ["forever(() => bar(fillBar('x2x x4 x3x1'), 'C D E F G', { tie: chance(0.4) }));"], 'ties some of the bars'),
        ]
    },
    {
        title: 'Melodies on chords',
        entries: [
            entry('code', ["const solo = line('Dm7 G7 Cmaj7');\nforever(() => bar(fillBar('x2x x4'), solo));"],
                'a new chord for each bar. Chord notes on the beats, and the others lead into them'),
            entry('code', ["line('Dm7 G7 | Cmaj7')"], 'two chords in the first bar'),
            entry('code', ["line(() => chords('Dm7 G7 Cmaj7', random(-5, 6)))"], 'in a new key each time'),
            entry('code', ["line(() => randomChord('maj7 m7 7'))"], 'any chord, of these types'),
            entry('code', ["line(() => pick(chordsIn('F')))"], 'any of the seven chords of a key; also minor, like Dm'),
            entry('code', ["line('Dm7', { range: 'C c\\'', approach: 1, chromatic: 0.5 })"],
                'lowest and highest note, how often a note leads into the next chord note, and how often by a semitone'),
        ]
    },
    {
        title: 'Chords by hand',
        entries: [
            entry('code', ["bar('x4 x4 x4 x4', 'D F A c', { chord: 'Dm7' });"], 'writes the name; \'Dm7 G7\' share the bar'),
            entry('code', ["chords('Dm7')[0].notes", "chords('Dm7')[0].scale"], 'the notes of a chord, and of its scale'),
            entry('code', ["walk(scaleIn('F', 'C a'), 2)"], 'a melody on the notes of a key, from a lowest to a highest one'),
            entry('code', ["approach('E')"], 'a semitone below or above a note'),
        ]
    },
    {
        title: 'Repeating',
        entries: [
            entry('code', ["times(2, () => bar('x4 x4 x4 x4'));"], 'twice'),
            entry('code', ["forever(() => {\n  bar('x4 x4 x4 x4');\n});"],
                'without an end. It comes last. If there is none, the whole script is repeated'),
        ]
    },
    {
        title: 'Options, for one bar or for all that follow',
        entries: [
            entry('code', ["set({ meter: '3/4' });", "set({ meter: '6/8' });"], 'how long bars are; 4/4 if left out'),
            entry('code', ["set({ transpose: 3, signature: 'C' });"], 'also key, mode and move, as in patterns'),
        ]
    },
    {
        title: 'Complete examples with code',
        entries: codeExamples.map(({ name, text }): Entry =>
            ({ snippets: [{ kind: 'pattern', text, label: name }], about: '' }))
    },
];
