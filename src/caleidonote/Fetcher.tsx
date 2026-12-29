import Generator from "./Generator"
import Symbol from "./PaintElements/Symbol"
import Queue from "./Queue";
import { Beat, SoundingNote } from "./Timeline"
import { SoundingChord } from "./voicing"

export class Fetcher 
{
    private m_generator : Generator | null = null;
    private m_buffer = new Queue<Symbol>(256);

    setGenerator = (generator: Generator)=>
    {
        this.m_generator = generator;
        this.fetchToBuffer();
    }

    getBackgroundSymbols = () : Symbol[] =>
    {
        if ( this.m_generator )
        {
            return this.m_generator.getBackgroundSymbols();
        }
        else
        {
            return [];
        }
    }
    
    takeBeats = () : Beat[] =>
    {
        return this.m_generator ? this.m_generator.takeBeats() : [];
    }

    takeNotes = () : SoundingNote[] =>
    {
        return this.m_generator ? this.m_generator.takeNotes() : [];
    }

    takeChords = () : SoundingChord[] =>
    {
        return this.m_generator ? this.m_generator.takeChords() : [];
    }

    fetchSymbol = () : Symbol | undefined =>
    {
        if (this.m_buffer.size() <= 1)
        {
            // make sure that we retrieve a whole chain of linked symbols after the one we have already
            do{
            } while(this.fetchToBuffer());
        }

        if (!this.m_buffer.isEmpty())
        {
            let toReturn = this.m_buffer.front();
            this.m_buffer.popFront();
            return toReturn;
        }
        else
        {
            return undefined;
        }
    }

    private fetchToBuffer = () : boolean =>{
        if ( !this.m_generator )
        {
            return false;
        }
        let next = this.m_generator.fetchSymbol();
        if (next)
        {
            this.m_buffer.pushBack(next.s);
            return next.linkedToPrevious;
        }
        else
        {
            // it may have something later
            return false;
        }
    }

    applyOffset = (offset: number) : void=>
    {
        if ( this.m_generator )
        {
            this.m_generator.applyOffset(offset);
            this.m_buffer.forEach((s: Symbol)=>
            {
                s.centerX += offset;
            });
        } 
    }
}

export default Fetcher;