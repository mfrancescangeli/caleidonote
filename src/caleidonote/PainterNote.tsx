import Painter from './Painter'
import Symbol from './PaintElements/Symbol';
import Signature from './PaintElements/Signature';
import Queue from './Queue';
import Generator from './Generator';
import Fetcher from './Fetcher';
import Timeline, { SoundingNote } from './Timeline';
import { phraseAfter, playJazz, Swing, swingRatio, swingTime } from './jazz';
import { Clef } from './clefs';
import { PlayedChord, SoundingChord, voicing } from './voicing';

// In crotchets. Notes can be tied without an end, but it is not worth looking further than this
const longestNote = 32;
// How long notes are kept after they start: if the music stops, the last ones can be asked for again
// They also tell how busy a phrase is
const kept = 4;
// The most that swing can move a note, and more
const latest = 0.5;
const longestChord = 8;
const tolerance = 0.001;

class PainterNote implements Painter
{
    clef: Clef;
    leftmost: number = 0;
    offset: number = 0;
    rightmost: number = 0;

    backgroundElements = new Array<Symbol>(10);
    elementList: Queue<Symbol> = new Queue<Symbol>(5000);
    lastElementDrawn: number = 0;
    // the last one that went out of sight
    private pastSignature = 0;

    fetcher = new Fetcher();
    private timeline = new Timeline();
    private notes: SoundingNote[] = [];
    private chords: SoundingChord[] = [];
    // where the second note of a pair falls, for the crotchets that are playing
    private ratios: { start: number, ratio: number }[] = [];
    private swing: Swing | null = null;

    constructor(generator: Generator)
    {
        this.clef = generator.clef;
        this.fetcher.setGenerator(generator);
        this.fetcher.getBackgroundSymbols().forEach(s=>this.addBackgroundSymbol(s));
    }

    //paint new elements and return how far the score is complete (in canvas X). That is where the
    //last element starts, not where it ends: a beam ends further than the notes still to come
    paint = (context: CanvasRenderingContext2D) : number | null =>
    {
        if ( this.lastElementDrawn === this.elementList.end) 
        {
            if ( !this.fetchSymbol() )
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

    // The beats needed can be further than what has been painted
    private withBeats = <T extends {}>(find: () => T | null) : T | null =>
    {
        let found = find();
        while (found === null && this.fetchSymbol())
        {
            found = find();
        }
        return found;
    }

    positionAt = (time: number) : number | null =>
    {
        return this.withBeats(() => this.timeline.positionAt(time));
    }

    startAt = (x: number) : number | null =>
    {
        return this.withBeats(() => this.timeline.startAt(x));
    }

    beatsBetween = (after: number, until: number) =>
    {
        // it can be further than what has been needed to move the score
        this.beatAt(until);
        return this.timeline.between(after, until);
    }

    private beatAt = (time: number) =>
    {
        return this.withBeats(() => this.timeline.beatAt(time));
    }

    // Where a time goes with swing. For what is about to sound it is decided only once: otherwise, while the speed
    // is changing, a note could move over the time that has been played already, and be heard twice or never
    private swingAt = (time: number, until: number, swing: Swing, beatsPerSecond: number) =>
    {
        // to know how busy the phrase is
        this.beatAt(time + phraseAfter);
        const ratioAt = (start: number, pair: number): number =>
        {
            const decided = this.ratios.find(one => Math.abs(one.start - start) < tolerance);
            if (decided)
            {
                return decided.ratio;
            }
            const ratio = swingRatio(swing, start, pair, this.notes, beatsPerSecond);
            if (start <= until)
            {
                this.ratios.push({ start, ratio });
            }
            return ratio;
        };
        return swingTime(time, ratioAt, this.beatAt, this.notes);
    }

    private forgetSwing = (after: number, swing: Swing) =>
    {
        this.ratios = swing === this.swing ? this.ratios.filter(({ start }) => start > after - kept) : [];
        this.swing = swing;
    }

    notesBetween = (after: number, until: number, swing: Swing, beatsPerSecond = 0) =>
    {
        this.forgetSwing(after, swing);
        while (this.notes.length > 0 && this.notes[0].time < after - kept)
        {
            this.notes.shift();
        }
        const found = this.notes.filter(({ time }) => time > after - latest && time <= until);
        found.forEach(note =>
        {
            while (note.open && note.duration < longestNote && this.fetchSymbol())
            {
                // the next note has made it longer, or will
            }
        });
        // to know which notes are in the beats where they start and end
        found.forEach(note => { this.beatAt(note.time); this.beatAt(note.time + note.duration); });
        return found.map(note => playJazz(note, this.notes, swing, time => this.swingAt(time, until, swing, beatsPerSecond)))
            .filter(({ time }) => time > after && time <= until);
    }

    chordsBetween = (after: number, until: number, swing: Swing, semitones: number = 0, beatsPerSecond = 0): PlayedChord[] =>
    {
        this.forgetSwing(after, swing);
        const from = after - latest;
        // the last one of them can still be heard
        while (this.chords.length > 1 && this.chords[1].time <= from)
        {
            this.chords.shift();
        }
        // to know when they end
        this.beatAt(until + longestChord);
        if (this.chords.length === 0)
        {
            return [];
        }
        const first = this.chords[0].time;
        const starts = this.chords.map(({ time }) => time)
            .concat(this.timeline.between(from, until + longestChord).filter(beat => beat.accent && beat.time > first).map(({ time }) => time))
            .sort((a, b) => a - b)
            // if two are at the same time, the second name is the one that counts
            .filter((time, i, all) => i === 0 || time > all[i - 1] + tolerance);
        const swung = (time: number) => this.swingAt(time, until, swing, beatsPerSecond).time;
        return starts
            .map((start, i) =>
            {
                const chord = this.chords.filter(({ time }) => time < start + tolerance).pop() as SoundingChord;
                const end = Math.min(start + longestChord, i + 1 < starts.length ? starts[i + 1] : Infinity);
                return { start, end, chord };
            })
            .filter(({ start }) => start > from && start <= until)
            .map(({ start, end, chord }) =>
            {
                const time = swung(start);
                return { time, duration: swung(end) - time, tones: voicing({ ...chord, root: chord.root + semitones }) };
            })
            .filter(({ time }) => time > after && time <= until);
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
        this.timeline.applyOffset(offset);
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

    // false if there is nothing for now
    fetchSymbol = () : boolean =>
    {
        let symbol = this.fetcher.fetchSymbol();
        this.timeline.add(this.fetcher.takeBeats());
        this.notes.push(...this.fetcher.takeNotes());
        this.chords.push(...this.fetcher.takeChords());
        if (symbol)
        {
            this.elementList.pushBack(symbol);
            let symbolLeft = symbol.centerX+symbol.bb.left();
            if ( this.rightmost < symbolLeft )
            {
                this.rightmost = symbolLeft;
            }
        }
        return symbol !== undefined;
    }
}

export default PainterNote;