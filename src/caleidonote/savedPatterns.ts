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

function isNamedPattern(value: any): value is NamedPattern
{
    return !!value && typeof value.name === 'string' && typeof value.text === 'string';
}

export function loadPatterns(): NamedPattern[]
{
    try
    {
        const stored = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
        return Array.isArray(stored) ? stored.filter(isNamedPattern) : [];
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
