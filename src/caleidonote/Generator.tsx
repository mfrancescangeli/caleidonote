import Symbol from "./PaintElements/Symbol"

export interface Generator
{
    fetchSymbol:()=>{s: Symbol, linkedToPrevious: boolean} | undefined;
    getBackgroundSymbols:()=>Symbol[];
    applyOffset:(offset: number)=>void;
}

export default Generator;