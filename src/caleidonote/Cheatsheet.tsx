import * as React from 'react';
import { cheatsheet } from './syntaxExamples';
import { Snippet } from './insertSnippet';

type Props = { onPick: (snippet: Snippet) => void };

// The notation at a glance. Every example is a button that puts it in the pattern box.
const Cheatsheet: React.FunctionComponent<Props> = ({ onPick }) =>
    <section id="cheatsheet" className="cheatsheet" aria-label="Syntax">
        <p>Click an example to put it in the pattern. Ctrl+Z (⌘Z on a Mac) takes it back.</p>
        {cheatsheet.map(({ title, entries }) =>
            <div key={title}>
                <h4>{title}</h4>
                {entries.map(({ snippets, about }, i) =>
                    <div key={i} className="cheatsheetEntry">
                        {snippets.map(({ kind, text, label }) =>
                            <button
                                key={text}
                                type="button"
                                className={label ? undefined : 'code'}
                                title={kind === 'pattern' ? 'Replaces the whole pattern' : undefined}
                                onClick={() => onPick({ kind, text })}
                            >
                                {label || text}
                            </button>
                        )}
                        <span>{about}</span>
                    </div>
                )}
            </div>
        )}
    </section>;

export default Cheatsheet;
