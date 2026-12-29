import Symbol from './Symbol';
import Note from './Note';
import NotePaintContext from './NotePaintContext';

// In staff spaces
const fromCenter = 0.8;     // where it starts and ends, from the middle of the notes
const fromHead = 0.45;      // how far above or below the middle of the notes
const maxHeight = 1.1;
const thickness = 0.25;     // in the middle

class Tie extends Symbol
{
    dX :number;
    above: boolean;

    constructor(note1 :Note, note2 :Note, context :NotePaintContext)
    {
        super(0, context);
        const { space } = context;
        const start = note1.dots > 0 ? note1.headRight() + 0.2 * space : fromCenter * space;
        this.centerX = note1.centerX + start;
        this.dX = note2.centerX - fromCenter * space - this.centerX;

        // on the side of the notes that has no stem; above if one goes up and the other down
        const goesUp = (note: Note) => note.stem ? note.stem.h < 0 : note.centerY > 0;
        this.above = !(goesUp(note1) && goesUp(note2));
        this.centerY = note1.centerY + (this.above ? -fromHead : fromHead) * space;
        this.bb.extendToPoint(this.dX, (this.above ? -maxHeight : maxHeight) * space);
    }

    draw = (ctx : CanvasRenderingContext2D) :void =>
    {
        const { space } = this.context;
        const height = Math.min(maxHeight * space, this.dX * 0.25);
        // a curve like this one goes up to 3/4 of its control points
        const direction = (this.above ? -1 : 1) * 4/3;
        const outer = direction * height;
        const inner = direction * (height - thickness * space);
        const { dX } = this;

        ctx.save();
        ctx.translate(this.centerX, this.centerY);
        ctx.lineWidth = 0.07 * space;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(dX*0.25, outer, dX*0.75, outer, dX, 0);
        ctx.bezierCurveTo(dX*0.75, inner, dX*0.25, inner, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }
};

export default Tie
