import Judge from './Judge';
import PainterNote from './PainterNote';
import PatternGenerator from './PatternGenerator';
import Note from './PaintElements/Note';
import { bass, treble } from './clefs';
import { parsePattern } from './pattern/parsePattern';
import { placeOf } from './wrongNote';

describe('the place of what was played', () =>
{
    // on a treble staff middle C is 0
    it('is where it would be written', () =>
    {
        expect(placeOf({ pitch: 0, alt: 0 }, 0, 4, 'E')).toEqual({ pitch: 2, alt: 0 });
        expect(placeOf({ pitch: 0, alt: 0 }, 0, -1, 'B')).toEqual({ pitch: -1, alt: 0 });
        expect(placeOf({ pitch: 5, alt: 0 }, 9, 1, 'B\u266d')).toEqual({ pitch: 6, alt: -1 });
        expect(placeOf({ pitch: 3, alt: 1 }, 6, 2, 'G\u266f')).toEqual({ pitch: 4, alt: 1 });
        // the same line, with another sign
        expect(placeOf({ pitch: 6, alt: -1 }, 10, 1, 'B')).toEqual({ pitch: 6, alt: 0 });
    });

    it('knows that C flat is a C', () =>
    {
        expect(placeOf({ pitch: 7, alt: -1 }, 11, 1, 'C')).toEqual({ pitch: 7, alt: 0 });
    });

    it('stays near the staff', () =>
    {
        expect(placeOf({ pitch: 7, alt: 0 }, 12, 38, 'D')).toEqual({ pitch: 15, alt: 0 });
        expect(placeOf({ pitch: 0, alt: 0 }, 0, -23, 'C\u266f').pitch).toBeGreaterThanOrEqual(-6);
    });
});

describe('the octave of a wrong note', () =>
{
    const wrongAfter = played =>
    {
        const judge = new Judge();
        [0, 2, 4, 5].forEach((tone, i) =>
            judge.expect({ at: 1 + i, length: 1, tone, transpose: 0, name: 'CDEF'[i], chord: '', symbols: [] }));
        played.forEach((tone, i) => judge.play({ at: 1.08 + i, tone }));
        return judge.decide(6).pop();
    };

    it('is the one that was played', () =>
    {
        expect(wrongAfter([0, 2, 4, 7])).toMatchObject({ result: 'wrong', played: 'G', distance: 2 });
    });

    it('is the one of the score for who plays everything in another octave', () =>
    {
        expect(wrongAfter([12, 14, 16, 19])).toMatchObject({ result: 'wrong', played: 'G', distance: 2 });
        // but not after only one in another octave
        expect(wrongAfter([0, 2, 16, 7])).toMatchObject({ distance: 2 });
    });
});

describe('the sign of a wrong note', () =>
{
    // what was played instead of one of the notes
    const signed = (text, index, distance, name, clef = treble) =>
    {
        const painter = new PainterNote(new PatternGenerator(parsePattern(text).pattern, undefined, clef));
        const notes = [];
        while (notes.length <= index)
        {
            painter.fetchSymbol();
            notes.length = 0;
            painter.elementList.forEach(s => s instanceof Note && notes.push(s));
        }
        const tones = [0, 2, 4, 5, 7, 9, 11];
        const note = notes[index];
        const pitch = note.pitch - clef.steps;
        const tone = 12 * Math.floor(pitch / 7) + tones[((pitch % 7) + 7) % 7] + note.alt;
        painter.markWrong([note], { tone, distance, name, colour: 'red', written: 'black' });
        return note.mark.played;
    };

    it('is a natural only where it is needed', () =>
    {
        expect(signed('C2 D2 E2 F2 |', 1, 2, 'E')).toMatchObject({ pitch: 2, alt: 0, natural: false });
        expect(signed('C2 _B2 A2 F2 |', 1, 1, 'B')).toMatchObject({ pitch: 6, natural: true });
        // earlier in the bar
        expect(signed('_B2 A2 G2 F2 |', 1, 2, 'B')).toMatchObject({ pitch: 6, natural: true });
        expect(signed('_B2 A2 G2 F2 | A2 G2 F2 E2 |', 4, 2, 'B')).toMatchObject({ pitch: 6, natural: false });
        // in the key
        expect(signed('signature: G\nG2 E2 G2 G2 |', 1, 1, 'F')).toMatchObject({ pitch: 3, natural: true });
    });

    it('is right in bass clef', () =>
    {
        expect(signed('C2 D2 E2 F2 |', 1, 2, 'E', bass)).toMatchObject({ pitch: 2 + bass.steps, alt: 0 });
    });
});
