import PatternGenerator from './PatternGenerator';
import { parsePattern } from './pattern/parsePattern';
import Bar from './PaintElements/Bar';
import Beam from './PaintElements/Beam';
import BeamUnderBeam from './PaintElements/BeamUnderBeam';
import Chord from './PaintElements/Chord';
import NPlet from './PaintElements/NPlet';
import Note from './PaintElements/Note';
import PainterNote from './PainterNote';
import Rest from './PaintElements/Rest';
import Signature from './PaintElements/Signature';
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

it('writes the number of a tuplet clear of sharps and flats', () =>
{
    ['(3z2_gd', '(3z2^fg', '(3d2_gd'].forEach(text =>
    {
        const symbols = fetch(generator(text), 5);
        const number = symbols.find(s => s instanceof NPlet);
        symbols.filter(s => s instanceof Note && s.signLeft() !== null)
            .forEach(note => expect(number.centerY + number.line.getY(note.centerX - number.centerX)).toBeLessThan(note.centerY - 25));
    });
});

it('counts the rests of a tuplet, and keeps them clear of its beam', () =>
{
    ['(3C2zE', "(3c'2za'", '(3C1zE', '(3B2zB', '(3z2CD', '(3C4zE', '(3C2Dz'].forEach(text =>
    {
        const symbols = fetch(generator(text), 5 - (/4/.test(text) ? 1 : 0) + (/1/.test(text) ? 1 : 0));
        const number = symbols.find(s => s instanceof NPlet);
        expect(number.notes.length).toBe(3);
        // a beam from the first to the last is enough to see them
        expect(number.bracket).toBe(/[z4].*4|^\(3z|z$|4/.test(text));
        const beam = symbols.find(s => s instanceof Beam);
        const rest = symbols.find(s => s instanceof Rest);
        if (beam && Math.abs(rest.centerX - beam.centerX) < beam.bb.w/2)
        {
            const y = beam.centerY + beam.line.getY(rest.centerX - beam.centerX);
            expect(beam.barAbove ? rest.centerY + rest.bb.top() - y : y - rest.centerY - rest.bb.bottom()).toBeGreaterThan(3);
        }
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

describe('stems, beams, brackets and ties', () =>
{
    const symbolsOf = (text, type, amount = 30) => fetch(generator(text), amount).filter(s => s.constructor === type);
    const stemEnd = note => note.centerY + note.stem.h;

    it('stems of notes far from the staff reach the middle line', () =>
    {
        const [low, high, near] = symbolsOf("C,,4 c'' A", Note);
        expect(stemEnd(low)).toBe(0);
        expect(stemEnd(high)).toBe(0);
        expect(near.stem.h).toBe(-35);
    });

    it('beams leave enough stem, reach the middle line and are never steep', () =>
    {
        ["C2c'", "c'2C", 'CDEF', 'cdef', "C,,D,,E,,", "c''d''", 'C/D/E/F/', 'CcCc', 'cCDc', "Cc'DE"].forEach(text =>
        {
            const beam = symbolsOf(text, Beam)[0];
            const slope = (beam.line.y2 - beam.line.y1) / (beam.line.x2 - beam.line.x1);
            expect(Math.abs(slope)).toBeLessThanOrEqual(0.2001);
            beam.notes.forEach(note =>
            {
                expect(note.stem.h < 0).toBe(beam.barAbove);
                expect(Math.abs(note.stem.h)).toBeGreaterThanOrEqual(32.49);
                expect(stemEnd(note) * (beam.barAbove ? 1 : -1)).toBeLessThanOrEqual(0.01);
            });
        });
    });

    it('beams go where the note furthest from the middle line has room', () =>
    {
        expect(symbolsOf('CB', Beam)[0].barAbove).toBe(true);
        expect(symbolsOf("Gc'", Beam)[0].barAbove).toBe(false);
    });

    it('beams are flat when a middle note comes closer than the ends', () =>
    {
        const { line } = symbolsOf('CGE', Beam)[0];
        expect(line.y1).toBeCloseTo(line.y2);
    });

    it('tuplets have a bracket unless a beam joins just their notes', () =>
    {
        const bracket = text => symbolsOf(text, NPlet)[0].bracket;
        expect(bracket('(3C2DE F')).toBe(false);
        expect(bracket('(3C4DE')).toBe(true);
        expect(bracket('(3C2D4E2')).toBe(true);
        expect(bracket('(3C2DEF')).toBe(true);
    });

    it('brackets never slope against the notes', () =>
    {
        // the stems of G and A go up, the one of B down
        const { line } = symbolsOf('(3G4AB', NPlet)[0];
        expect(line.y1).toBeCloseTo(line.y2);
    });

    it('ties are on the side without stems', () =>
    {
        const above = text => symbolsOf(text, Tie)[0].above;
        expect(above('C4-C')).toBe(false);
        expect(above('c4-c')).toBe(true);
        expect(above('C16-C')).toBe(false);
        // here the first stem goes up, for its beam, and the second down
        expect(above('CB- B4')).toBe(true);
    });
});

describe('key signature', () =>
{
    const signs = (text, amount) => fetch(generator(text), 60).filter(s => s instanceof Note).slice(0, amount)
        .map(n => n.natural ? '=' : n.alt > 0 ? '^' : n.alt < 0 ? '_' : '.').join('');
    const signatures = (text, amount = 60) => fetch(generator(text), amount).filter(s => s instanceof Signature);

    it('is not drawn unless asked for', () =>
    {
        expect(signatures('key: D\nCDEF')).toEqual([]);
        expect(signs('key: D\nE4 B E', 3)).toBe('^^^');
    });

    it('is drawn when it changes, and cancelled by naturals', () =>
    {
        const drawn = signatures('signature: C\ntranspose: 0 3 0 7\nC4 D |', 40).slice(0, 5);
        expect(drawn.map(s => [s.glyph, s.signs.length])).toEqual([
            ['accidentalFlat', 3], ['accidentalNatural', 3], ['accidentalSharp', 1], ['accidentalNatural', 1], ['accidentalFlat', 3]]);
        // B, E and A flat, F sharp
        expect(drawn[0].signs.map(s => s.y)).toEqual([0, -1.5, 0.5]);
        expect(drawn[2].signs.map(s => s.y)).toEqual([-2]);
        expect(signatures('signature: F\nC4 D |').length).toBe(1);
        expect(signatures('signature: C\nC4 D |').length).toBe(0);
    });

    it('stays known after it has gone out of sight', () =>
    {
        const painter = new PainterNote(generator('signature: C\ntranspose: 3 0 7\nC4 D |'));
        for (let i = 0; i < 40; ++i)
        {
            painter.fetchSymbol();
        }
        const found = [];
        painter.elementList.forEach(s => s instanceof Signature && found.push(s));
        const [flats, naturals, sharp] = found.map(s => s.centerX);
        expect(painter.signatureAt(flats - 1)).toEqual({ signature: 0, nextX: flats });
        expect(painter.signatureAt(flats)).toEqual({ signature: -3, nextX: naturals });
        expect(painter.signatureAt(naturals)).toEqual({ signature: 0, nextX: sharp });

        // the flats are dropped, and the canvas is reset
        painter.unpaint(naturals - 5);
        painter.applyOffset(-naturals);
        expect(painter.signatureAt(-1)).toEqual({ signature: -3, nextX: 0 });
        expect(painter.signatureAt(0).signature).toBe(0);
    });

    it('leaves signs only on notes outside the key, until the bar line', () =>
    {
        expect(signs('signature: G\n^F4 G F F ^F ^F | F | ^F |', 8)).toBe('..=.^.=.');
        expect(signs('signature: F\n_B4 B B _B |', 4)).toBe('.=._');
        // in the next repetition too
        expect(signs('signature: G\nF4 ^F |', 4)).toBe('=^=^');
        // without bar lines each repetition starts again
        expect(signs('signature: C\n^F4 F ^F', 6)).toBe('^=^^=^');
    });

    it('does not repeat signs after a tie, but does after the bar line', () =>
    {
        expect(signs('signature: C\n^F4-^F ^F | G |', 4)).toBe('^...');
        expect(signs('signature: C\n^F4-|^F ^F |', 3)).toBe('^.^');
    });

    it('has room on both sides', () =>
    {
        const symbols = fetch(generator('signature: C\ntranspose: 0..11\n^C4 _D |'), 80);
        // the last few may have been fetched without their notes
        symbols.slice(0, 70).forEach((s, i) =>
        {
            if (s instanceof Signature)
            {
                const before = symbols.slice(0, i).filter(o => !(o instanceof Signature));
                before.forEach(o => expect(o.centerX + o.bb.right()).toBeLessThan(left(s)));
                const note = symbols.slice(i).find(o => o instanceof Note);
                expect(note.centerX + (note.signLeft() || 0) - (s.centerX + s.bb.right())).toBeGreaterThan(3);
            }
        });
    });
});

describe('chord names', () =>
{
    const box = s => ({ left: left(s), right: s.centerX + s.bb.right(), top: s.centerY + s.bb.top(), bottom: s.centerY + s.bb.bottom() });

    it('stay above the staff, and closer to it when nothing is in the way', () =>
    {
        const [chord] = fetch(generator('"C" C4 E'), 10).filter(s => s instanceof Chord);
        expect(chord.centerY).toBe(-36);
    });

    it('never touch the notes, beams, ties, tuplets and signatures, nor each other', () =>
    {
        [
            "\"Dm7\" a'4 b' \"G7\" c",
            '"Ebm7b5" (3g2ab "Bbmmaj7" (3e4fg',
            'transpose: 0..11\n"Dm7" D2F A3c1 (3c2BA z^F |\n"G7" GB df _a4 g- |\n"Cmaj7" g e c8 ||',
            'signature: C\ntranspose: 0..11\n"Dm7" d4 "G7" g "C#mmaj7" ^c\'',
            '"C#mmaj7" C "Dbaugmaj7" c\'',
        ].forEach(text =>
        {
            const symbols = fetch(generator(text), 120);
            const boxes = symbols.map(box);
            const hits = [];
            symbols.forEach((chord, i) => chord instanceof Chord && symbols.forEach((other, j) =>
            {
                const [a, b] = [boxes[i], boxes[j]];
                if (i !== j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
                {
                    hits.push([text, i, j, other.constructor.name]);
                }
            }));
            expect(hits).toEqual([]);
        });
    });

    it('share one height in each repetition', () =>
    {
        const chords = fetch(generator('"C" C4 "G" g\' "F" F'), 6).filter(s => s instanceof Chord);
        expect(chords.length).toBe(3);
        expect(new Set(chords.map(c => c.centerY)).size).toBe(1);
        expect(chords[0].centerY).toBeLessThan(-60);
    });
});
