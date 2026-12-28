import * as React from 'react';
import './App.css'
import Painter from './Painter'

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
};

// enough for the staff, ledger lines and chord names at zoom 1
const baseHeight = 200;

export class Scroller extends React.Component<ScrollerProps, ScrollerState>
{
    mainDiv : React.RefObject<HTMLDivElement>;
    canvas : React.RefObject<HTMLCanvasElement>;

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
                this.setState( {width: m.clientWidth});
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
        ctx.clearRect(0,0,this.state.width*2.5, this.height());
        ctx.save();
        ctx.translate(0,this.height()/2);
        ctx.scale(this.props.zoom, this.props.zoom);
        this.props.painter.paintBackground(ctx);
        ctx.restore();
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
        ctx.translate(0,this.height()/2);
        ctx.scale(this.props.zoom, this.props.zoom);
        while (this.rightmostDrawn < untilX)
        {
            this.rightmostDrawn = this.props.painter.paint(ctx);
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

        if (this.scrollX < -rightWindow)
        {
            this.toReset = true;
        }
    }

    render()
    {
        //console.log(this.state);
        return (
        <div ref={this.mainDiv} className="parentDiv" style={{height: this.height()}}>
        {this.state && <canvas ref={this.canvas} className="scrollingDiv" width={this.state.width*2.5} height={this.height()}/> }
        </div>
        );
    }
}

export default Scroller;