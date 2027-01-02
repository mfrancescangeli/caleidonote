import * as React from 'react';
import { cheatsheet, codeCheatsheet, Section } from './syntaxExamples';
import { playsAlone, Snippet } from './insertSnippet';
import Highlighted from './Highlighted';

// isCode: the text has some, so that is what is looked up first
type Props = { isCode: boolean, onPick: (snippet: Snippet) => void };

// The notation at a glance. Every example is a button that puts it in the box.
const Cheatsheet: React.FunctionComponent<Props> = ({ isCode, onPick }) =>
{
    const panel = React.useRef<HTMLElement>(null);
    const goTo = (part: string) =>
    {
        const heading = panel.current!.querySelector<HTMLElement>(`[data-part="${part}"]`)!;
        // only the panel, and not the page
        panel.current!.scrollTop += heading.getBoundingClientRect().top - panel.current!.getBoundingClientRect().top;
        heading.focus({ preventScroll: true });
    };
    const renderSection = ({ title, entries }: Section) =>
        <div key={title} className="cheatsheetSection">
            <h4>{title}</h4>
            {entries.map(({ snippets, about }, i) =>
                <div key={i} className="cheatsheetEntry">
                    {snippets.map(({ kind, text, label }) =>
                    {
                        const isPart = kind === 'code' && !isCode && !playsAlone(text);
                        return <button
                            key={text}
                            type="button"
                            className={label ? undefined : 'code'}
                            disabled={isPart}
                            title={isPart ? 'A part of other code: start with a line that plays something' : kind === 'pattern' ? 'Replaces everything in the box' : undefined}
                            onClick={() => onPick({ kind, text })}
                        >
                            {label || <Highlighted text={text} isCode={kind === 'code'}/>}
                        </button>;
                    })}
                    <span>{about}</span>
                </div>
            )}
        </div>;
    const music = <React.Fragment key="music">
        <h3 data-part="music" tabIndex={-1}>Music</h3>
        <div className="cheatsheetSections">{cheatsheet.map(renderSection)}</div>
    </React.Fragment>;
    const code = <React.Fragment key="code">
        <h3 data-part="code" tabIndex={-1}>Code</h3>
        <p>Code can change how your music is played each time: other rhythms, a random order, new melodies on its chords.
            It is JavaScript, and goes below the music, after a line with <code>---</code>.
            {!isCode && ' Click a line that plays something to start: it brings the --- with it. The fainter ones are parts to use inside it.'}</p>
        <div className="cheatsheetSections">{codeCheatsheet.map(renderSection)}</div>
    </React.Fragment>;
    return (
        <section id="cheatsheet" className="cheatsheet" aria-label="Syntax" ref={panel}>
            <p>Click an example to put it in the box. Ctrl+Z (⌘Z on a Mac) takes it back.
                <span className="cheatsheetParts">Go to
                    <button type="button" onClick={() => goTo('music')}>Music</button>
                    <button type="button" onClick={() => goTo('code')}>Code</button></span></p>
            {isCode ? [code, music] : [music, code]}
        </section>
    );
};

export default Cheatsheet;
