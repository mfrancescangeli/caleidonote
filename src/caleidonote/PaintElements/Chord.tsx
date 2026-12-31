import * as DrawUtils from './DrawUtils';
import NotePaintContext from './NotePaintContext';
import Symbol from './Symbol';
import * as Utils from './Utils';
import { flat, nameOfDegree } from '../noteNames';

export enum ChordType
{
    maj   =0,
    maj7,
    maj9,
    m,
    m6,
    m7,
    mMaj7,
    aug,
    aug7,
    aug9,
    augMaj7,
    dim,
    dim7,
    hdim,
    sus4,
    _6,
    _7,
    _7b5,
    _9,
    _11
};

// What follows the name of the note: a sign of the same size, then a circle and some small text, raised.
// A b in the text is drawn as a flat
type Suffix = { sign?: string, circle?: 'whole' | 'crossed', text?: string };

const suffixes: { [type: number]: Suffix } =
{
    [ChordType.maj]: {},
    [ChordType.maj7]: { text: 'maj7' },
    [ChordType.maj9]: { text: 'maj9' },
    [ChordType.m]: { sign: '\u2212' },
    [ChordType.m6]: { sign: '\u2212', text: '6' },
    [ChordType.m7]: { sign: '\u2212', text: '7' },
    [ChordType.mMaj7]: { sign: '\u2212', text: 'maj7' },
    [ChordType.aug]: { sign: '+' },
    [ChordType.aug7]: { sign: '+', text: '7' },
    [ChordType.aug9]: { sign: '+', text: '9' },
    [ChordType.augMaj7]: { sign: '+', text: 'maj7' },
    [ChordType.dim]: { circle: 'whole' },
    [ChordType.dim7]: { circle: 'whole', text: '7' },
    [ChordType.hdim]: { circle: 'crossed' },
    [ChordType.sus4]: { text: 'sus4' },
    [ChordType._6]: { text: '6' },
    [ChordType._7]: { text: '7' },
    [ChordType._7b5]: { text: '7b5' },
    [ChordType._9]: { text: '9' },
    [ChordType._11]: { text: '11' },
};

// The same as text
export function chordName(note: number, alt: number, type: ChordType): string
{
    const { sign = '', circle, text = '' } = suffixes[type];
    return nameOfDegree(note, alt) + sign + (circle ? circle === 'whole' ? '\u00b0' : '\u00f8' : '') + text.replace('b', flat);
}

const fontFamily = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const size = 20;
const smallSize = 14;
const raise = 7;            // of the small text
const capHeight = 0.72;     // of the letters, for each unit of size
const circleWidth = 12;
const start = -6;           // the left side of the note below

// The widest that each part can be: the real width is only known when drawing
const letterWidth = 16;
const altWidth = 9;
const signWidth = 14;
const smallLetterWidth = 8;

// A chord name. centerY is the line on which it is written
export class Chord extends Symbol
{
    note :number;
    alt :number
    type :ChordType;
    name :string;
    
    constructor(note :number, alt :number, type: ChordType, cursor: number, context: NotePaintContext)
    {
        super(cursor, context);
        this.note = note;
        this.alt = alt;
        this.type = type;
        this.name = 'CDEFGAB'[Utils.mod(note, 7)];
        this.centerY = -3.6 * context.space;

        const { sign, circle, text = '' } = suffixes[type];
        this.bb.x = start;
        this.bb.w = letterWidth + (alt ? altWidth : 0) + (sign ? signWidth : 0) + (circle ? circleWidth : 0)
            + smallLetterWidth * text.length;
        this.bb.h = raise + capHeight * smallSize;
        this.bb.y = -this.bb.h;
    }

    draw = ( ctx: CanvasRenderingContext2D ) :void =>
    {
        const { sign, circle, text = '' } = suffixes[this.type];
        let x = this.centerX + start;
        let y = this.centerY;
        const write = (what: string) =>
        {
            ctx.fillText(what, x, y);
            x += ctx.measureText(what).width;
        };
        // height: the size of the letters next to it
        const accidental = (alt: number, height: number) =>
        {
            const glyph = alt < 0 ? 'accidentalFlat' : 'accidentalSharp';
            const space = height * 0.36;
            DrawUtils.drawGlyph(ctx, glyph, x + 1, y - (alt < 0 ? 0.7 : 1.1) * space, space);
            x += 1 + DrawUtils.glyphWidth(glyph) * space;
        };

        ctx.save();
        ctx.font = `${size}px ${fontFamily}`;
        write(this.name);
        if (this.alt !== 0)
        {
            accidental(this.alt, size);
        }
        if (sign)
        {
            x += 1;
            write(sign);
        }

        x += 1;
        y -= raise;
        ctx.font = `${smallSize}px ${fontFamily}`;
        if (circle)
        {
            const radius = 4;
            const middle = y - capHeight * smallSize/2;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.arc(x + radius + 1, middle, radius, 0, Math.PI*2);
            if (circle === 'crossed')
            {
                ctx.moveTo(x, middle + radius + 1);
                ctx.lineTo(x + 2*radius + 2, middle - radius - 1);
            }
            ctx.stroke();
            x += circleWidth;
        }
        text.split(/(b)/).forEach(part =>
        {
            if (part === 'b')
            {
                accidental(-1, smallSize);
                x += 1;
            }
            else
            {
                write(part);
            }
        });
        ctx.restore();
    }
};

export default Chord
