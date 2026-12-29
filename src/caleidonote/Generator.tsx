import Symbol from "./PaintElements/Symbol"

export interface Generator
{
    // undefined if there is nothing for now
    fetchSymbol:()=>{s: Symbol, linkedToPrevious: boolean} | undefined;
    getBackgroundSymbols:()=>Symbol[];
    applyOffset:(offset: number)=>void;
}

export default Generator;