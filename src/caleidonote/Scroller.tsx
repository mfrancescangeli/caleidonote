import * as React from 'react';
import './App.css'
import Painter from './Painter'
import Sound from './Sound'
import { Swing } from './jazz'
import { Voice } from './voices'
import { ink, marks, paper } from './theme'
import Judge, { Verdict } from './Judge'
import { Round } from './Timeline'
import Clef, { signatureX, space, staffPosition } from './Clef'
import { glyphWidth } from './PaintElements/DrawUtils'

// count: what is left of the count-in, or 0. bar: the one that is playing, from 1
export type RoundStatus = { count: number, bar: number, isOver: boolean };

type ScrollerProps =
{
    // how many bars to play after a count-in, when the painter changes, or null to go on without an end
    bars: number | null,
    onRound: (status: RoundStatus) => void,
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
    hideNotes: boolean,     // until they have been played
    judge: Judge | null,    // if what is played has to be compared with the score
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
// If they are marked, there has to be some room to see how the last ones went
const playInWidth = 0.45;
// How long before their time notes are given to the judge, in seconds: some are played early
const judgeAhead = 0.5;
// Before a count-in, in seconds: the sound needs some time to start
const beforeCount = 0.7;
// After the last note of a round, in seconds: the longest that it waits to know how it went
const afterRound = 1.5;
// The score stops this much after the end of a round, in crotchets
const roundTail = 0.25;
// If the music is not enough for a round, it is known after this long, in seconds
const longestWait = 2;
// From the first note after a bar line back to the line, in score units
const fromBarLine = 27;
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
    // the same size, and always in the same place, but only with the notes
    notesCanvas = React.createRef<HTMLCanvasElement>();
    clef = React.createRef<Clef>();
    private countdown = React.createRef<HTMLDivElement>();
    private roundEnd = React.createRef<HTMLDivElement>();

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
            this.lastExpected = -Infinity;
            this.round = null;
            this.roundStatus = null;
            this.roundAsked = null;
            this.roundEnded = null;
            this.props.judge && this.props.judge.reset(this.props.bars !== null);
            this.reset();
        }
        else if (this.props.zoom !== prevProps.zoom)
        {
            this.reset(prevProps.zoom);
        }
        if (this.props.bars === null && prevProps.bars !== null)
        {
            this.round = null;
            if (this.props.judge)
            {
                this.props.judge.isRound = false;
            }
        }
        if (this.props.judge !== prevProps.judge)
        {
            this.expectFromHere();
            this.props.judge && this.props.judge.reset(this.round !== null);
        }
        if (prevProps.playing && !this.props.playing)
        {
            this.silence();
            this.expectFromHere();
            this.props.judge && this.props.judge.pause(window.performance.now() / 1000);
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
    private round: Round | null = null;
    // in seconds: when a round was asked for, and when its last bar ended
    private roundAsked: number | null = null;
    private roundEnded: number | null = null;
    private roundStatus: RoundStatus | null = null;
    // notes have been given to the judge up to here
    private lastExpected = -Infinity;
    // in seconds: when the music goes on, the score waits for the first sounds to be heard
    private wait = 0;
    private animation = 0;

    private leftMargin: number = 10;
    private rightMargin: number = 10;

    // relative scroll of the canvas
    private scrollX: number = 0;
    private rightmostDrawn: number = 0;
    private toReset = true;

    private contexts = () : [CanvasRenderingContext2D, CanvasRenderingContext2D] | null =>
    {
        const [ctx, notesCtx] = [this.canvas, this.notesCanvas].map(({ current }) => current && current.getContext("2d"));
        return ctx && notesCtx ? [ctx, notesCtx] : null;
    }

    private slideTo = (x: number) : void =>
    {
        [this.canvas, this.notesCanvas].forEach(({ current }) =>
        {
            if (current)
            {
                current.style.left = x + "px";
            }
        });
    }

    private paintBackground = ([ctx, notesCtx]: CanvasRenderingContext2D[]) : void =>
    {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        notesCtx.clearRect(0, 0, notesCtx.canvas.width, notesCtx.canvas.height);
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

    private expectFromHere = () : void =>
    {
        this.lastExpected = this.time === null ? -Infinity : this.time;
    }

    private playX = () : number =>
    {
        const width = this.state.width / this.props.zoom;
        return Math.min(this.props.judge ? Math.max(playX, width * playInWidth) : playX, width * furthestPlay);
    }

    // Moves the music on, and gives where the canvas has to be. It waits if the music is not ready.
    // now, elapsed: in seconds
    private advance = (now: number, elapsed: number) : number =>
    {
        const { painter, playing, bpm, sound, metronome, backbeats, playNotes, playChords, swing, voice, chordVoice, transpose, zoom, judge, bars } = this.props;
        const beatsPerSecond = bpm / 60;
        if (this.time === null)
        {
            if (bars === null)
            {
                this.time = painter.startAt(this.playX() + halfNote);
            }
            else
            {
                const round = this.round = this.findRound(bars, now);
                this.time = round && round.bars[0] - round.count * round.beat - beforeCount * beatsPerSecond;
                this.lastSound = this.lastExpected = this.time === null ? -Infinity : this.time;
            }
        }
        if (this.time === null)
        {
            return this.scrollX;
        }
        if (judge)
        {
            judge.decide(now).forEach(this.showVerdict);
        }
        const passed = playing ? Math.min(elapsed, longestFrame) : 0;
        const wait = Math.max(0, this.wait - passed);
        const roundStop = this.round ? this.round.bars[this.round.bars.length - 1] + roundTail : Infinity;
        const time = Math.min(roundStop, this.time + Math.max(0, passed - this.wait) * beatsPerSecond);
        const x = painter.positionAt(time);
        if (x === null)
        {
            return this.scrollX;
        }
        this.time = time;
        this.wait = wait;

        if (playing)
        {
            const { round } = this;
            // nothing is heard or expected after the end of a round
            const end = round ? round.bars[round.bars.length - 1] - 0.01 : Infinity;
            const until = Math.min(end, time + Math.max(0, soundAhead + sound.latency() - wait) * beatsPerSecond);
            const click = judge ? sound.tick : sound.click;
            const secondsAt = (beats: number) => now + wait + (beats - time) / beatsPerSecond;
            if (round)
            {
                for (let i = 0; i < round.count; ++i)
                {
                    const at = round.bars[0] - (round.count - i) * round.beat;
                    if (at > this.lastSound && at <= until)
                    {
                        click(secondsAt(at), i === 0);
                    }
                }
            }
            if (metronome)
            {
                painter.beatsBetween(this.lastSound, until)
                    .filter(beat => !backbeats || beat.backbeat)
                    .forEach(beat => click(secondsAt(beat.time), beat.accent && !backbeats));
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
            if (judge)
            {
                const ahead = Math.min(end, time + judgeAhead * beatsPerSecond);
                painter.expectedBetween(this.lastExpected, ahead, swing, beatsPerSecond).forEach(note => judge.expect(
                    { ...note, at: secondsAt(note.time), length: note.duration / beatsPerSecond, tone: note.tone + transpose, transpose }));
                this.lastExpected = Math.max(this.lastExpected, ahead);
            }
            this.followRound(time, now);
        }
        return (this.playX() + halfNote - x) * zoom;
    }

    // Some music ends before that many bars: then all of the ones that there are
    private findRound = (bars: number, now: number) : Round | null =>
    {
        if (this.roundAsked === null)
        {
            this.roundAsked = now;
        }
        let round = this.props.painter.round(bars);
        for (let fewer = bars - 1; !round && fewer > 0 && now - this.roundAsked > longestWait; --fewer)
        {
            round = this.props.painter.round(fewer);
        }
        return round;
    }

    private followRound = (time: number, now: number) : void =>
    {
        const { round, roundStatus } = this;
        if (!round || (roundStatus && roundStatus.isOver))
        {
            return;
        }
        const { judge, onRound } = this.props;
        const last = round.bars.length - 1;
        if (this.roundEnded === null && time >= round.bars[last])
        {
            this.roundEnded = now;
        }
        const left = Math.ceil((round.bars[0] - time) / round.beat - 0.001);
        const status = {
            count: Math.max(0, Math.min(round.count, left)),
            bar: Math.min(last, round.bars.filter(start => start <= time).length),
            isOver: this.roundEnded !== null && (!judge || !judge.isWaiting() || now > this.roundEnded + afterRound)
        };
        if (!roundStatus || status.count !== roundStatus.count || status.bar !== roundStatus.bar || status.isOver)
        {
            this.roundStatus = status;
            onRound(status);
        }
    }

    // What is on top of the score, and moves with it
    private showRound = () : void =>
    {
        const { round, roundStatus } = this;
        const { current: countdown } = this.countdown;
        if (countdown)
        {
            const text = round && roundStatus && roundStatus.count > 0 ? String(roundStatus.count) : '';
            if (countdown.textContent !== text)
            {
                countdown.textContent = text;
            }
        }
        const { current: cover } = this.roundEnd;
        if (cover)
        {
            const x = round && this.props.painter.xFrom(round.bars[round.bars.length - 1]);
            cover.style.display = x === null ? 'none' : 'block';
            if (x !== null)
            {
                cover.style.left = `${(x - fromBarLine) * this.props.zoom + this.scrollX}px`;
            }
        }
    }

    private showVerdict = ({ note, result, played }: Verdict) : void =>
    {
        if (result === 'unsure')
        {
            this.props.painter.mark(note.symbols, { colour: ink, text: '?' });
        }
        else if (result !== 'skipped')
        {
            this.props.painter.mark(note.symbols, { colour: marks[result], text: played || '' });
        }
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

        const contexts = this.contexts();
        if (contexts)
        {
            this.slideTo(0);
            if (this.props.painter)
            {
                this.paintBackground(contexts);
                this.rightmostDrawn = this.props.painter.applyOffset(offsetX, contexts[0]);
                this.props.painter.unpaint(0);
                
                let rightWindow = this.state.width + this.rightMargin;
                this.paintInternal(contexts, (rightWindow  - this.scrollX)/ this.props.zoom);
            }
        }
    }


    private paintInternal = ([ctx, notesCtx]: CanvasRenderingContext2D[], untilX: number)=>
    {
        [ctx, notesCtx].forEach(one =>
        {
            one.save();
            this.toScoreUnits(one);
        });
        while (this.rightmostDrawn < untilX)
        {
            const rightmost = this.props.painter.paint(ctx, notesCtx);
            if (rightmost === null)
            {
                // nothing is ready: try again at the next frame
                break;
            }
            this.rightmostDrawn = rightmost;
        }
        this.props.painter.paintMarks(notesCtx);
        ctx.restore();
        notesCtx.restore();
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
        
        const contexts = this.contexts();
        if (contexts)
        {
            this.slideTo(this.scrollX);
            
            //remove notes out of sight    
            //var lastSymbol = symbols.end;
            if(this.props.painter)
            {
                this.props.painter.unpaint((-this.leftMargin - this.scrollX)/zoom);        
                this.paintInternal(contexts, (rightWindow  - this.scrollX)/ zoom);
            }
        }

        this.showRound();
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
        const { hideNotes, metronome, playNotes, playChords, zoom } = this.props;
        const canvas = (ref: React.RefObject<HTMLCanvasElement>) =>
            <canvas ref={ref} className="scrollingDiv" style={{width, height}}
                width={Math.round(width * resolution)} height={Math.round(height * resolution)}/>;
        return (
        <div ref={this.mainDiv} className="parentDiv" style={{height, backgroundColor: paper}}>
        {this.state && canvas(this.canvas)}
        {/* it ends at the mark if they are hidden, so that notes come out of there */}
        {this.state && <div className="notesWindow" style={{width: hideNotes ? this.playX() * zoom : '100%'}}>{canvas(this.notesCanvas)}</div>}
        {this.state && (hideNotes || this.props.judge || metronome || playNotes || playChords) && <div className="playMark" style={{left: this.playX() * zoom}}/>}
        {/* what comes after a round is not part of it */}
        <div ref={this.roundEnd} className="roundEnd" style={{display: 'none'}}/>
        <div ref={this.countdown} className="countdown" role="timer" style={{width: this.state ? this.playX() * zoom : 0}}/>
        <Clef ref={this.clef} clef={this.props.painter.clef} zoom={this.props.zoom} height={height}/>
        </div>
        );
    }
}

export default Scroller;