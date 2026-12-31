import NotePaintContext from './NotePaintContext'
import Symbol from './Symbol'
import * as DrawUtils from './DrawUtils'
import { GlyphName } from './glyphs'

// All of these are in staff spaces
export const stemWidth = 0.12;
const stemLength = 3.5;
const ledgerWidth = 0.16;
const ledgerExtension = 0.4;    // on each side of the note
const signGap = 0.25;           // between a sharp, flat or natural and its note
const signSteps = 6;            // two signs closer than this, in lines and spaces, cannot be one above the other

const signs: { [alt: number]: GlyphName } = { [-1]: 'accidentalFlat', 0: 'accidentalNatural', 1: 'accidentalSharp' };

// y: the font's distance between the start of the flag and the end of the stem, downwards.
// The flags after the second make the stem longer
const flags: { [power: number]: { up: GlyphName, upY: number, down: GlyphName, downY: number, stem: number } } =
{
    [-3]: { up: 'flag8thUp', upY: -0.04, down: 'flag8thDown', downY: 0.13, stem: 0 },
    [-4]: { up: 'flag16thUp', upY: -0.09, down: 'flag16thDown', downY: 0.13, stem: 0 },
    [-5]: { up: 'flag32ndUp', upY: 0.38, down: 'flag32ndDown', downY: -0.45, stem: 0.75 },
    [-6]: { up: 'flag64thUp', upY: 1.17, down: 'flag64thDown', downY: -1.24, stem: 1.5 },
};

// Another note, only its head: what was played instead
export type PlayedHead = { pitch: number, alt: number, natural: boolean, colour: string };
// How it was played: another colour and, if there is one, some text under it
export type Mark = { colour: string, text: string, played?: PlayedHead };

const textSize = 15;

class Note extends Symbol
{
    mark: Mark | null = null;
    pitch :number;
    alt :number;
    natural = false;
    centerY :number;
    power :number;
    drawFlag = true;
    stem :{x:number, y:number, h:number}|null = null;
    dots :number = 0;

    constructor (power: number, note: number, alt: number, cursor: number, context: NotePaintContext)
    {
        super(0, context);

        this.pitch = note;
        this.alt = alt;
        this.power = power;
        this.context = context;  
        this.centerX = cursor;
        this.centerY = context.space * 3 - this.pitch * context.space/2;
        if ( this.power < 0 )
        {
            const flag = flags[this.power];
            // far from the staff, the stem still reaches the middle line
            const h = Math.max((stemLength + (flag ? flag.stem : 0)) * context.space, Math.abs(this.centerY));
            this.setstemH( this.centerY > 0 ? -h : h );
        }
        else
        {
            this.updateBB();
        }
    }    
    
    updateBB = () =>
    {
        this.bb.y = -this.context.space/2;
        this.bb.h = this.context.space;
        if ( this.stem )
        {
            this.bb.extendToPoint(0, this.stem.h);
        }
    }
    
    private head = (): GlyphName =>
    {
        return this.power >= 0 ? 'noteheadWhole' : this.power === -1 ? 'noteheadHalf' : 'noteheadBlack';
    }
    private headWidth = () => DrawUtils.glyphWidth(this.head());

    private sign = (): GlyphName | null =>
    {
        return this.alt !== 0 || this.natural ? signs[this.alt] : null;
    }

    private hasLedgerLines = () => this.pitch <= 0 || this.pitch >= 12;

    // Half the width of the note with its ledger lines, which push the signs away
    private halfWidth = () => this.headWidth()/2 + (this.hasLedgerLines() ? ledgerExtension : 0);

    // How far the sharp, flat or natural reaches to the left of the centre; null if there is none
    signLeft = (): number | null =>
    {
        const sign = this.sign();
        return sign && -(this.halfWidth() + signGap + DrawUtils.glyphWidth(sign)) * this.context.space;
    }

    // How far the note reaches to the right of the centre, with its dots but without its flag
    headRight = (): number =>
    {
        return Math.max(this.halfWidth(), this.headWidth()/2 + DrawUtils.dotsWidth(this.dots)) * this.context.space;
    }

    getstemX = (above :boolean) :number =>
    {
        const x = (this.headWidth()/2 - stemWidth/2) * this.context.space;
        return above ? x : -x;
    };
    
    setstemH = (hstem :number) :void =>
    {
        if ( hstem > 0 )
        {
            this.stem = {x:this.getstemX(false), y:0, h:hstem};  
        }
        else if ( hstem < 0 )
        {
            this.stem = {x:this.getstemX(true), y:0, h:hstem};            
        }   
        else
        {
            this.stem = null;
        }
        this.updateBB();
    };
       
    
    draw = (ctx: CanvasRenderingContext2D) =>
    {
        const space = this.context.space;
        const x = this.centerX;
        const y = this.centerY;
        ctx.save();
        if (this.mark)
        {
            ctx.fillStyle = ctx.strokeStyle = this.mark.colour;
            ctx.font = `600 ${textSize}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
            ctx.textAlign = 'center';
            // under the staff, and under the note or its stem if they are lower
            ctx.fillText(this.mark.text, x, Math.max(2 * space, y + this.bb.bottom()) + space/2 + textSize);
        }

        // ledger lines, below and above the staff
        ctx.lineWidth = ledgerWidth * space;
        const halfLedger = (this.headWidth()/2 + ledgerExtension) * space;
        const ledgerLine = (pitch: number) =>
        {
            const yLine = space * 3 - pitch * space/2;
            ctx.beginPath();
            ctx.moveTo(x - halfLedger, yLine);
            ctx.lineTo(x + halfLedger, yLine);
            ctx.stroke();
        };
        for ( let pitch = 0; pitch >= this.pitch; pitch -= 2 )
        {
            ledgerLine(pitch);
        }
        for ( let pitch = 12; pitch <= this.pitch; pitch += 2 )
        {
            ledgerLine(pitch);
        }

        if (this.stem)
        {
            const up = this.stem.h < 0;
            const yEnd = y + this.stem.h;
            ctx.lineWidth = stemWidth * space;
            ctx.beginPath();
            // from the side of the note, not from its middle
            ctx.moveTo(x + this.stem.x, y + (up ? -0.168 : 0.168) * space);
            ctx.lineTo(x + this.stem.x, yEnd);
            ctx.stroke();

            const flag = flags[this.power];
            if ( this.drawFlag && flag )
            {
                const xFlag = x + this.stem.x - stemWidth/2 * space;
                DrawUtils.drawGlyph(ctx, up ? flag.up : flag.down, xFlag, yEnd + (up ? flag.upY : flag.downY) * space, space);
            }
        }

        const halfHead = this.headWidth()/2 * space;
        DrawUtils.drawGlyph(ctx, this.head(), x - halfHead, y, space);
        // the tip of a flag comes down to where the dots would be
        const besideFlag = this.drawFlag && flags[this.power] && this.stem && this.stem.h < 0;
        const xDots = x + halfHead + (besideFlag ? 0.8 * space : 0);
        DrawUtils.drawDots(ctx, this.dots, xDots, y, this.pitch % 2 === 0, space);

        const sign = this.sign();
        if ( sign )
        {
            DrawUtils.drawGlyph(ctx, sign, x + (this.signLeft() as number), y, space);
        }
        ctx.restore();
        if (this.mark && this.mark.played)
        {
            this.drawPlayed(ctx, this.mark.played);
        }
    };

    // In the same place as the written one, as in a chord, if there is room
    private drawPlayed = (ctx: CanvasRenderingContext2D, { pitch, alt, natural, colour }: PlayedHead) =>
    {
        const { space } = this.context;
        const y = space * 3 - pitch * space/2;
        const width = DrawUtils.glyphWidth('noteheadBlack') * space;
        const sign = alt !== 0 || natural ? signs[alt] : null;
        const signWidth = sign ? DrawUtils.glyphWidth(sign) * space : 0;
        const steps = Math.abs(pitch - this.pitch);
        const hasLedger = pitch <= 0 || pitch >= 12;
        const half = width/2 + (hasLedger ? ledgerExtension * space : 0);
        const gap = signGap * space;
        let x = this.centerX;
        let xSign = x - half - gap - signWidth;
        if (steps === 0)
        {
            // on the same line there is only another sign, which has to be next to its note
            xSign = x + this.headRight() + gap;
            x = xSign + signWidth + gap + half;
        }
        else
        {
            const left = this.signLeft();
            if (left !== null && steps < signSteps)
            {
                xSign = Math.min(xSign, x + left - gap/2 - signWidth);
            }
            if (steps === 1)
            {
                xSign = Math.min(xSign, x - this.halfWidth() * space - gap - signWidth);
                x += (this.headWidth() * space + width) / 2;
            }
        }
        ctx.save();
        ctx.fillStyle = ctx.strokeStyle = colour;
        ctx.lineWidth = ledgerWidth * space;
        const ledgerLine = (at: number) =>
        {
            ctx.beginPath();
            ctx.moveTo(x - half, space * 3 - at * space/2);
            ctx.lineTo(x + half, space * 3 - at * space/2);
            ctx.stroke();
        };
        for (let at = 0; at >= pitch; at -= 2)
        {
            ledgerLine(at);
        }
        for (let at = 12; at <= pitch; at += 2)
        {
            ledgerLine(at);
        }
        DrawUtils.drawGlyph(ctx, 'noteheadBlack', x - width/2, y, space);
        if (sign)
        {
            DrawUtils.drawGlyph(ctx, sign, xSign, y, space);
        }
        ctx.restore();
    };
};

export default Note