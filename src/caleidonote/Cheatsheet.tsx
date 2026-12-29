import * as React from 'react';
import { Section } from './syntaxExamples';
import { Snippet } from './insertSnippet';
import Highlighted from './Highlighted';

type Props = { sections: Section[], isScript: boolean, onPick: (snippet: Snippet) => void };

// The notation at a glance. Every example is a button that puts it in the box.
const Cheatsheet: React.FunctionComponent<Props> = ({ sections, isScript, onPick }) =>
    <section id="cheatsheet" className="cheatsheet" aria-label="Syntax">
        <p>Click an example to put it in the box. Ctrl+Z (⌘Z on a Mac) takes it back.</p>
        <div className="cheatsheetSections">
        {sections.map(({ title, entries }) =>
            <div key={title} className="cheatsheetSection">
                <h4>{title}</h4>
                {entries.map(({ snippets, about }, i) =>
                    <div key={i} className="cheatsheetEntry">
                        {snippets.map(({ kind, text, label }) =>
                            <button
                                key={text}
                                type="button"
                                className={label ? undefined : 'code'}
                                title={kind === 'pattern' ? 'Replaces everything in the box' : undefined}
                                onClick={() => onPick({ kind, text })}
                            >
                                {label || <Highlighted text={text} isScript={isScript}/>}
                            </button>
                        )}
                        <span>{about}</span>
                    </div>
                )}
            </div>
        )}
        </div>
    </section>;

export default Cheatsheet;
