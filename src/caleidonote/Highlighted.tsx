import * as React from 'react';
import { highlightPattern, highlightScript } from './highlight';

type Props = { text: string, isScript: boolean };

// A pattern or a script in colours
const Highlighted: React.FunctionComponent<Props> = ({ text, isScript }) =>
    <>
        {(isScript ? highlightScript : highlightPattern)(text).map((token, i) =>
            token.kind === 'plain' ? token.text : <span key={i} className={`token-${token.kind}`}>{token.text}</span>)}
    </>;

export default Highlighted;
