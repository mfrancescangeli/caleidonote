import Beam, { beamDistance } from './Beam'
import Line from './Line'
import Note, { stemWidth } from './Note'
import NotePaintContext from './NotePaintContext'

// How far a beam that belongs to one note only sticks out, in staff spaces
const stubLength = 1.1;

export class BeamUnderBeam extends Beam
{
    // From n1 to n2. Without one of them, it is a short beam on the inner side of the other
    constructor(otherBeam :Beam, n1: Note|null, n2: Note|null, context: NotePaintContext)
    {
        super(otherBeam.notes, context);

        this.barAbove = otherBeam.barAbove;
        const { x1, y1, x2, y2 } = otherBeam.line;
        this.line = new Line(x1, y1, x2, y2);
        const distance = (this.barAbove ? beamDistance : -beamDistance) * context.space;
        this.line.move(otherBeam.centerX, otherBeam.centerY + distance);

        const half = stemWidth/2 * context.space;
        const stemX = (note: Note) => note.centerX + note.getstemX(this.barAbove);
        const left = n1 ? stemX(n1) - half : stemX(n2 as Note) - stubLength * context.space;
        const right = n2 ? stemX(n2) + half : stemX(n1 as Note) + stubLength * context.space;
        this.line.moveEnds(left, right);
        this.centerLine();
    }
}

export default BeamUnderBeam
