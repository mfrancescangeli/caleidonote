import * as React from 'react';
import './App.css'
import Painter from './Painter'
import Sound from './Sound'
import { Swing } from './jazz'
import { Voice } from './voices'
import { ink, paper } from './theme'
import Clef, { signatureX, space, staffPosition } from './Clef'
import { glyphWidth } from './PaintElements/DrawUtils'

type ScrollerProps =
{
    zoom: number,
    bpm: number,                    // crotchets in a minute
    sound: Sound,
    metronome: boolean,
    backbeats: boolean,     // only 2 and 4
    playNotes: boolean,
    playChords: boolean,
    swing: Swing,
    voice: Voice,           // of the notes
    chordVoice: Voice,
    transpose: number,      // semitones from what is written to what is heard
    playing: boolean,
    painter: Painter
}

type ScrollerState =
{
    width: number;
    resolution: number;     // pixels of the screen for each pixel of the page
};

// the canvas is wider than what is visible, so that it can slide before it has to be drawn again
const widthRatio = 2.5;

// browsers do not draw canvases wider than this
const maxPixels = 16384;

// enough for the staff, ledger lines and, above them, chord names at zoom 1
const baseHeight = 220;

// Notes are played when they get here, in score units: right after the longest key signature
const playX = 140;
// or further left, if the screen is too narrow
const furthestPlay = 0.6;
// Positions are the ones of the middle of notes, but they are played as soon as their left end gets there
const halfNote = glyphWidth('noteheadBlack') / 2 * space;

// How long before its time a sound is given to the sound card, in seconds, besides the time it takes to be heard
const soundAhead = 0.1;

// Chords stay behind the notes. 1 is the loudness of a note
const bassLoudness = 0.35;
const chordLoudness = 0.22;
// If a frame takes longer than this the music waits, for example while the page is hidden
const longestFrame = 0.25;

export class Scroller extends React.Component<ScrollerProps, ScrollerState>
{
    mainDiv : React.RefObject<HTMLDivElement>;
    canvas : React.RefObject<HTMLCanvasElement>;
    clef = React.createRef<Clef>();

    constructor(props : any)
    {
        super(props);
        this.mainDiv = React.createRef();                
        this.canvas = React.createRef();
        this.lastTime = window.performance.now();
    }

    onResize = () =>
    {    
        if (this.mainDiv)     
        {
            let m = this.mainDiv.current;
            if (m)
            {            
                const width = m.clientWidth;
                const resolution = Math.min(window.devicePixelRatio || 1, maxPixels / (width * widthRatio));
                this.setState( {width, resolution});
                this.reset();
            }
        }
    }

    componentDidMount()
    {
        window.addEventListener("resize", this.onResize);
        this.onResize();
        this.animation = window.requestAnimationFrame(this.step);
        this.reset();
    }

    componentWillUnmount()
    {
        window.removeEventListener("resize", this.onResize);
        window.cancelAnimationFrame(this.animation);
        this.props.sound.stop();
    }

    componentDidUpdate( prevProps: ScrollerProps )
    {
        if (this.props.painter !== prevProps.painter)
        {
            // a new painter starts from the beginning
            this.scrollX = 0;
            this.time = null;
            this.silence();
            this.reset();
        }
        else if (this.props.zoom !== prevProps.zoom)
        {
            this.reset(prevProps.zoom);
        }
        if (prevProps.playing && !this.props.playing)
        {
            this.silence();
        }
        if (!prevProps.playing && this.props.playing)
        {
            this.wait = this.props.sound.latency();
        }
        // the others go on
        const { sound, metronome, playNotes, playChords } = this.props;
        if (prevProps.metronome && !metronome)
        {
            sound.stop(['metronome']);
        }
        if (prevProps.playNotes && !playNotes)
        {
            sound.stop(['notes']);
        }
        if (prevProps.playChords && !playChords)
        {
            sound.stop(['chords']);
        }
    }

    private lastTime : number;
    // of the music, in crotchets; null until there is some
    private time : number | null = null;
    // sounds have been given up to here
    private lastSound = -Infinity;
    // in seconds: when the music goes on, the score waits for the first sounds to be heard
    private wait = 0;
    private animation = 0;

    private leftMargin: number = 10;
    private rightMargin: number = 10;

    // relative scroll of the canvas
    private scrollX: number = 0;
    private rightmostDrawn: number = 0;
    private toReset = true;

    private paintBackground = (ctx: CanvasRenderingContext2D) : void =>
    {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.save();
        this.toScoreUnits(ctx);
        this.props.painter.paintBackground(ctx);
        ctx.restore();
    }

    private toScoreUnits = (ctx: CanvasRenderingContext2D) : void =>
    {
        ctx.fillStyle = ink;
        ctx.strokeStyle = ink;
        const scale = this.props.zoom * this.state.resolution;
        ctx.translate(0, ctx.canvas.height * staffPosition);
        ctx.scale(scale, scale);
    }

    // What was given but is not heard is given again when the music goes on
    private silence = () : void =>
    {
        this.props.sound.stop();
        this.lastSound = this.time === null ? -Infinity : this.time;
    }

    private playX = () : number =>
    {
        return Math.min(playX, this.state.width * furthestPlay / this.props.zoom);
    }

    // Moves the music on, and gives where the canvas has to be. It waits if the music is not ready.
    // now, elapsed: in seconds
    private advance = (now: number, elapsed: number) : number =>
    {
        const { painter, playing, bpm, sound, metronome, backbeats, playNotes, playChords, swing, voice, chordVoice, transpose, zoom } = this.props;
        const beatsPerSecond = bpm / 60;
        if (this.time === null)
        {
            this.time = painter.startAt(this.playX() + halfNote);
        }
        if (this.time === null)
        {
            return this.scrollX;
        }
        const passed = playing ? Math.min(elapsed, longestFrame) : 0;
        const wait = Math.max(0, this.wait - passed);
        const time = this.time + Math.max(0, passed - this.wait) * beatsPerSecond;
        const x = painter.positionAt(time);
        if (x === null)
        {
            return this.scrollX;
        }
        this.time = time;
        this.wait = wait;

        if (playing)
        {
            const until = time + Math.max(0, soundAhead + sound.latency() - wait) * beatsPerSecond;
            const secondsAt = (beats: number) => now + wait + (beats - time) / beatsPerSecond;
            if (metronome)
            {
                painter.beatsBetween(this.lastSound, until)
                    .filter(beat => !backbeats || beat.backbeat)
                    .forEach(beat => sound.click(secondsAt(beat.time), beat.accent && !backbeats));
            }
            if (playNotes)
            {
                painter.notesBetween(this.lastSound, until, swing, beatsPerSecond)
                    .forEach(note => sound.note(secondsAt(note.time), note.duration / beatsPerSecond, note.tone + transpose, note.loudness,
                        note.legato, 'notes', voice));
            }
            if (playChords)
            {
                painter.chordsBetween(this.lastSound, until, swing, transpose, beatsPerSecond).forEach(({ time, duration, tones }) => tones.forEach((tone, i) =>
                    sound.note(secondsAt(time), duration / beatsPerSecond, tone, i === 0 ? bassLoudness : chordLoudness, false, 'chords', chordVoice)));
            }
            this.lastSound = Math.max(this.lastSound, until);
        }
        return (this.playX() + halfNote - x) * zoom;
    }

    // The score area grows when zooming in, so that nothing is cut off
    private height = () : number =>
    {
        return Math.round(baseHeight * Math.max(1, this.props.zoom));
    }

    // scrolledZoom is the zoom at which the canvas has been scrolling until now
    reset = (scrolledZoom: number = this.props.zoom) : void =>
    {
        let offsetX = this.scrollX/scrolledZoom;
        this.scrollX = 0;

        let c = this.canvas.current;
        if ( c )
        {
            c.style.left = "0px";
            let ctx = c.getContext("2d");
                             
            if(this.props.painter && ctx)
            {
                this.paintBackground(ctx);
                this.rightmostDrawn = this.props.painter.applyOffset(offsetX, ctx);
                this.props.painter.unpaint(0);
                
                let rightWindow = this.state.width + this.rightMargin;
                this.paintInternal(ctx, (rightWindow  - this.scrollX)/ this.props.zoom);
            }
        }
    }


    private paintInternal = (ctx: CanvasRenderingContext2D, untilX: number)=>
    {
        ctx.save();
        this.toScoreUnits(ctx);
        while (this.rightmostDrawn < untilX)
        {
            const rightmost = this.props.painter.paint(ctx);
            if (rightmost === null)
            {
                // nothing is ready: try again at the next frame
                break;
            }
            this.rightmostDrawn = rightmost;
        }
        ctx.restore();
    }


    step  = ( time : number ) =>
    {
        this.animation = window.requestAnimationFrame(this.step);

        var elapsedtime = (time - this.lastTime)/1000.0;
        this.lastTime = time;
        
        let rightWindow = this.state.width + this.rightMargin;

        let zoom = this.props.zoom;
        //scroll the canvas, so there is no need to redraw the notes
        if (this.state && this.props.painter)
        {
            this.scrollX = this.advance(time/1000, elapsedtime);
        }

        // there is nothing on the left of the canvas
        if (this.toReset || this.scrollX > 0)
        {
            this.toReset = false;
            this.reset();
        }
        
        let c = this.canvas.current;
        if ( c )
        {
            c.style.left = this.scrollX + "px";
            
            //remove notes out of sight    
            //var lastSymbol = symbols.end;
            if(this.props.painter)
            {
                this.props.painter.unpaint((-this.leftMargin - this.scrollX)/zoom);        
                let ctx = c.getContext("2d");
                if (ctx)
                {
                    this.paintInternal(ctx, (rightWindow  - this.scrollX)/ zoom);
                }
            }
        }

        const clef = this.clef.current;
        if (clef && this.props.painter)
        {
            // the canvas has slid by this much, in score units
            const offset = this.scrollX / zoom;
            const { signature, nextX } = this.props.painter.signatureAt(signatureX - offset);
            clef.show(signature, nextX + offset);
        }

        if (this.scrollX < -rightWindow)
        {
            this.toReset = true;
        }
    }

    render()
    {
        //console.log(this.state);
        const height = this.height();
        const width = this.state ? this.state.width * widthRatio : 0;
        const resolution = this.state ? this.state.resolution : 1;
        return (
        <div ref={this.mainDiv} className="parentDiv" style={{height, backgroundColor: paper}}>
        {this.state && <canvas ref={this.canvas} className="scrollingDiv" style={{width, height}}
            width={Math.round(width * resolution)} height={Math.round(height * resolution)}/> }
        {this.state && (this.props.metronome || this.props.playNotes || this.props.playChords) && <div className="playMark" style={{left: this.playX() * this.props.zoom}}/>}
        <Clef ref={this.clef} clef={this.props.painter.clef} zoom={this.props.zoom} height={height}/>
        </div>
        );
    }
}

export default Scroller;