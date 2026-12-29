import Symbol from './Symbol'
import Line from './Line'
import Note, { stemWidth } from './Note'
import NotePaintContext from './NotePaintContext';

// In staff spaces
const thickness = 0.5;
export const beamDistance = 0.75;   // from one beam to the next one under it
const restClearance = 0.2;
const shortestStem = 3.25;
const maxRise = 1;                  // from the first to the last note
const maxSlope = 0.2;

// The stems go up if the note furthest from the middle line is below it
function stemsGoUp(notes: Note[]): boolean
{
    const ys = notes.map(note => note.centerY);
    return Math.max(...ys) > -Math.min(...ys);
}

// Beams follow the notes only a little, and not at all if a note in the middle comes closer than the ends
function findSlope(notes: Note[], up: boolean, space: number): number
{
    const first = notes[0];
    const last = notes[notes.length-1];
    const closeness = (note: Note) => up ? -note.centerY : note.centerY;
    const ends = Math.max(closeness(first), closeness(last));
    const width = last.centerX - first.centerX;
    if (width <= 0 || notes.slice(1, -1).some(note => closeness(note) >= ends))
    {
        return 0;
    }
    const limit = Math.min(maxRise * space, maxSlope * width);
    const rise = (last.centerY - first.centerY)/2;
    return Math.max(-limit, Math.min(limit, rise)) / width;
}

export class Beam extends Symbol
{
    notes :Note[];
    line: Line;         // relative to the centre
    barAbove: boolean;

    constructor( notes :Note[], context :NotePaintContext )
    {
        super(0, context);
        const { space } = context;
        this.notes = notes;
        this.barAbove = stemsGoUp(notes);
        const up = this.barAbove;
        const slope = findSlope(notes, up, space);

        const xs = notes.map(note => note.centerX + note.getstemX(up));
        const x1 = xs[0];
        const x2 = xs[xs.length-1];

        // the third beam and the next ones need longer stems
        const beams = Math.max(...notes.map(note => -note.power - 2));
        const stem = (shortestStem + beamDistance * Math.max(0, beams - 2)) * space;

        // the height at x1 that leaves enough stem to every note, and reaches the middle line
        const direction = up ? -1 : 1;
        const furthest = (ys: number[]) => up ? Math.min(...ys) : Math.max(...ys);
        const y1 = furthest([
            ...notes.map((note, i) => note.centerY + direction * stem - slope * (xs[i] - x1)),
            0,
            -slope * (x2 - x1)
        ]);

        notes.forEach((note, i) => note.setstemH(y1 + slope * (xs[i] - x1) - note.centerY));

        // up to the outer side of the stems
        const half = stemWidth/2 * space;
        this.line = new Line(x1 - half, y1 - slope * half, x2 + half, y1 + slope * (x2 + half - x1));
        this.centerLine();
    }

    // Moves a rest between the notes away from the beams, by whole spaces so that it stays on the lines
    clear = (rest: Symbol) =>
    {
        const { space } = this.context;
        const beams = Math.max(...this.notes.map(note => -note.power - 2));
        const depth = (thickness/2 + beamDistance * (beams - 1) + restClearance) * space;
        const y = this.centerY + this.line.getY(rest.centerX - this.centerX);
        const missing = this.barAbove
            ? y + depth - (rest.centerY + rest.bb.top())
            : rest.centerY + rest.bb.bottom() - (y - depth);
        if (missing > 0)
        {
            rest.centerY += (this.barAbove ? 1 : -1) * Math.ceil(missing / space) * space;
        }
    }

    // From absolute coordinates to relative ones
    protected centerLine = () =>
    {
        const { x1, y1, x2, y2 } = this.line;
        this.centerX = (x1 + x2)/2;
        this.centerY = (y1 + y2)/2;
        this.line.move(-this.centerX, -this.centerY);
        this.bb.x = this.line.x1;
        this.bb.w = x2 - x1;
        this.bb.y = Math.min(this.line.y1, this.line.y2);
        this.bb.h = Math.abs(y2 - y1);
    }

    draw = (ctx: CanvasRenderingContext2D) =>
    {
        const { x1, y1, x2, y2 } = this.line;
        const half = thickness/2 * this.context.space;
        ctx.save();
        ctx.translate(this.centerX, this.centerY);
        ctx.beginPath();
        ctx.moveTo(x1, y1 - half);
        ctx.lineTo(x2, y2 - half);
        ctx.lineTo(x2, y2 + half);
        ctx.lineTo(x1, y1 + half);
        ctx.fill();
        ctx.restore();
    };
}

export default Beam
