import PatternGenerator from './PatternGenerator';
import { parsePattern } from './pattern/parsePattern';
import Bar from './PaintElements/Bar';
import Beam from './PaintElements/Beam';
import BeamUnderBeam from './PaintElements/BeamUnderBeam';
import Chord from './PaintElements/Chord';
import NPlet from './PaintElements/NPlet';
import Note from './PaintElements/Note';
import Rest from './PaintElements/Rest';
import Tie from './PaintElements/Tie';

const generator = text => new PatternGenerator(parsePattern(text).pattern, () => 0);
const fetch = (g, count) => Array.from({ length: count }, () => g.fetchSymbol().s);
const count = (symbols, type) => symbols.filter(s => s.constructor === type).length;
const left = s => s.centerX + s.bb.left();

it('draws notes, chord and beams of a lick', () =>
{
    const symbols = fetch(generator('"C" CDEG'), 7);
    expect([Chord, Note, Beam, BeamUnderBeam].map(t => count(symbols, t))).toEqual([1, 4, 1, 1]);
});

it('goes from left to right, across repetitions too', () =>
{
    const symbols = fetch(generator('key: C D E\n"auto" (3CDE F2-F2 z4 "G7" GA B4 c/d3/'), 200);
    symbols.slice(1).forEach((s, i) => expect(left(s)).toBeGreaterThanOrEqual(left(symbols[i])));
});

it('beams only short notes, and gives single ones a flag', () =>
{
    const symbols = fetch(generator('CDE4F1'), 6);
    expect([Note, Beam, BeamUnderBeam].map(t => count(symbols, t))).toEqual([4, 1, 1]);
    const notes = symbols.filter(s => s instanceof Note);
    expect(notes.map(n => n.drawFlag)).toEqual([false, false, true, true]);
});

it('draws rests, ties between neighbours and tuplet numbers', () =>
{
    const symbols = fetch(generator('C4-C4-C4 z4 (3D4E4F4'), 10);
    expect([Note, Rest, Tie, NPlet].map(t => count(symbols, t))).toEqual([6, 1, 2, 1]);
});

it('keeps chord names apart', () =>
{
    const chords = fetch(generator('move: 0..6\n"auto" C4'), 20).filter(s => s instanceof Chord);
    chords.slice(1).forEach((c, i) => expect(c.centerX - chords[i].centerX).toBeGreaterThanOrEqual(70));
});

it('moves everything not yet fetched when the canvas is reset', () =>
{
    const text = 'move: 0..6\n"auto" CDEG';
    const moved = generator(text);
    const still = generator(text);
    fetch(moved, 3);
    fetch(still, 3);
    moved.applyOffset(-500);
    const expected = fetch(still, 30).map(s => s.centerX - 500);
    fetch(moved, 30).forEach((s, i) => expect(s.centerX).toBeCloseTo(expected[i]));
});

it('writes the number of a tuplet above its notes', () =>
{
    // low notes have stems up, high ones down
    ['(3C2D2E2', '(3c2B2A2', "(3c'2b2a2", '(3C2c2C2'].forEach(text =>
    {
        const symbols = fetch(generator(text), 5);
        const number = symbols.find(s => s instanceof NPlet);
        const tops = symbols.filter(s => s instanceof Note).map(n => n.centerY + n.bb.top());
        expect(number.centerY).toBeLessThan(Math.min(...tops) - 5);
    });
});

it('does not repeat the sharp or flat of a tied note', () =>
{
    const alts = fetch(generator('_A4-_A4-_A4 _A4'), 6).filter(s => s instanceof Note).map(n => n.alt);
    expect(alts).toEqual([-1, 0, 0, -1]);
});

it('draws bar lines, which break beams but not ties', () =>
{
    const symbols = fetch(generator('CD|EF-||F4 |]'), 13);
    expect([Note, Bar, Beam, BeamUnderBeam, Tie].map(t => count(symbols, t))).toEqual([5, 3, 2, 2, 1]);
});

it('puts bar lines between the notes, clear of their sharps and flats', () =>
{
    const symbols = fetch(generator('C4 | _D4 || ^F4 |]'), 12);
    const bars = symbols.filter(s => s instanceof Bar);
    expect(bars.map(b => b.style)).toEqual(['|', '||', '|]', '|', '||', '|]']);
    const notes = symbols.filter(s => s instanceof Note);
    bars.slice(0, 5).forEach((bar, i) =>
    {
        expect(left(bar)).toBeGreaterThan(notes[i].centerX + 12);
        expect(bar.centerX + bar.bb.right()).toBeLessThan(notes[i + 1].centerX + notes[i + 1].signLeft() - 2);
    });
});

describe('natural signs', () =>
{
    const naturals = (text, notes) => fetch(generator(text), 40)
        .filter(s => s instanceof Note).slice(0, notes).map(n => n.natural);

    it('cancel a sharp or flat, once', () =>
    {
        expect(naturals('_A4 A4 A4 ^F4 F4', 5)).toEqual([false, true, false, false, true]);
    });

    it('are for the same octave only', () =>
    {
        expect(naturals('^F4 f4 G4', 3)).toEqual([false, false, false]);
    });

    it('are not needed after a bar line', () =>
    {
        expect(naturals('^F4 | F4 ^F4 F4 |', 4)).toEqual([false, false, false, true]);
    });

    it('take into account a flat tied over from the bar before', () =>
    {
        expect(naturals('_A4- | _A4 A4 |', 3)).toEqual([false, false, true]);
    });

    it('carry on into the next repetition only if a bar does', () =>
    {
        expect(naturals('mode: minor major\nE4 | C4 E4', 4)).toEqual([false, false, false, true]);
        expect(naturals('mode: minor major\nC4 E4', 4)).toEqual([false, false, false, false]);
    });
});

it('draws sharps, flats and naturals closer to their own note than to the one before', () =>
{
    ['_A4 A ^F F |', 'C4 ^C C _C', 'A3 ^A3 A3 _B3', 'C7 ^C c\'7 ^c\'', '^F1GF^G'].forEach(text =>
    {
        const notes = fetch(generator(text), 30).filter(s => s instanceof Note);
        notes.slice(1).forEach((note, i) =>
        {
            const signLeft = note.signLeft();
            if (signLeft !== null)
            {
                const gap = note.centerX + signLeft - (notes[i].centerX + notes[i].headRight());
                expect(gap).toBeGreaterThanOrEqual(6.99);
            }
        });
    });
});
