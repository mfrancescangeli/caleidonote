import * as React from 'react';
import { Button } from '@material-ui/core';
import { FaArrowLeft, FaChevronRight, FaEllipsisH, FaListUl, FaTimes } from 'react-icons/fa';
import NameForm from './NameForm';
import { addGroup, addToGroup, deleteExercise, deleteGroup, Drafts, findExerciseById, findGroup, Group, groupsOf, isOwn, Library, moveInGroup, newId,
    removeFromGroup, renameGroup, SavedExercise, search, updateExercise, withoutGroup } from './library';
import ShareForm from './ShareForm';
import { pack, saveFile } from './share';
import { practiceKeys, practiceSettings, readPracticeSettings, writeValue } from './practiceSettings';
import { splitPiece } from './piece';

type Props =
{
    library: Library,
    drafts: Drafts,
    current: string,        // the exercise that is open
    initialGroup: string | null,    // to start from this one
    onFile: (file: File) => void,   // to add what is in it
    onOpen: (id: string, group: string | null) => void,
    onNew: () => void,
    onDiscard: (id: string) => void,
    onChange: (change: (library: Library) => Library) => void,
    onClose: () => void
};
type State =
{
    query: string,
    group: string | null,       // the one that is shown, or null for all of them
    adding: string,             // what is searched to be added to it
    menu: string | null,        // the exercise whose actions are shown
    form: 'newGroup' | 'renameGroup' | 'rename' | 'share' | null
};

const noGroup = 'none';
const mostFound = 60;

// For a list: what its text says about how to practise it
function summary(text: string): string
{
    const { values } = readPracticeSettings(splitPiece(text).head);
    return practiceKeys.filter(key => key === 'tempo' || (key === 'swing' && values.swing) || (key === 'hideNotes' && values.hideNotes)
        || (key === 'practice' && values.practice))
        .filter(key => values[key] !== undefined)
        .map(key => key === 'tempo' ? `${values.tempo} BPM` : key === 'swing' ? `${writeValue(key, values[key]!)} swing`
            : practiceSettings[key].label.toLowerCase()).join(', ');
}

const count = (n: number) => n === 1 ? '1 exercise' : `${n} exercises`;

// Everything that can be opened: groups, what is in them, and a search for both
class LibraryPanel extends React.Component<Props, State>
{
    state: State = { query: '', group: this.props.initialGroup, adding: '', menu: null, form: null };
    private panel = React.createRef<HTMLDivElement>();
    private file = React.createRef<HTMLInputElement>();

    componentDidMount()
    {
        // on a phone the search would open the keyboard, over the list
        const panel = this.panel.current!;
        (window.innerWidth > 600 && this.state.group === null ? panel.querySelector('input')! : panel).focus();
    }

    private show = (group: string | null) =>
    {
        this.setState({ group, adding: '', menu: null, form: null });
        this.panel.current!.scrollTop = 0;
        this.panel.current!.focus();
    }

    private onKeyDown = (event: React.KeyboardEvent) =>
    {
        if (event.key === 'Escape')
        {
            this.props.onClose();
        }
    }

    private checkGroupName = (name: string) =>
        this.props.library.groups.some(g => g.name === name && g.id !== this.state.group) ? 'You already have a group with this name' : null;

    private onNewGroup = (name: string) =>
    {
        const id = newId();
        this.props.onChange(library => addGroup(library, { id, name, exercises: [] }));
        this.show(id);
    }

    private onDeleteGroup = (group: Group) =>
    {
        if (window.confirm(`Delete the group "${group.name}"? Its exercises stay in your library.`))
        {
            this.props.onChange(library => deleteGroup(library, group.id));
            this.show(null);
        }
    }

    // A group of one's own, with the same exercises
    private onCopyGroup = ({ name, exercises }: Group) =>
    {
        const { library } = this.props;
        const id = newId();
        const names = library.groups.map(g => g.name);
        let free = `My ${name[0].toLowerCase()}${name.slice(1)}`;
        for (let n = 2; names.includes(free); ++n)
        {
            free = `My ${name[0].toLowerCase()}${name.slice(1)} ${n}`;
        }
        this.props.onChange(library => addGroup(library, { id, name: free, exercises }));
        this.show(id);
    }

    private onDelete = ({ id, name }: SavedExercise) =>
    {
        const groups = groupsOf(this.props.library, id).length;
        if (window.confirm(`Delete "${name}"${groups > 1 ? ` from all of its ${groups} groups` : ''}? This cannot be undone.`))
        {
            this.setState({ menu: null });
            this.props.onDiscard(id);
            this.props.onChange(library => deleteExercise(library, id));
        }
    }

    private renderActions = (exercise: SavedExercise, group: Group | null) =>
    {
        const { library, onChange } = this.props;
        const { id, name } = exercise;
        if (this.state.form === 'rename')
        {
            return <NameForm label="Name" name={name} action="Rename" onCancel={() => this.setState({ form: null })}
                check={other => library.exercises.some(e => e.name === other && e.id !== id) ? 'You already have an exercise with this name' : null}
                onDone={other =>
                {
                    onChange(library => updateExercise(library, id, { name: other }));
                    this.setState({ form: null });
                }}/>;
        }
        const ownGroup = group !== null && isOwn(library.groups, group.id) ? group : null;
        const at = ownGroup ? ownGroup.exercises.indexOf(id) : -1;
        const others = library.groups.filter(g => !g.exercises.includes(id));
        return (
            <div className="libraryActions">
                {ownGroup && <>
                    <Button size="small" disabled={at === 0} onClick={() => onChange(library => moveInGroup(library, ownGroup.id, id, -1))}>Move up</Button>
                    <Button size="small" disabled={at === ownGroup.exercises.length - 1}
                        onClick={() => onChange(library => moveInGroup(library, ownGroup.id, id, 1))}>Move down</Button>
                    <Button size="small" onClick={() => onChange(library => removeFromGroup(library, ownGroup.id, id))}>Remove from group</Button>
                </>}
                {isOwn(library.exercises, id) && <>
                    <Button size="small" onClick={() => this.setState({ form: 'rename' })}>Rename</Button>
                    <Button size="small" onClick={() => this.onDelete(exercise)}>Delete</Button>
                </>}
                {others.length > 0 && <select value="" aria-label={`Add ${name} to another group`}
                    onChange={event =>
                    {
                        const group = event.target.value;
                        onChange(library => addToGroup(library, group, id));
                    }}>
                    <option value="" disabled>Add to group…</option>
                    {others.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>}
                {library.groups.length === 0 && <span>Make a group first to add it there</span>}
            </div>
        );
    }

    // group: the one it is shown in, or null in the results of a search
    private renderExercise = (exercise: SavedExercise, group: Group | null, place?: number) =>
    {
        const { library, drafts, current, onOpen } = this.props;
        const { id, name, text } = exercise;
        const isOpen = this.state.menu === id;
        const groups = groupsOf(library, id);
        const about = [drafts[id] !== undefined ? 'edited' : '', group ? summary(text) : groups.map(g => g.name).join(', ')].filter(part => part).join(' · ');
        return (
            <li key={id}>
                <div className="libraryRow">
                    <button type="button" className="libraryItem" aria-current={id === current || undefined}
                        onClick={() => onOpen(id, group ? group.id : groups.length > 0 ? groups[0].id : null)}>
                        {place !== undefined && <i>{place}</i>}<span>{name}</span><small>{about}</small>
                    </button>
                    <button type="button" className="iconButton" aria-label={`More for ${name}`} aria-expanded={isOpen}
                        onClick={() => this.setState({ menu: isOpen ? null : id, form: null })}><FaEllipsisH/></button>
                </div>
                {isOpen && this.renderActions(exercise, group)}
            </li>
        );
    }

    private renderGroup = ({ id, name, exercises }: Group) =>
        <li key={id}>
            <button type="button" className="libraryItem" onClick={() => this.show(id)}>
                <FaListUl/><span>{name}</span><small>{count(exercises.length)}</small><FaChevronRight/>
            </button>
        </li>;

    private renderAll = () =>
    {
        const { library, drafts, onOpen, onNew, onDiscard } = this.props;
        const { query, form } = this.state;
        const isSearching = query.trim() !== '';
        const found = isSearching ? search(library, query) : null;
        const alone = withoutGroup(library);
        const draftIds = Object.keys(drafts);
        return <>
            <div className="libraryTop">
                <input type="search" placeholder="Search groups and exercises" aria-label="Search groups and exercises" value={query}
                    onChange={event => this.setState({ query: event.target.value, menu: null })}/>
                <button type="button" className="iconButton" aria-label="Close" onClick={this.props.onClose}><FaTimes/></button>
            </div>
            {found ? <>
                {found.groups.length > 0 && <><h4>Groups</h4><ul>{found.groups.map(this.renderGroup)}</ul></>}
                {found.exercises.length > 0 && <><h4>Exercises</h4>
                    <ul>{found.exercises.slice(0, mostFound).map(e => this.renderExercise(e, null))}</ul></>}
                {found.exercises.length > mostFound && <p>And {found.exercises.length - mostFound} more. Add a word to find less.</p>}
                {found.groups.length + found.exercises.length === 0 && <p>Nothing found for “{query.trim()}”</p>}
            </> : <>
                {form === 'newGroup'
                    ? <NameForm label="Group name" action="Create" check={this.checkGroupName} onDone={this.onNewGroup} onCancel={() => this.setState({ form: null })}/>
                    : <div className="libraryButtons">
                        <Button color="primary" size="small" onClick={onNew}>New exercise</Button>
                        <Button color="primary" size="small" onClick={() => this.setState({ form: 'newGroup' })}>New group</Button>
                        <Button color="primary" size="small" onClick={() => this.file.current!.click()}>Add from a file</Button>
                        <input ref={this.file} type="file" accept=".json,application/json" hidden aria-label="File to add" onChange={event =>
                        {
                            const file = event.target.files && event.target.files[0];
                            // the same one can be chosen again
                            file && this.props.onFile(file);
                            event.target.value = '';
                        }}/>
                    </div>}
                {draftIds.length > 0 && <><h4>Not saved yet</h4><ul>{draftIds.map(id =>
                {
                    const exercise = findExerciseById(library, id);
                    const name = exercise ? exercise.name : 'New exercise';
                    const groups = groupsOf(library, id);
                    return <li key={id}><div className="libraryRow">
                        <button type="button" className="libraryItem" aria-current={id === this.props.current || undefined}
                            onClick={() => onOpen(id, groups.length > 0 ? groups[0].id : null)}>
                            <span>{name}</span><small>{exercise ? 'edited' : drafts[id].replace(/\s+/g, ' ').slice(0, 24)}</small>
                        </button>
                        <Button size="small" aria-label={`Discard the changes to ${name}`} onClick={() =>
                        {
                            if (window.confirm(exercise ? `Discard your changes to "${name}"?` : 'Discard this new exercise?'))
                            {
                                onDiscard(id);
                            }
                        }}>Discard</Button>
                    </div></li>;
                })}</ul></>}
                <h4>My groups</h4>
                {library.groups.length + alone.length > 0
                    ? <ul>
                        {library.groups.map(this.renderGroup)}
                        {alone.length > 0 && this.renderGroup({ id: noGroup, name: 'Not in a group', exercises: alone.map(({ id }) => id) })}
                    </ul>
                    : <p>Your own exercises and groups will be here.</p>}
                {library.exercises.length > 0 && <div className="libraryButtons">
                    <Button size="small" title="To keep a copy, or to have them on another device"
                        onClick={() => saveFile('My exercises', pack(library, library.groups, library.exercises))}>Save all to a file</Button>
                </div>}
                <h4>Built in</h4>
                <ul>{findBuiltIn(library).map(this.renderGroup)}</ul>
            </>}
        </>;
    }

    private renderOne = (group: Group) =>
    {
        const { library, onOpen, onChange } = this.props;
        const { adding, form } = this.state;
        const isMine = isOwn(library.groups, group.id);
        const found = adding.trim() ? search(library, adding).exercises.filter(({ id }) => !group.exercises.includes(id)).slice(0, 8) : [];
        return <>
            <div className="libraryTop">
                <button type="button" className="iconButton" aria-label="Back to all groups" onClick={() => this.show(null)}><FaArrowLeft/></button>
                <h3>{group.name}</h3>
                <button type="button" className="iconButton" aria-label="Close" onClick={this.props.onClose}><FaTimes/></button>
            </div>
            {form === 'renameGroup'
                ? <NameForm label="Group name" name={group.name} action="Rename" check={this.checkGroupName} onCancel={() => this.setState({ form: null })}
                    onDone={name =>
                    {
                        onChange(library => renameGroup(library, group.id, name));
                        this.setState({ form: null });
                    }}/>
                : <div className="libraryButtons">
                    {group.exercises.length > 0 && <Button variant="contained" color="primary" size="small"
                        onClick={() => onOpen(group.exercises[0], group.id)}>Start from the first</Button>}
                    {group.id !== noGroup && group.exercises.length > 0 && <Button size="small" aria-expanded={form === 'share'}
                        onClick={() => this.setState({ form: form === 'share' ? null : 'share', menu: null })}>Share</Button>}
                    {isMine && <Button size="small" onClick={() => this.setState({ form: 'renameGroup', menu: null })}>Rename group</Button>}
                    {isMine && <Button size="small" onClick={() => this.onDeleteGroup(group)}>Delete group</Button>}
                    {!isMine && group.id !== noGroup && <Button size="small" title="Makes a group of your own, that you can change"
                        onClick={() => this.onCopyGroup(group)}>Copy to my groups</Button>}
                </div>}
            {form === 'share' && <ShareForm name={group.name} shared={pack(library, [group])}
                hasDrafts={group.exercises.some(id => this.props.drafts[id] !== undefined)}/>}
            <ol>{group.exercises.map((id, i) => this.renderExercise(findExerciseById(library, id)!, group, i + 1))}</ol>
            {isMine && <>
                {group.exercises.length === 0 && <p>Nothing here yet. Find exercises to add below, or save a new one in this group.</p>}
                <input type="search" placeholder="Find an exercise to add" aria-label="Find an exercise to add" value={adding}
                    onChange={event => this.setState({ adding: event.target.value })}/>
                <ul>{found.map(({ id, name }) =>
                    <li key={id}><button type="button" className="libraryItem" onClick={() => onChange(library => addToGroup(library, group.id, id))}>
                        <span>+ {name}</span><small>{groupsOf(library, id).map(g => g.name).join(', ')}</small>
                    </button></li>)}</ul>
                {adding.trim() && found.length === 0 && <p>Nothing else found for “{adding.trim()}”</p>}
            </>}
        </>;
    }

    render()
    {
        const { library } = this.props;
        const shown = this.state.group === noGroup
            ? { id: noGroup, name: 'Not in a group', exercises: withoutGroup(library).map(({ id }) => id) }
            : findGroup(library, this.state.group);
        return <>
            <div className="libraryBackdrop" onClick={this.props.onClose}/>
            <div className="libraryPanel" role="dialog" aria-label="Library" tabIndex={-1} ref={this.panel} onKeyDown={this.onKeyDown}>
                {shown ? this.renderOne(shown) : this.renderAll()}
            </div>
        </>;
    }
}

const findBuiltIn = (library: Library): Group[] => search(library, '').groups.filter(({ id }) => !isOwn(library.groups, id));

export default LibraryPanel;
