import { GlyphName, glyphs } from './glyphs';

const unitsPerSpace = 250;
const paths: { [name: string]: Path2D } = {};

// Size of a symbol, in staff spaces from its origin
export function glyphBox(name: GlyphName)
{
    const { left, right, top, bottom } = glyphs[name];
    return { left: left / unitsPerSpace, right: right / unitsPerSpace, top: top / unitsPerSpace, bottom: bottom / unitsPerSpace };
}

export function glyphWidth(name: GlyphName): number
{
    return glyphs[name].right / unitsPerSpace;
}

// Draws a music symbol with its origin (left end, baseline) at x, y. space is the size of a staff space
export function drawGlyph(ctx: CanvasRenderingContext2D, name: GlyphName, x: number, y: number, space: number)
{
    paths[name] = paths[name] || new Path2D(glyphs[name].path);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(space / unitsPerSpace, space / unitsPerSpace);
    ctx.fill(paths[name]);
    ctx.restore();
}

const dotGap = 0.35;
const dotStep = 0.6;

// How far the dots reach, in staff spaces from the end of the note
export function dotsWidth(dots: number): number
{
    return dots > 0 ? dotGap + glyphWidth('augmentationDot') + dotStep * (dots - 1) : 0;
}

// x: the end of the note. Dots never sit on a line, which is where even pitches are
export function drawDots(ctx: CanvasRenderingContext2D, dots: number, x: number, y: number, onLine: boolean, space: number)
{
    for (let i = 0; i < dots; ++i)
    {
        drawGlyph(ctx, 'augmentationDot', x + (dotGap + dotStep * i) * space, y - (onLine ? 0.5 * space : 0), space);
    }
}
