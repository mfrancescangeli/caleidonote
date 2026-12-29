import { Snippet, SnippetKind } from './insertSnippet';
import { examples } from './savedPatterns';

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
            entry('notes', ['C', 'c'], 'middle C, and an octave higher'),
            entry('notes', ['C,', "c'"], 'further octaves down and up'),
            entry('notes', ['^F', '_B'], 'sharp, flat'),
            entry('notes', ['(3CDE'], 'triplet; any number from 2 to 9'),
            entry('notes', ['C-C'], 'tie'),
            entry('notes', ['CD EF'], 'a space breaks the beam'),
            entry('notes', ['|', '||', '|]'], 'bar line: single, double, final'),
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
