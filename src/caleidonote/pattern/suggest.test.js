import { parsePattern } from './parsePattern';

function errorIn(text)
{
    const result = parsePattern(text);
    expect(result.ok).toBe(false);
    return result.error.message;
}

describe('error suggestions', () =>
{
    const cases = [
        ['mod: dorian\nC', 'Unknown setting "mod". Did you mean "mode"?'],
        ['trans: 1\nC', 'Did you mean "transpose"?'],
        ['l: 1/8\nC', 'Did you mean "L"?'],
        ['mode: dorain\nC', 'Unknown mode "dorain". Did you mean "dorian"?'],
        ['mode: harmonic minor\nC', 'Did you mean "harmonicminor"?'],
        ['mode: dorian shufle\nC', 'Did you mean "shuffle"?'],
        ['mode: shuffle dorian\nC', '"shuffle" must come last'],
        ['key: fourth\nC', 'Did you mean "fourths"?'],
        ['key: fourths C\nC', '"fourths" must be the only value'],
        ['key: bb\nC', 'Did you mean "Bb"?'],
        ['key: Am\nC', 'add "mode: minor"'],
        ['move: 0-7\nC', 'Did you mean "0..7"?'],
        ['move: 0..7 pinpong\nC', 'Did you mean "pingpong"?'],
        ['transpose: chromatc\nC', 'Did you mean "chromatic"?'],
        ['mode dorian\nC', 'Did you mean "mode:"?'],
        ['CDE F#', 'Did you mean "^F"?'],
        ['CD |: EF', 'the whole pattern repeats by itself'],
        ['"Dm7 CD', 'closing quote'],
        ['"dm7" C', 'Did you mean "Dm7"?'],
        ['"CM" C', 'Did you mean "Cmaj"?'],
        ['"Gdom7" C', 'Did you mean "G7"?'],
        ['"Csus" C', 'Did you mean "Csus4"?'],
    ];

    cases.forEach(([text, message]) =>
    {
        it(`helps with ${JSON.stringify(text)}`, () =>
        {
            expect(errorIn(text)).toContain(message);
        });
    });

    ['tempo: 3\nC', 'key: H\nC', 'mode: x\nC', 'move: x\nC', '"Cmin6" C', '"Hm" C', 'CDxE'].forEach(text =>
    {
        it(`does not guess at ${JSON.stringify(text)}`, () =>
        {
            expect(errorIn(text)).not.toContain('mean');
        });
    });
});
