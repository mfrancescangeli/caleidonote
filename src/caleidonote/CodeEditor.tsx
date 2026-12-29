import * as React from 'react';
import Highlighted from './Highlighted';

type Props =
{
    label: string,
    text: string,
    isScript: boolean,
    error: string | null,
    hint: string,
    inputRef: React.RefObject<HTMLTextAreaElement>,
    onChange: (text: string) => void,
    onFocus: () => void,
    onKeyDown: (event: React.KeyboardEvent) => void
};

// A text box with colours. The text that one types is invisible, on top of the same text in colours,
// which also gives the box its height. Both need exactly the same font and spacing: see .code in App.css
const CodeEditor: React.FunctionComponent<Props> =
    ({ label, text, isScript, error, hint, inputRef, onChange, onFocus, onKeyDown }) =>
    <div className="codeEditor">
        <div className={error ? 'codeBox wrong' : 'codeBox'}>
            {/* an empty last line has no height of its own */}
            <pre className="code" aria-hidden="true"><Highlighted text={text} isScript={isScript}/>{'\n'}</pre>
            <textarea
                className="code"
                aria-label={label}
                aria-invalid={error !== null}
                aria-describedby="codeMessage"
                ref={inputRef}
                value={text}
                onChange={event => onChange(event.target.value)}
                onFocus={onFocus}
                onKeyDown={onKeyDown}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
            />
        </div>
        <p id="codeMessage" className={error ? 'wrong' : undefined} aria-live="polite">{error || hint}</p>
    </div>;

export default CodeEditor;
