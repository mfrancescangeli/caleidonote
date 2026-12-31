import { addBars } from './addBars';
import Bar from './PaintElements/Bar';
import Note from './PaintElements/Note';
import PainterNote from './PainterNote';
import PatternGenerator, { patternSource } from './PatternGenerator';
import { parsePattern } from './pattern/parsePattern';
import { duration } from './spacing';

const source = text => addBars(patternSource(parsePattern(text).pattern, () => 0));
const itemsOf = (text, count) =>
{
    const next = source(text);
    return [].concat(...Array.from({ length: count }, () => next().items));
};
// the length of each note in crotchets, with - if it is tied, z for rests, and the lines
const write = (text, count) => itemsOf(text, count).filter(({ kind }) => kind !== 'chord').map(item => item.kind === 'bar' ? item.style
    : (item.kind === 'rest' ? 'z' : '') + duration(item.denominator, item.dots, item.tuplet).toFixed(2).replace(/\.?0+$/, '') + (item.tied ? '-' : '')).join(' ');

it('puts a line every four crotchets, across repetitions', () =>
{
    expect(write('C4 D4 E4 F4', 2)).toBe('1 1 1 1 | 1 1 1 1 |');
    expect(write('C4 D4 E4', 3)).toBe('1 1 1 1 | 1 1 1 1 | 1');
    const kinds = itemsOf('"C" CDEG', 5).map(({ kind }) => kind);
    // before the name of the chord that comes after it
    expect(kinds.indexOf('bar')).toBe(20);
    expect(kinds[21]).toBe('chord');
});

it('splits the notes that go over a line', () =>
{
    expect(write('C12 D8', 1)).toBe('3 1- | 1');
    expect(write('C4 D6 E8', 1)).toBe('1 1.5 1.5- | 0.5');
    expect(write('C4 z16', 1)).toBe('1 z3 | z1');
    expect(write('C8 D16 E8', 1)).toBe('2 2- | 2 2 |');
});

it('never changes how long the music is', () =>
{
    ['C3D6E12F2G2', 'C12 D8 E16 z6', 'CDE4F1', '(3CDE F2 G6', 'C3'].forEach(text =>
    {
        const length = items => items.filter(({ denominator }) => denominator)
            .reduce((sum, { denominator, dots, tuplet }) => sum + duration(denominator, dots, tuplet), 0);
        const plain = patternSource(parsePattern(text).pattern, () => 0);
        const expected = length([].concat(...Array.from({ length: 20 }, () => plain().items)));
        expect(length(itemsOf(text, 20))).toBeCloseTo(expected);
        // and every bar is full
        let bar = 0;
        itemsOf(text, 20).forEach(item =>
        {
            if (item.kind === 'bar')
            {
                expect(bar / 4).toBeCloseTo(Math.round(bar / 4));
                bar = 0;
            }
            else if (item.kind !== 'chord')
            {
                bar += duration(item.denominator, item.dots, item.tuplet);
            }
        });
    });
});

it('does not break tuplets', () =>
{
    const items = itemsOf('C2 (3D4E4F4', 6);
    items.forEach((item, i) => item.kind === 'bar'
        && expect(!!items[i - 1].tuplet && !!items[i + 1] && !!items[i + 1].tuplet && items[i - 1].tuplet.id === items[i + 1].tuplet.id).toBe(false));
    expect(write('(3C2D2E2 F4 G4 A4', 1).endsWith('1 |')).toBe(true);
});

it('leaves alone the music that has its own lines', () =>
{
    expect(write('C4 D4 | E4 F4 G4 A4', 2)).toBe('1 1 | 1 1 1 1 1 1 | 1 1 1 1');
});

it('is counted and read by bar', () =>
{
    const painter = new PainterNote(new PatternGenerator(source('"C" C4 ^F4 F4')));
    expect(painter.round(4)).toEqual({ bars: [0, 4, 8, 12, 16], beat: 1, count: 4 });
    expect(painter.beatsBetween(-1, 8.5).filter(({ accent }) => accent).map(({ time }) => time)).toEqual([0, 4, 8]);

    // the same place is a natural only if it was altered in the same bar, even by another repetition
    const next = new PatternGenerator(source('F4 ^F4 G2'));
    const notes = [];
    for (let bars = 0; bars < 2;)
    {
        const { s } = next.fetchSymbol();
        bars += s instanceof Bar ? 1 : 0;
        s instanceof Note && notes.push(s);
    }
    expect(notes[0].natural).toBe(false);
    // F ^F G | F: 2.5 crotchets each
    expect(notes[3].natural).toBe(true);
});
