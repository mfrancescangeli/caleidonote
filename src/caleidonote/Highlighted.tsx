import * as React from 'react';
import { highlightPiece, highlightScript } from './highlight';

type Props = { text: string, isCode?: boolean };

// isCode: it is only code, and not a whole text
const Highlighted: React.FunctionComponent<Props> = ({ text, isCode }) =>
    <>
        {(isCode ? highlightScript : highlightPiece)(text).map((token, i) =>
            token.kind === 'plain' ? token.text : <span key={i} className={`token-${token.kind}`}>{token.text}</span>)}
    </>;

export default Highlighted;
