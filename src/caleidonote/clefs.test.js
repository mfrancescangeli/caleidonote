import PatternGenerator from './PatternGenerator';
import { bass, treble } from './clefs';
import { instruments } from './voices';
import Note from './PaintElements/Note';
import Signature, { signatureSigns } from './PaintElements/Signature';
import { parsePattern } from './pattern/parsePattern';

const layOut = (text, clef) =>
{
    const generator = new PatternGenerator(parsePattern(text).pattern, () => 0, clef);
    const symbols = Array.from({ length: 12 }, () => generator.fetchSymbol().s);
    return { symbols, notes: symbols.filter(s => s instanceof Note), sounds: generator.takeNotes() };
};
// in staff spaces from the middle line, downwards
const height = note => note.centerY / 10;

it('writes and plays two octaves lower in bass clef', () =>
{
    // C2, G2 on the bottom line and A3 on the top one
    const { notes, sounds } = layOut('C4 G4 a4 |', bass);
    expect(notes.slice(0, 3).map(height)).toEqual([4, 2, -2]);
    expect(sounds.slice(0, 3).map(({ tone }) => tone)).toEqual([-24, -17, -3]);
});

it('is in treble clef unless told otherwise', () =>
{
    const { notes, sounds } = layOut('C4 E4 f4 |');
    expect(notes.slice(0, 3).map(height)).toEqual([3, 2, -2]);
    expect(sounds.slice(0, 3).map(({ tone }) => tone)).toEqual([0, 4, 17]);
});

it('adds ledger lines where the staff ends', () =>
{
    const [low, line] = layOut('E4 G4 |', bass).notes;
    // E2 is the first ledger line
    expect(low.pitch).toBe(0);
    expect(line.pitch).toBe(2);
});

it('writes the key signature where it goes in each clef', () =>
{
    const ys = (signature, clef) => signatureSigns(signature, clef).signs.map(({ y }) => y);
    // F# is on the top line of a treble staff, and on the second one from the top in bass clef
    expect(ys(2, treble)).toEqual([-2, -0.5]);
    expect(ys(2, bass)).toEqual([-1, 0.5]);
    // Bb is on the middle line, and on the second one from the bottom
    expect(ys(-1, treble)).toEqual([0]);
    expect(ys(-1, bass)).toEqual([1]);
});

it('draws changes of key signature in the clef', () =>
{
    const { symbols } = layOut('signature: G\nG4 A4 |', bass);
    const signature = symbols.find(s => s instanceof Signature);
    expect(signature.signs[0].y).toBe(-1);
});

it('has one instrument in bass clef, that does not transpose', () =>
{
    const found = instruments.filter(({ clef }) => clef === bass);
    expect(found.length).toBe(1);
    expect(found[0].semitones).toBe(0);
});
