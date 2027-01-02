import * as React from 'react';
import { Button } from '@material-ui/core';
import { FaChevronDown, FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import LibraryPanel from './LibraryPanel';
import NameForm from './NameForm';
import ImportDialog from './ImportDialog';
import { fromHash, isShareHash, merge, readFile, Shared } from './share';
import { addExercise, builtIn, changeDraft, changeLibrary, Drafts, findExerciseById, findGroup, groupsOf, isOwn, Library, loadDrafts, loadLibrary,
    newId, updateExercise } from './library';
import { examples } from './savedPatterns';

type Props =
{
    text: string,       // starts as the first of the examples
    canSave: boolean,
    onLoad: (text: string) => void
};
type State =
{
    library: Library,
    drafts: Drafts,
    // the exercise that is open, and the group it is practised in. An id that no exercise has is a new one
    id: string,
    group: string | null,
    isOpen: boolean,        // the panel
    isNaming: boolean,
    storageFailed: boolean,
    panelGroup: string | null,      // where the panel opens
    incoming: { shared: Shared | null, error: string | null } | null     // what somebody else has sent, until it is added or not
};

const newText = 'CDEG';
// How long after the last change a draft is kept, in milliseconds
const draftPause = 800;

// What is being practised, at the top of the page: its name, the ones before and after it, and what to do with changes
class LibraryBar extends React.Component<Props, State>
{
    private title = React.createRef<HTMLButtonElement>();
    private timer: number | undefined;

    constructor(props: Props)
    {
        super(props);
        const first = builtIn.exercises.find(({ text }) => text === examples[0].text)!;
        const library = loadLibrary();
        this.state = { library, drafts: loadDrafts(), id: first.id, group: groupsOf(library, first.id)[0].id, isOpen: false, isNaming: false, storageFailed: false,
            panelGroup: null, incoming: null };
    }

    componentDidMount()
    {
        window.addEventListener('pagehide', this.keepDraft);
        window.addEventListener('hashchange', this.readLink);
        this.readLink();
        const draft = this.state.drafts[this.state.id];
        if (draft !== undefined)
        {
            this.props.onLoad(draft);
        }
    }

    componentDidUpdate(prevProps: Props)
    {
        if (this.props.text !== prevProps.text)
        {
            window.clearTimeout(this.timer);
            this.timer = window.setTimeout(this.keepDraft, draftPause);
        }
    }

    componentWillUnmount()
    {
        window.clearTimeout(this.timer);
        window.removeEventListener('pagehide', this.keepDraft);
        window.removeEventListener('hashchange', this.readLink);
    }

    private receive = (coming: Promise<Shared>) =>
    {
        coming.then(shared => this.setState({ incoming: { shared, error: null } }),
            error => this.setState({ incoming: { shared: null, error: error.message } }));
    }

    private readLink = () =>
    {
        const { hash, pathname, search } = window.location;
        if (isShareHash(hash))
        {
            // or it would ask again at every reload
            window.history.replaceState(null, '', pathname + search);
            this.receive(fromHash(hash));
        }
    }

    private onFile = (file: File) => this.receive(readFile(file));

    private onAdd = () =>
    {
        const { shared } = this.state.incoming!;
        this.store(() =>
        {
            let groups: { id: string }[] = [];
            const library = changeLibrary(library =>
            {
                const merged = merge(library, shared!);
                groups = merged.groups;
                return merged.library;
            });
            return { library, isOpen: true, panelGroup: groups.length === 1 ? groups[0].id : null };
        });
        this.setState({ incoming: null });
    }

    private savedText = (id = this.state.id): string =>
    {
        const exercise = findExerciseById(this.state.library, id);
        return exercise ? exercise.text : newText;
    }

    private isEdited = (): boolean => this.props.text !== this.savedText();

    private store = (change: () => Partial<State>): boolean =>
    {
        try
        {
            this.setState({ ...change(), storageFailed: false } as State);
            return true;
        }
        catch (e)
        {
            this.setState({ storageFailed: true });
            return false;
        }
    }

    private keepDraft = () =>
    {
        window.clearTimeout(this.timer);
        const { id, drafts } = this.state;
        const text = this.isEdited() ? this.props.text : null;
        if ((drafts[id] === undefined ? null : drafts[id]) !== text)
        {
            this.store(() => ({ drafts: changeDraft(id, text) }));
        }
    }

    private onChange = (change: (library: Library) => Library) => this.store(() => ({ library: changeLibrary(change) }));

    // With the changes that were not saved, if there are any
    private open = (id: string, group: string | null) =>
    {
        this.keepDraft();
        const draft = id === this.state.id ? this.props.text : loadDrafts()[id];
        const memory = this.state.drafts[id];       // if they could not be stored
        this.setState({ id, group, isNaming: false });
        this.close();
        this.props.onLoad(draft !== undefined ? draft : memory !== undefined ? memory : this.savedText(id));
    }

    private onNew = () => this.open(`new/${newId()}`, null);

    private close = () =>
    {
        this.setState({ isOpen: false });
        if (this.title.current)
        {
            this.title.current.focus();
        }
    }

    private onUndo = () => this.onDiscard(this.state.id);

    private onDiscard = (id: string) =>
    {
        this.store(() => ({ drafts: changeDraft(id, null) }));
        if (id === this.state.id)
        {
            this.setState({ isNaming: false });
            this.props.onLoad(this.savedText());
        }
    }

    private onUpdate = () =>
    {
        const { id } = this.state;
        const { text } = this.props;
        this.store(() => ({ library: changeLibrary(library => updateExercise(library, id, { text })), drafts: changeDraft(id, null) }));
    }

    private onSaveNew = (name: string, chosen: string | null) =>
    {
        const before = this.state.id;
        const id = newId();
        this.store(() =>
        {
            const library = changeLibrary(library => addExercise(library, { id, name, text: this.props.text }, chosen, before));
            const group = library.groups.find(g => g.exercises.includes(id))!;
            return { library, drafts: changeDraft(before, null), id, group: group.id, isNaming: false };
        });
    }

    render()
    {
        const { library, drafts, id, isOpen, isNaming, storageFailed, panelGroup, incoming } = this.state;
        const { canSave } = this.props;
        const exercise = findExerciseById(library, id);
        const isMine = isOwn(library.exercises, id);
        const isEdited = this.isEdited();
        const group = findGroup(library, this.state.group);
        const place = group ? group.exercises.indexOf(id) : -1;
        const ownGroup = group && isOwn(library.groups, group.id) ? group : library.groups[0];
        const step = (by: number, label: string, icon: React.ReactNode) =>
        {
            const next = group && group.exercises[place + by];
            return <button type="button" className="iconButton" aria-label={label} title={label} disabled={!next}
                onClick={() => this.open(next!, group!.id)}>{icon}</button>;
        };
        const notSaved = canSave ? undefined : 'Correct the text first';
        return (
            <div className="library">
                <div className="libraryBar">
                    <button type="button" className="libraryTitle" ref={this.title} aria-haspopup="dialog" aria-expanded={isOpen}
                        onClick={() => this.setState({ isOpen: !isOpen, panelGroup: place >= 0 ? group!.id : null })}>
                        <span>
                            <small>{place >= 0 ? `${group!.name}, ${place + 1} of ${group!.exercises.length}` : 'Library'}</small>
                            <b>{exercise ? exercise.name : 'New exercise'}</b>{isEdited && <em>{exercise ? ' edited' : ' not saved'}</em>}
                        </span>
                        <FaChevronDown/>
                    </button>
                    {place >= 0 && <div className="librarySteps">
                        {step(-1, 'Previous exercise', <FaChevronLeft/>)}
                        {step(1, 'Next exercise', <FaChevronRight/>)}
                    </div>}
                    {(isEdited || !exercise) && !isNaming && <div className="libraryEdits">
                        {isMine && <Button variant="outlined" color="primary" size="small" disabled={!canSave} title={notSaved} onClick={this.onUpdate}>Update</Button>}
                        <Button variant={isMine ? 'text' : 'outlined'} color="primary" size="small" disabled={!canSave} title={notSaved}
                            onClick={() => this.setState({ isNaming: true })}>{isMine ? 'Save as new' : exercise ? 'Save a copy' : 'Save'}</Button>
                        {isEdited && exercise && <Button size="small" onClick={this.onUndo}>Undo edits</Button>}
                    </div>}
                </div>
                {isNaming && <NameForm label="Name" action="Save" groups={library.groups} group={ownGroup && ownGroup.id}
                    check={name => !canSave ? 'Correct the text first'
                        : library.exercises.some(e => e.name === name) ? 'You already have an exercise with this name' : null}
                    onDone={this.onSaveNew} onCancel={() => this.setState({ isNaming: false })}/>}
                {storageFailed && <p role="alert">This browser did not allow the change to be stored</p>}
                {incoming && <ImportDialog library={library} shared={incoming.shared} error={incoming.error} onAdd={this.onAdd}
                    onClose={() => this.setState({ incoming: null })}/>}
                {isOpen && !incoming && <LibraryPanel initialGroup={panelGroup} onFile={this.onFile} library={library} drafts={drafts} current={id} onOpen={this.open} onNew={this.onNew}
                    onDiscard={this.onDiscard} onChange={this.onChange} onClose={this.close}/>}
            </div>
        );
    }
}

export default LibraryBar;
