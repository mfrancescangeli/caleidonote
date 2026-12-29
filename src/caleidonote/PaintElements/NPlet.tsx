import NotePaintContext from './NotePaintContext'
import Symbol from './Symbol'
import Note from './Note'
import Line from './Line'
import { drawGlyph, glyphWidth } from './DrawUtils'
import { GlyphName } from './glyphs'

// In staff spaces
const distance = 1.5;           // above the notes
const maxRise = 1;              // from the first to the last note
const hook = 0.8;
const bracketWidth = 0.16;
const digitHeight = 1.5;
const digitMargin = 0.4;        // between the bracket and the number
const halfNote = 0.6;
const signHeight = 1.8;         // of a flat, from the middle of its note

// The number of a tuplet, above its notes and rests. All of them have to be passed.
// The bracket is for the ones that are not joined by a beam of their own
class NPlet extends Symbol
{
    notes :Symbol[];
    bracket :boolean;
    line :Line;         // relative to the centre

    constructor(notes :Symbol[], context :NotePaintContext, bracket = false)
    {
        super(0, context);
        this.notes = notes;
        this.bracket = bracket;

        const { space } = context;
        const first = notes[0];
        const last = notes[notes.length-1];
        const top = (note: Symbol) => note.centerY + Math.min(note.bb.top(),
            note instanceof Note && note.signLeft() !== null ? -signHeight * space : 0);
        const limit = maxRise * space;
        const width = Math.max(last.centerX - first.centerX, 1);
        const rise = top(last) - top(first);
        // stems in different directions can make the tops go against the notes
        const follows = rise * (last.centerY - first.centerY) > 0;
        const slope = follows ? Math.max(-limit, Math.min(limit, rise)) / width : 0;
        const y1 = Math.min(...notes.map(note => top(note) - slope * (note.centerX - first.centerX))) - distance * space;

        const x1 = first.centerX - halfNote * space;
        const x2 = last.centerX + halfNote * space;
        this.line = new Line(first.centerX, y1, first.centerX + width, y1 + slope * width);
        this.line.moveEnds(x1, x2);
        this.centerX = (this.line.x1 + this.line.x2)/2;
        this.centerY = (this.line.y1 + this.line.y2)/2;
        this.line.move(-this.centerX, -this.centerY);

        this.bb.extendToPoint(this.line.x1, this.line.y1);
        this.bb.extendToPoint(this.line.x2, this.line.y2);
        this.bb.extendToPoint(0, -(bracket ? digitHeight/2 : digitHeight) * space);
    }

    draw = (ctx :CanvasRenderingContext2D) :void =>
    {
        const { space } = this.context;
        const digit = `tuplet${this.notes.length}` as GlyphName;
        const halfDigit = glyphWidth(digit)/2 * space;
        const baseline = this.bracket ? digitHeight/2 * space : 0;
        drawGlyph(ctx, digit, this.centerX - halfDigit, this.centerY + baseline, space);

        if (this.bracket)
        {
            const { x1, y1, x2, y2, getY } = this.line;
            const gap = halfDigit + digitMargin * space;
            ctx.save();
            ctx.translate(this.centerX, this.centerY);
            ctx.lineWidth = bracketWidth * space;
            ctx.beginPath();
            ctx.moveTo(x1, y1 + hook * space);
            ctx.lineTo(x1, y1);
            ctx.lineTo(-gap, getY(-gap));
            ctx.moveTo(gap, getY(gap));
            ctx.lineTo(x2, y2);
            ctx.lineTo(x2, y2 + hook * space);
            ctx.stroke();
            ctx.restore();
        }
    };
};

export default NPlet
