import Symbol from './Symbol'
import * as DrawUtils from './DrawUtils'
import { GlyphName } from './glyphs'
import NotePaintContext from './NotePaintContext'

const rests: { [power: number]: GlyphName } =
{
    0: 'restWhole',
    [-1]: 'restHalf',
    [-2]: 'restQuarter',
    [-3]: 'rest8th',
    [-4]: 'rest16th',
    [-5]: 'rest32nd',
    [-6]: 'rest64th',
};

class Rest extends Symbol
{
    dots :number = 0;
    private glyph: GlyphName;
    private usualY: number;

    constructor(power: number, cursor: number, context: NotePaintContext)
    {
        super(cursor, context);
        this.glyph = rests[power];
        // the whole rest hangs from the second line, all others are placed from the middle one
        this.usualY = power === 0 ? -context.space : 0;
        this.centerY = this.usualY;
        const box = DrawUtils.glyphBox(this.glyph);
        this.bb.x = -box.right/2 * context.space;
        this.bb.w = box.right * context.space;
        this.bb.y = box.top * context.space;
        this.bb.h = (box.bottom - box.top) * context.space;
    }

    draw = (ctx: CanvasRenderingContext2D) :void =>
    {
        const { space } = this.context;
        DrawUtils.drawGlyph(ctx, this.glyph, this.centerX + this.bb.left(), this.centerY, space);
        DrawUtils.drawDots(ctx, this.dots, this.centerX + this.bb.right(), this.centerY - this.usualY, true, space);
    }
};

export default Rest
