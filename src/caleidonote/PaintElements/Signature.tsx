import Symbol from './Symbol';
import NotePaintContext from './NotePaintContext';
import { drawGlyph, glyphBox, glyphWidth } from './DrawUtils';
import { GlyphName } from './glyphs';
import { signatureDegrees } from '../pattern/music';

// Where each degree (C=0 ... B=6) is written on a treble staff
const sharpPitches = [7, 8, 9, 10, 11, 5, 6];
const flatPitches = [7, 8, 9, 3, 4, 5, 6];
const gap = 0.1;    // between two signs, in staff spaces

// The sharps or flats of a key. Going to a key that has none, naturals cancel the ones before
class Signature extends Symbol
{
    glyph: GlyphName;
    pitches: number[];

    // left: where it starts. signature: number of sharps, or of flats if negative
    constructor(signature: number, previous: number, left: number, context: NotePaintContext)
    {
        super(left, context);
        const shown = signature || previous;
        this.glyph = signature === 0 ? 'accidentalNatural' : signature > 0 ? 'accidentalSharp' : 'accidentalFlat';
        this.pitches = signatureDegrees(shown).map(degree => (shown > 0 ? sharpPitches : flatPitches)[degree]);

        const { top, bottom } = glyphBox(this.glyph);
        const { space } = context;
        this.pitches.forEach((pitch, i) =>
        {
            this.bb.extendToPoint(0, this.signY(pitch) + top * space);
            this.bb.extendToPoint(this.signX(i) + glyphWidth(this.glyph) * space, this.signY(pitch) + bottom * space);
        });
    }

    private signX = (i: number) => i * (glyphWidth(this.glyph) + gap) * this.context.space;
    private signY = (pitch: number) => (3 - pitch/2) * this.context.space;

    draw = (ctx: CanvasRenderingContext2D): void =>
    {
        this.pitches.forEach((pitch, i) =>
            drawGlyph(ctx, this.glyph, this.centerX + this.signX(i), this.signY(pitch), this.context.space));
    }
}

export default Signature;
