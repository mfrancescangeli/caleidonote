import Symbol from './Symbol';
import NotePaintContext from './NotePaintContext';
import { drawGlyph, glyphWidth } from './DrawUtils';
import { GlyphName } from './glyphs';
import { Meter } from '../pattern/types';

const digits = (n: number) => String(n).split('').map(c => `timeSig${c}` as GlyphName);
const widthOf = (glyphs: GlyphName[]) => glyphs.reduce((sum, glyph) => sum + glyphWidth(glyph), 0);

// Two numbers, one above the other
class TimeSignature extends Symbol
{
    meter: Meter;
    private width: number;      // in staff spaces

    // left: where it starts
    constructor(meter: Meter, left: number, context: NotePaintContext)
    {
        super(left, context);
        this.meter = meter;
        this.width = Math.max(widthOf(digits(meter.count)), widthOf(digits(meter.unit)));
        this.bb.extendToPoint(0, -2 * context.space);
        this.bb.extendToPoint(this.width * context.space, 2 * context.space);
    }

    draw = (ctx: CanvasRenderingContext2D): void =>
    {
        const { space } = this.context;
        const { count, unit } = this.meter;
        [digits(count), digits(unit)].forEach((glyphs, i) =>
        {
            let x = this.centerX + (this.width - widthOf(glyphs))/2 * space;
            glyphs.forEach(glyph =>
            {
                drawGlyph(ctx, glyph, x, (i === 0 ? -1 : 1) * space, space);
                x += glyphWidth(glyph) * space;
            });
        });
    }
}

export default TimeSignature;
