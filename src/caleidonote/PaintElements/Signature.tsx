import Symbol from './Symbol';
import NotePaintContext from './NotePaintContext';
import { drawGlyph, glyphBox, glyphWidth } from './DrawUtils';
import { GlyphName } from './glyphs';
import { signatureDegrees } from '../pattern/music';
import { Clef } from '../clefs';

// Where each degree (C=0 ... B=6) is written on a treble staff
const sharpPitches = [7, 8, 9, 10, 11, 5, 6];
const flatPitches = [7, 8, 9, 3, 4, 5, 6];
const gap = 0.1;    // between two signs

type Sign = { x: number, y: number };

// The sharps or flats of a key, in staff spaces from their left end and the middle line.
// signature: number of sharps, or of flats if negative. Without any, naturals cancel the previous ones
export function signatureSigns(signature: number, clef: Clef, previous = 0): { glyph: GlyphName, width: number, signs: Sign[] }
{
    const shown = signature || previous;
    const glyph = signature === 0 ? 'accidentalNatural' : signature > 0 ? 'accidentalSharp' : 'accidentalFlat';
    const step = glyphWidth(glyph) + gap;
    const signs = signatureDegrees(shown).map((degree, i) =>
        ({ x: i * step, y: 3 - ((shown > 0 ? sharpPitches : flatPitches)[degree] + clef.steps) / 2 }));
    return { glyph, width: signs.length > 0 ? signs.length * step - gap : 0, signs };
}

class Signature extends Symbol
{
    signature: number;
    glyph: GlyphName;
    signs: Sign[];

    // left: where it starts
    constructor(signature: number, previous: number, clef: Clef, left: number, context: NotePaintContext)
    {
        super(left, context);
        this.signature = signature;
        const { glyph, width, signs } = signatureSigns(signature, clef, previous);
        this.glyph = glyph;
        this.signs = signs;

        const { top, bottom } = glyphBox(glyph);
        const { space } = context;
        signs.forEach(({ y }) =>
        {
            this.bb.extendToPoint(0, (y + top) * space);
            this.bb.extendToPoint(width * space, (y + bottom) * space);
        });
    }

    draw = (ctx: CanvasRenderingContext2D): void =>
    {
        const { space } = this.context;
        this.signs.forEach(({ x, y }) => drawGlyph(ctx, this.glyph, this.centerX + x * space, y * space, space));
    }
}

export default Signature;
