import * as React from 'react';
import { Button } from '@material-ui/core';
import { Library } from './library';
import { merge, Received, Shared } from './share';
import { hasCode } from './piece';

type Props =
{
    library: Library,
    shared: Shared | null,      // null if it could not be read
    error: string | null,
    onAdd: () => void,
    onClose: () => void
};

// What somebody else has sent, before it is added. None of it is played or run here
class ImportDialog extends React.Component<Props>
{
    private dialog = React.createRef<HTMLDivElement>();

    componentDidMount()
    {
        this.dialog.current!.focus();
    }

    private onKeyDown = (event: React.KeyboardEvent) =>
    {
        if (event.key === 'Escape')
        {
            this.props.onClose();
        }
    }

    private renderExercise = ({ id, name, text, isNew, wanted }: Received, i: number) =>
    {
        const about = [hasCode(text) ? 'has code' : '', isNew ? '' : 'you have it', wanted ? `you have another “${wanted}”` : ''].filter(part => part).join(', ');
        return <li key={`${id} ${i}`}>
            <details>
                <summary>{name}{about && <small>{about}</small>}</summary>
                <pre>{text}</pre>
            </details>
        </li>;
    }

    private renderShared = (shared: Shared) =>
    {
        const { received, groups } = merge(this.props.library, shared);
        const grouped = shared.groups.reduce((all, { exercises }) => all.concat(exercises), [] as number[]);
        const loose = received.filter((_, i) => !grouped.includes(i));
        const added = received.filter(({ isNew }) => isNew);
        const withCode = added.filter(({ text }) => hasCode(text)).length;
        const hasNews = added.length > 0 || groups.some(({ isNew }) => isNew);
        return <>
            <h3>{hasNews ? 'Add to your library?' : 'You already have all of this'}</h3>
            {groups.map(({ id, name, isNew }, i) => <React.Fragment key={`${id} ${i}`}>
                <h4>{name}{!isNew && ' (you have it)'}</h4>
                <ol>{shared.groups[i].exercises.map(at => this.renderExercise(received[at], at))}</ol>
            </React.Fragment>)}
            {loose.length > 0 && <><h4>Not in a group</h4><ul>{loose.map(this.renderExercise)}</ul></>}
            {hasNews && <p>Nothing that you have will change.</p>}
            {withCode > 0 && <p className="codeWarning" role="note"><b>{withCode === 1 ? '1 of these has code' : `${withCode} of these have code`}</b> written
                by somebody else. It runs when you open the exercise, apart from your library and files. Add it only if you trust who sent it.
                Click a name to read it.</p>}
            <div className="importButtons">
                {hasNews && <Button variant="contained" color="primary" onClick={this.props.onAdd}>{withCode > 0 ? 'I trust it, add' : 'Add'}</Button>}
                <Button onClick={this.props.onClose}>{hasNews ? 'Cancel' : 'Close'}</Button>
            </div>
        </>;
    }

    render()
    {
        const { shared, error, onClose } = this.props;
        return <>
            <div className="libraryBackdrop importBackdrop" onClick={onClose}/>
            <div className="libraryPanel importDialog" role="dialog" aria-modal="true" aria-label="Shared exercises" tabIndex={-1} ref={this.dialog} onKeyDown={this.onKeyDown}>
                {shared ? this.renderShared(shared) : <>
                    <h3>It could not be opened</h3>
                    <p role="alert">{error}</p>
                    <div className="importButtons"><Button onClick={onClose}>Close</Button></div>
                </>}
            </div>
        </>;
    }
}

export default ImportDialog;
