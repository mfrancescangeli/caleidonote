import Painter from './Painter'
import Symbol from './PaintElements/Symbol';
import Signature from './PaintElements/Signature';
import Queue from './Queue';
import Generator from './Generator';
import Fetcher from './Fetcher';

class PainterNote implements Painter
{
    leftmost: number = 0;
    offset: number = 0;
    rightmost: number = 0;

    backgroundElements = new Array<Symbol>(10);
    elementList: Queue<Symbol> = new Queue<Symbol>(5000);
    lastElementDrawn: number = 0;
    // the last one that went out of sight
    private pastSignature = 0;

    fetcher = new Fetcher();

    constructor(generator: Generator)
    {
        this.fetcher.setGenerator(generator);
        this.fetcher.getBackgroundSymbols().forEach(s=>this.addBackgroundSymbol(s));
    }

    //paint new elements and return how far the score is complete (in canvas X). That is where the
    //last element starts, not where it ends: a beam ends further than the notes still to come
    paint = (context: CanvasRenderingContext2D) : number | null =>
    {
        if ( this.lastElementDrawn === this.elementList.end) 
        {
            this.fetchSymbol();
            if ( this.lastElementDrawn === this.elementList.end )
            {
                return null;
            }
        }
        this.elementList.forRange(this.lastElementDrawn, this.elementList.end, (s: Symbol)=>
        {   
            s.draw(context);
        });
        this.lastElementDrawn = this.elementList.end;
        return this.rightmost;
    }

    //this notifies that the canvas is going out of sight (in canvas X)
    unpaint = ( upToX: number ) : void =>
    {
        while( !this.elementList.isEmpty())
        {
            let f = this.elementList.front();
            if (f && f.centerX+f.bb.right() < upToX)
            {
                if (f instanceof Signature)
                {
                    this.pastSignature = f.signature;
                }
                this.elementList.popFront();
            }
            else
            {
                break;
            }
        }        
    }

    signatureAt = (x: number): { signature: number, nextX: number } =>
    {
        let signature = this.pastSignature;
        let nextX = Infinity;
        this.elementList.forEach(s =>
        {
            if (s instanceof Signature && nextX === Infinity)
            {
                if (s.centerX <= x)
                {
                    signature = s.signature;
                }
                else
                {
                    nextX = s.centerX;
                }
            }
        });
        return { signature, nextX };
    }

    // apply new offset to the graphics stuff and return the new rightmost coordinate (in canvas X)
    applyOffset = (offset: number, context: CanvasRenderingContext2D) : number =>
    {
        this.leftmost += offset;
        this.rightmost += offset;
        this.elementList.forRange(this.elementList.begin, this.elementList.end, (s: Symbol)=>
        {
            s.centerX += offset;
        });
        
        this.lastElementDrawn = this.elementList.begin;
        this.fetcher.applyOffset(offset);
        return this.leftmost;
    }

    addBackgroundSymbol = (symbol: Symbol) : void =>
    {
        this.backgroundElements.push(symbol);
    }

    paintBackground = (context: CanvasRenderingContext2D) =>
    {
        this.backgroundElements.forEach( e=>{ e.draw(context)});
    }

    fetchSymbol = () : number =>
    {
        let symbol = this.fetcher.fetchSymbol();
        if (symbol)
        {
            this.elementList.pushBack(symbol);
            let symbolLeft = symbol.centerX+symbol.bb.left();
            if ( this.rightmost < symbolLeft )
            {
                this.rightmost = symbolLeft;
            }
        }
        return this.rightmost;
    }
}

export default PainterNote;