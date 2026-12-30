import Symbol from "./PaintElements/Symbol"
import { Beat, SoundingNote } from "./Timeline"
import { SoundingChord } from "./voicing"
import { Clef } from "./clefs"

export interface Generator
{
    clef: Clef;
    // undefined if there is nothing for now
    fetchSymbol:()=>{s: Symbol, linkedToPrevious: boolean} | undefined;
    // the beats of what has been laid out since the last call. They can be ahead of the symbols
    takeBeats:()=>Beat[];
    // the same for the notes to be heard. An open one is changed later, when the next one is laid out
    takeNotes:()=>SoundingNote[];
    takeChords:()=>SoundingChord[];
    getBackgroundSymbols:()=>Symbol[];
    applyOffset:(offset: number)=>void;
}

export default Generator;