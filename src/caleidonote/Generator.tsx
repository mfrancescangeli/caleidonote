import Symbol from "./PaintElements/Symbol"
import { Beat } from "./Timeline"

export interface Generator
{
    // undefined if there is nothing for now
    fetchSymbol:()=>{s: Symbol, linkedToPrevious: boolean} | undefined;
    // the beats of what has been laid out since the last call. They can be ahead of the symbols
    takeBeats:()=>Beat[];
    getBackgroundSymbols:()=>Symbol[];
    applyOffset:(offset: number)=>void;
}

export default Generator;