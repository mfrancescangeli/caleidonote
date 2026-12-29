import * as React from 'react';
import './App.css'
import Painter from './Painter'
import { ink, paper } from './theme'
import Clef, { signatureX, staffPosition } from './Clef'

type ScrollerProps =
{
    zoom: number,
    speed: number,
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
    }

    componentDidUpdate( prevProps: ScrollerProps )
    {
        if (this.props.painter !== prevProps.painter)
        {
            // a new painter starts from the beginning
            this.scrollX = 0;
            this.reset();
        }
        else if (this.props.zoom !== prevProps.zoom)
        {
            this.reset(prevProps.zoom);
        }
    }

    private lastTime : number;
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
        var scrollamount = this.props.playing ? this.props.speed * elapsedtime : 0;
        
        let rightWindow = this.state.width + this.rightMargin;
       
        let zoom = this.props.zoom;
        //scroll the canvas, so there is no need to redraw the notes
        this.scrollX -= scrollamount * zoom;

        if (this.toReset )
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
        <Clef ref={this.clef} zoom={this.props.zoom} height={height}/>
        </div>
        );
    }
}

export default Scroller;