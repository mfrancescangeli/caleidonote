import * as React from 'react';
import { glyphs } from './PaintElements/glyphs';
import { staffLineWidth } from './PaintElements/Staff';

// In the same units as the score: a staff space is 10, and y = 0 is the middle line
const width = 44;
const fade = 14;

// A treble clef that stays at the left while the score slides under it
const Clef: React.FunctionComponent<{ zoom: number, height: number }> = ({ zoom, height }) =>
    <svg className="clef" role="img" aria-label="Treble clef" width={(width + fade) * zoom} height={height}
        viewBox={`0 ${-height/2/zoom} ${width + fade} ${height/zoom}`}>
        <defs>
            <linearGradient id="clefFade">
                <stop offset={width / (width + fade)} stopColor="#fffff0"/>
                <stop offset="1" stopColor="#fffff0" stopOpacity="0"/>
            </linearGradient>
        </defs>
        <rect x="0" y="-1000" width={width + fade} height="2000" fill="url(#clefFade)"/>
        {[-20, -10, 0, 10, 20].map(y =>
            <line key={y} x1="0" x2={width + fade} y1={y} y2={y} stroke="black" strokeWidth={staffLineWidth * 10}/>)}
        {/* its curl goes round the line of the G */}
        <path transform="translate(8 10) scale(0.04)" d={glyphs.gClef.path}/>
    </svg>;

export default Clef;
