import * as React from 'react';
import { glyphs } from './PaintElements/glyphs';
import { glyphWidth } from './PaintElements/DrawUtils';
import { signatureSigns } from './PaintElements/Signature';
import { staffLineWidth } from './PaintElements/Staff';
import { ink, paper } from './theme';

// In the same units as the score: a staff space is 10, and y = 0 is the middle line
export const space = 10;
const fade = 14;
const glyphScale = `scale(${space / 250})`;

// Where the middle line is in the score area, from 0 (top) to 1. There is more above it, for the chord names
export const staffPosition = 120 / 220;

// Where the key signature stays, after the clef
export const signatureX = 44;

type ClefProps = { zoom: number, height: number };
// nextX: where the next signature is on its way here, or Infinity
type ClefState = { signature: number, nextX: number };

// A treble clef that stays at the left while the score slides under it, with the current key signature.
// The next signature pushes the current one away, and is replaced by the fixed one when it gets to its place
class Clef extends React.Component<ClefProps, ClefState>
{
    state = { signature: 0, nextX: Infinity };

    // Called for every frame, so it only draws when something has to change
    show = (signature: number, nextX: number): void =>
    {
        const end = signatureX + signatureSigns(signature).width * space;
        // further away it makes no difference
        const near = nextX < end + fade ? nextX : Infinity;
        if (signature !== this.state.signature || near !== this.state.nextX)
        {
            this.setState({ signature, nextX: near });
        }
    }

    render()
    {
        const { zoom, height } = this.props;
        const { signature, nextX } = this.state;
        const { glyph, width, signs } = signatureSigns(signature);
        // the next signature has to stay readable
        const solid = Math.min(signatureX + width * space, nextX - fade);
        const total = solid + fade;
        const visible = signs.filter(({ x }) => signatureX + (x + glyphWidth(glyph)) * space <= solid + 0.01);
        const count = Math.abs(signature);
        const label = count === 0 ? '' : `, ${count} ${signature > 0 ? 'sharp' : 'flat'}${count > 1 ? 's' : ''}`;
        return (
            <svg className="clef" role="img" aria-label={'Treble clef' + label} width={total * zoom} height={height}
                viewBox={`0 ${-height*staffPosition/zoom} ${total} ${height/zoom}`}>
                <defs>
                    <linearGradient id="clefFade">
                        <stop offset={solid / total} stopColor={paper}/>
                        <stop offset="1" stopColor={paper} stopOpacity="0"/>
                    </linearGradient>
                </defs>
                <rect x="0" y="-1000" width={total} height="2000" fill="url(#clefFade)"/>
                {[-20, -10, 0, 10, 20].map(y =>
                    <line key={y} x1="0" x2={total} y1={y} y2={y} stroke={ink} strokeWidth={staffLineWidth * space}/>)}
                {/* its curl goes round the line of the G */}
                <path transform={`translate(8 10) ${glyphScale}`} d={glyphs.gClef.path} fill={ink}/>
                {visible.map(({ x, y }) =>
                    <path key={x} transform={`translate(${signatureX + x * space} ${y * space}) ${glyphScale}`} d={glyphs[glyph].path} fill={ink}/>)}
            </svg>
        );
    }
}

export default Clef;
