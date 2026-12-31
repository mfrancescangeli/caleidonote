import { Beat } from './Timeline'
import { PlayedNote, Swing } from './jazz'
import { PlayedChord } from './voicing'
import { Clef } from './clefs'
import { Round, SoundingNote } from './Timeline'
import Note, { Mark } from './PaintElements/Note'


interface Painter {
    clef: Clef;

    // notes, and what belongs to them, go in a drawing of their own, so that they can be hidden.
    //paint new elements and return the rightmost coordinate (in canvas X), or null if there is nothing to paint yet
    paint(context: CanvasRenderingContext2D, notesContext: CanvasRenderingContext2D): number | null;

    //this notifies that the canvas is going out of sight (in canvas X)
    unpaint(upToX: number): void;

    // what goes out of sight is not forgotten, to be able to go back to it
    keepsAll: boolean;

    // where the music starts, or the part of it that has not been forgotten (in canvas X), or null if there is none
    firstX(): number | null;

    // apply new offset to the graphics stuff and return the new rightmost coordinate (in canvas X)
    applyOffset(offset: number, context: CanvasRenderingContext2D): number;

    // the key signature valid at x, and where the next one starts, or Infinity (in canvas X)
    signatureAt(x: number): { signature: number, nextX: number };

    // where the music is at some time, in crotchets (in canvas X), or null if it is not ready yet
    positionAt(time: number): number | null;

    // the time to start from for the music to be at x, or null if it is not ready yet
    startAt(x: number): number | null;

    // the first bars of the music, or null if they are not ready yet. Only before the music starts
    round(bars: number): Round | null;

    // where the first beat from this time is, or null if it is not ready yet
    xFrom(time: number): number | null;

    beatsBetween(after: number, until: number): Beat[];

    // the notes that are heard from this time, with all of their length. With swing they can be later than
    // they are written, and are a little different every time. The faster they are, the less they swing:
    // without beatsPerSecond they are slow
    notesBetween(after: number, until: number, swing: Swing, beatsPerSecond?: number): PlayedNote[];

    // the same for chords. They last until the next one, and are played again in every bar
    // semitones: moves them, but keeps them low
    chordsBetween(after: number, until: number, swing: Swing, semitones?: number, beatsPerSecond?: number): PlayedChord[];

    // the notes to be played, when they should be with swing, and the chord they are on
    expectedBetween(after: number, until: number, swing: Swing, beatsPerSecond: number): (SoundingNote & { chord: string })[];

    // shows how a note was played, the next time that marks are painted
    mark(notes: Note[], mark: Mark): void;

    // the same, with what was played instead of a note. tone: of the note, as it is written.
    // distance: from there to what was played, in semitones. written: the colour of the note
    markWrong(notes: Note[], played: { tone: number, distance: number, name: string, colour: string, written: string }): void;
    paintMarks(notesContext: CanvasRenderingContext2D): void;

    // paint background
    paintBackground(context: CanvasRenderingContext2D): void;
}

export default Painter;