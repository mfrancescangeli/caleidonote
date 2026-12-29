import { parsePattern } from './parsePattern';
import { generatePattern } from './generatePattern';
import { modes, signatureDegrees, toTone } from './music';
import { NoteCreator } from '../NoteCreator';
import { ChordType } from '../PaintElements/Chord';

// Repeatable random numbers
function seeded(seed = 1)
{
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function parse(text)
{
    const result = parsePattern(text);
    if (!result.ok)
    {
        throw new Error(JSON.stringify(result.error));
    }
    return result.pattern;
}

function run(text, count, random = seeded())
{
    const generator = generatePattern(parse(text), random);
    return Array.from({ length: count }, () => generator.next().value);
}

function name({ degree, alt })
{
    const octave = Math.floor(degree / 7);
    const mark = octave < 0 ? ','.repeat(-octave) : "'".repeat(octave);
    return 'CDEFGAB'[degree - octave * 7] + ({ '-1': 'b', 0: '', 1: '#' })[alt] + mark;
}

const notes = repetition => repetition.items.filter(i => i.kind === 'note').map(name).join(' ');
const play = (text, count) => run(text, count).map(notes);
const tonics = (text, count, random) => run(text, count, random).map(r => name(r.tonic));
const chords = (text, count) => run(text, count).map(r =>
{
    const chord = r.items.find(i => i.kind === 'chord');
    return chord && name(chord) + ' ' + ChordType[chord.type];
});

describe('lick', () =>
{
    it('means exactly what it says without settings', () =>
    {
        expect(play("C, C c c' ^F _B", 2)).toEqual(["C, C C' C'' F# Bb", "C, C C' C'' F# Bb"]);
    });

    it('reads lengths relative to L:', () =>
    {
        const lengths = text => parse(text).lick.map(i => [i.denominator, i.dots]);
        expect(lengths('C C2 C3 C7 C/ C/2 C// C16 z4')).toEqual(
            [[16, 0], [8, 0], [8, 1], [4, 2], [32, 0], [32, 0], [64, 0], [1, 0], [4, 0]]);
        expect(lengths('L: 1/8\nC C3/2')).toEqual([[8, 0], [8, 1]]);
    });

    it('keeps a length until another one is written', () =>
    {
        const lengths = text => parse(text).lick.filter(i => i.denominator).map(i => i.denominator + '.'.repeat(i.dots));
        expect(lengths('C D4 E "C" | F z\nG C1 D')).toEqual(['16', '4', '4', '4', '4', '4', '16', '16']);
        expect(lengths('C3 D z E/ F')).toEqual(['8.', '8.', '8.', '32', '32']);
        expect(lengths('(3C2DE F')).toEqual(['8', '8', '8', '8']);
        // the numbers count in L:, not in the length before
        expect(lengths('C4 D2 E2')).toEqual(['4', '8', '8']);
        expect(lengths('C4 D\nL: 1/8\nE F2 G')).toEqual(['4', '4', '8', '4', '4']);
    });

    it('breaks beams at spaces and new lines', () =>
    {
        const beams = parse('CD EF\nGA').lick.map(i => i.beam);
        expect(new Set(beams).size).toBe(3);
        expect(beams[0]).toBe(beams[1]);
        expect(beams[1]).not.toBe(beams[2]);
    });

    it('counts rests in tuplets', () =>
    {
        const { lick } = parse('(3C2zD z');
        expect(lick.map(i => i.kind)).toEqual(['note', 'rest', 'note', 'rest']);
        expect(lick.map(i => i.tuplet ? i.tuplet.size : null)).toEqual([3, 3, 3, null]);
    });

    it('reads tuplets and ties', () =>
    {
        const lick = parse('(3CDE F-F').lick;
        expect(lick.map(i => i.tuplet && i.tuplet.size)).toEqual([3, 3, 3, null, null]);
        expect(lick.map(i => i.tied)).toEqual([false, false, false, true, false]);
    });

    it('ignores comments and blank lines', () =>
    {
        expect(play('% my lick\n\nCD % two notes\r\n', 1)).toEqual(['C D']);
    });
});

describe('settings', () =>
{
    it('changes key, starting degree, mode and transposition', () =>
    {
        expect(play('key: D\nCDEG', 1)).toEqual(['D E F# A']);
        expect(play('move: 1\nCDEG', 1)).toEqual(['D E F A']);
        expect(play('mode: dorian\nCDEG', 1)).toEqual(['C D Eb G']);
        expect(play('transpose: 3\nCDEG', 1)).toEqual(['Eb F G Bb']);
    });

    it('plays every mode from C', () =>
    {
        const text = 'key: C\nmode: lydian ionian mixolydian dorian aeolian phrygian locrian\nCDEF GABc';
        expect(play(text, 8)).toEqual([
            "C D E F# G A B C'",
            "C D E F G A B C'",
            "C D E F G A Bb C'",
            "C D Eb F G A Bb C'",
            "C D Eb F G Ab Bb C'",
            "C Db Eb F G Ab Bb C'",
            "C Db Eb F Gb Ab Bb C'",
            "C D E F# G A B C'",
        ]);
    });

    it('accepts custom modes', () =>
    {
        expect(play('mode: [1 2 b3 #4 5 6 b7]\nCDEFGAB', 1)).toEqual(['C D Eb F# G A Bb']);
    });

    it('nests lines, the last one changing fastest', () =>
    {
        expect(play('key: C D\nmove: 0..2\nC', 7)).toEqual(['C', 'D', 'E', 'D', 'E', 'F#', 'C']);
    });

    it('changes settings joined by & together', () =>
    {
        const text = 'transpose: 0 2\nkey: D G C & mode: dorian mixolydian ionian\n"auto" C';
        expect(chords(text, 6)).toEqual(['D m7', 'G _7', 'C maj7', 'E m7', 'A _7', 'D maj7']);
    });

    it('repeats the shorter of two joined settings', () =>
    {
        expect(play('key: C D E & move: 0 1\nC', 4)).toEqual(['C', 'E', 'E', 'C']);
    });

    it('reads ranges', () =>
    {
        const moves = (text, count) => run(text + '\nC', count).map(r => r.move);
        expect(moves('move: 0..6 by 2', 5)).toEqual([0, 2, 4, 6, 0]);
        expect(moves('move: 1..-1', 4)).toEqual([1, 0, -1, 1]);
        expect(moves('move: 0..3 pingpong', 8)).toEqual([0, 1, 2, 3, 2, 1, 0, 1]);
        expect(moves('move: 5 pingpong', 2)).toEqual([5, 5]);
    });

    it('goes round the fourths', () =>
    {
        expect(tonics('key: fourths\nC', 13)).toEqual(
            ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'B', 'E', 'A', 'D', 'G', 'C']);
    });
});

describe('random orders', () =>
{
    it('shuffles so that every key comes up once per cycle, never twice in a row', () =>
    {
        for (let seed = 1; seed <= 50; ++seed)
        {
            const played = tonics('key: chromatic shuffle\nC', 48, seeded(seed));
            for (let cycle = 0; cycle < 48; cycle += 12)
            {
                expect(new Set(played.slice(cycle, cycle + 12)).size).toBe(12);
            }
            played.forEach((key, i) => expect(key).not.toBe(played[i - 1]));
        }
    });

    it('picks random values from the list', () =>
    {
        const played = tonics('key: C D E random\nC', 60);
        expect(new Set(played)).toEqual(new Set(['C', 'D', 'E']));
    });
});

describe('spelling', () =>
{
    it('keeps the name of a key that was written out', () =>
    {
        expect(tonics('key: C# Db\nC', 2)).toEqual(['C#', 'Db']);
    });

    it('avoids double flats', () =>
    {
        expect(play('key: Db\nmode: phrygian\nCDEFGAB', 1)).toEqual(["C# D E F# G# A B"]);
    });

    it('can always be drawn, and NoteCreator agrees on the pitch', () =>
    {
        const creator = new NoteCreator();
        Object.keys(modes).forEach(mode =>
        {
            run(`transpose: -12..12\nmode: ${mode}\nC^DEF_GA^^B`, 25).forEach((repetition, i) =>
            {
                const scale = modes[mode];
                const expected = [0, scale[1] + 1, scale[2], scale[3], scale[4] - 1, scale[5], scale[6] + 2];
                repetition.items.forEach((item, n) =>
                {
                    expect(toTone(item)).toBe(expected[n] + i - 12);
                    expect(Math.abs(item.alt)).toBeLessThanOrEqual(1);
                    const note = creator.note(item.degree, item.alt);
                    expect([note.pitch, note.alt]).toEqual([item.degree, item.alt]);
                });
            });
        });
    });
});

describe('chords', () =>
{
    it('follow the key but not the mode when written out', () =>
    {
        expect(chords('key: D\nmode: ionian dorian\n"Am7" C', 2)).toEqual(['B m7', 'B m7']);
    });

    it('are worked out from the scale by "auto"', () =>
    {
        expect(chords('move: 0..6\n"auto" C', 7)).toEqual(
            ['C maj7', 'D m7', 'E m7', 'F maj7', 'G _7', 'A m7', 'B hdim']);
        expect(chords('mode: harmonicminor\nmove: 0 6\n"auto" C', 2)).toEqual(['C mMaj7', 'B dim7']);
    });
});

describe('errors', () =>
{
    const cases = [
        ['', 1, 1, 'no notes'],
        ['key: C', 1, 7, 'no notes'],
        ['CDxE', 1, 3, 'Unexpected "x"'],
        ['key: C H\nC', 1, 8, 'Unknown key "H"'],
        ['CD\nmode: dorain', 2, 7, 'Unknown mode "dorain"'],
        ['tempo: 3\nC', 1, 1, 'Unknown setting "tempo"'],
        ['key: C\nkey: D\nC', 2, 1, 'set twice'],
        ['key: C & D\nC', 1, 9, 'Expected a setting'],
        ['key:\nC', 1, 1, 'no values'],
        ['move: 0..7 by 0\nC', 1, 12, '"by" needs'],
        ['move: 0..99999\nC', 1, 7, 'more than'],
        ['mode: [1 2 3]\nC', 1, 7, 'exactly seven'],
        ['mode: [b1 2 3 4 5 6 7]\nC', 1, 7, 'first degree'],
        ['mode: constructor\nC', 1, 7, 'Unknown mode'],
        ['L: 1/12\nC', 1, 1, 'Expected a length'],
        ['C5', 1, 1, 'cannot be written'],
        ['C0', 1, 1, 'cannot be written'],
        ['C/0', 1, 1, 'cannot be written'],
        ['(3CD', 1, 5, '1 more note'],
        ['(3Cz', 1, 5, '1 more note(s) or rest(s)'],
        ['C-(3zCD', 1, 5, 'must lead to the same note'],
        ['(3CD|E', 1, 5, 'inside a tuplet'],
        ['||', 1, 3, 'no notes'],
        ['C-D', 1, 3, 'same note'],
        ['C-', 1, 3, 'same note'],
        ['"Hm" C', 1, 1, 'Unknown chord'],
        ['signature: H\nC', 1, 12, 'Expected one key'],
        ['signature: C G\nC', 1, 12, 'Expected one key'],
        ['signature:\nC', 1, 1, 'Expected one key'],
        ['signature: am\nC', 1, 12, 'Did you mean "Am"'],
        ['signature: Dbm\nC', 1, 12, '8 flats'],
        ['signature: C\nsignature: G\nC', 2, 1, 'set twice'],
        ['K: C\nC', 1, 1, 'Did you mean "signature"'],
        ['signatur: C\nC', 1, 1, 'Did you mean "signature"'],
    ];

    cases.forEach(([text, line, column, message]) =>
    {
        it(`points at the problem in ${JSON.stringify(text)}`, () =>
        {
            const result = parsePattern(text);
            expect(result.ok).toBe(false);
            expect(result.error).toMatchObject({ line, column });
            expect(result.error.message).toContain(message);
        });
    });
});

describe('key signature', () =>
{
    const signatures = (text, count) => run(text, count).map(r => r.signature);

    it('is there only when asked for', () =>
    {
        expect(signatures('key: F\nC', 1)).toEqual([null]);
        expect(['C', 'F', 'Bb', 'D', 'Am', 'F#m', 'C minor', 'C#', 'Cb'].map(k => signatures(`signature: ${k}\nC`, 1)[0]))
            .toEqual([0, -1, -2, 2, 0, 3, -3, 7, -7]);
    });

    it('is transposed with the notes', () =>
    {
        expect(signatures('signature: C\ntranspose: 0..11\nC', 12)).toEqual([0, -5, 2, -3, 4, -1, -6, 1, -4, 3, -2, 5]);
        expect(signatures('signature: C\nkey: F Bb\nC', 2)).toEqual([-1, -2]);
    });

    it('follows the mode', () =>
    {
        expect(signatures('signature: C\nkey: D G C & mode: dorian mixolydian ionian\nC', 3)).toEqual([0, 0, 0]);
        expect(signatures('signature: C\nkey: A\nmode: harmonicminor [1 2 b3 4 5 6 b7]\nC', 2)).toEqual([0, 1]);
    });

    it('never changes the music, only the names of the notes', () =>
    {
        const lick = '^FCDEF^GA_BB^c_e"D7"_D';
        const settings = ['transpose: -12..12', 'key: chromatic\nmove: 0..6', 'key: fourths\nmode: dorian lydian locrian melodicminor'];
        const tones = text => run(text, 80).map(r => r.items.filter(i => i.kind === 'note' || i.kind === 'chord').map(toTone).join(' ')).join('\n');
        settings.forEach(setting =>
        {
            const expected = tones(`${setting}\n${lick}`);
            ['C', 'F#', 'C#', 'Cb', 'Am', 'A#m', 'Abm', 'E'].forEach(key =>
            {
                const text = `signature: ${key}\n${setting}\n${lick}`;
                expect(tones(text)).toBe(expected);
                expect(Math.max(...run(text, 80).map(r => Math.abs(r.signature)))).toBeLessThanOrEqual(7);
            });
        });
    });

    it('agrees with the notes: a major scale is all inside its key', () =>
    {
        // every major scale, written with its own accidentals, in every transposition
        const scales = { C: 'CDEFGAB', 'F#': '^F^G^AB^c^d^e', Gb: '_G_A_B_c_d_ef', E: 'E^F^GAB^c^d', 'C#': '^C^D^E^F^G^A^B', Cb: '_C_D_E_F_G_A_B' };
        Object.keys(scales).forEach(key =>
        {
            run(`signature: ${key}\ntranspose: -11..12\n${scales[key]}`, 24).forEach(({ signature, items }) =>
            {
                const altered = signatureDegrees(signature);
                expect(items.map(i => i.alt)).toEqual(items.map(({ degree }) =>
                    altered.includes((degree + 70) % 7) ? Math.sign(signature) : 0));
            });
        });
    });
});
