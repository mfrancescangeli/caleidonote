import * as React from 'react';
import { Button, TextField } from '@material-ui/core';
import { deletePattern, examples, exerciseExamples, loadPatterns, NamedPattern, savePattern, scriptExamples } from './savedPatterns';

type Props =
{
    text: string,
    kind: NamedPattern['kind'],
    canSave: boolean,
    onLoad: (pattern: NamedPattern) => void
};

type State =
{
    name: string,
    saved: NamedPattern[],
    storageFailed: boolean
};

const lists = { example: examples, script: scriptExamples, exercise: exerciseExamples };

// Loads, saves and deletes patterns, scripts and exercises by name
class PatternLibrary extends React.Component<Props, State>
{
    state: State = { name: '', saved: loadPatterns(), storageFailed: false };

    private onSelect = (event: React.ChangeEvent<HTMLInputElement>) =>
    {
        const [list, index] = event.target.value.split(':');
        const isSaved = list === 'saved';
        const pattern = { ...lists, saved: this.state.saved }[list as 'saved' | keyof typeof lists][Number(index)];
        if (pattern)
        {
            this.setState({ name: isSaved ? pattern.name : '' });
            this.props.onLoad(pattern);
        }
    }

    private onNameChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    {
        this.setState({ name: event.target.value });
    }

    private onSave = (event: React.FormEvent) =>
    {
        event.preventDefault();
        const name = this.state.name.trim();
        if (name && this.props.canSave)
        {
            const { text, kind } = this.props;
            this.update(() => savePattern(kind ? { name, text, kind } : { name, text }));
        }
    }

    private onDelete = () =>
    {
        const name = this.state.name.trim();
        if (window.confirm(`Delete "${name}"?`))
        {
            this.update(() => deletePattern(name));
        }
    }

    private update = (change: () => NamedPattern[]) =>
    {
        try
        {
            this.setState({ saved: change(), storageFailed: false });
        }
        catch (e)
        {
            this.setState({ storageFailed: true });
        }
    }

    // The list shows the pattern that is in the box, if it is one of them
    private selected = (): string =>
    {
        const { text, kind } = this.props;
        return Object.entries({ saved: this.state.saved, ...lists }).map(([list, patterns]) =>
        {
            const index = patterns.findIndex(p => p.text === text && p.kind === kind);
            return index >= 0 ? `${list}:${index}` : '';
        }).find(value => value !== '') || '';
    }

    render()
    {
        const { name, saved, storageFailed } = this.state;
        const exists = saved.some(p => p.name === name.trim());
        const options = (kind: string, patterns: NamedPattern[]) =>
            patterns.map((p, i) => <option key={i} value={`${kind}:${i}`}>{p.name}</option>);

        return (
            <form className="library" onSubmit={this.onSave}>
                <TextField
                    className="libraryLoad"
                    label="Load"
                    select
                    SelectProps={{ native: true }}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ "aria-label": "Load a pattern, a script or an exercise" }}
                    value={this.selected()}
                    onChange={this.onSelect}
                >
                    <option value="" disabled>Choose what to play</option>
                    {saved.length > 0 && <optgroup label="Saved">{options('saved', saved)}</optgroup>}
                    <optgroup label="Exercises">{options('exercise', exerciseExamples)}</optgroup>
                    <optgroup label="Example patterns">{options('example', examples)}</optgroup>
                    <optgroup label="Example scripts">{options('script', scriptExamples)}</optgroup>
                </TextField>
                <TextField
                    className="libraryField"
                    label="Name"
                    inputProps={{ "aria-label": "Name to save it with" }}
                    value={name}
                    onChange={this.onNameChange}
                    error={storageFailed}
                    helperText={storageFailed ? "This browser did not allow the change to be stored" : undefined}
                />
                <Button type="submit" disabled={!name.trim() || !this.props.canSave}>{exists ? "Replace" : "Save"}</Button>
                <Button onClick={this.onDelete} disabled={!exists}>Delete</Button>
            </form>
        );
    }
}

export default PatternLibrary;
