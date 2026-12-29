import * as React from 'react';
import { Button, TextField } from '@material-ui/core';
import { deletePattern, examples, loadPatterns, NamedPattern, savePattern, scriptExamples } from './savedPatterns';

type Props =
{
    text: string,
    isScript: boolean,
    canSave: boolean,
    onLoad: (pattern: NamedPattern) => void
};

type State =
{
    name: string,
    saved: NamedPattern[],
    storageFailed: boolean
};

// Loads, saves and deletes patterns and scripts by name
class PatternLibrary extends React.Component<Props, State>
{
    state: State = { name: '', saved: loadPatterns(), storageFailed: false };

    private onSelect = (event: React.ChangeEvent<HTMLInputElement>) =>
    {
        const [kind, index] = event.target.value.split(':');
        const isSaved = kind === 'saved';
        const pattern = (isSaved ? this.state.saved : kind === 'script' ? scriptExamples : examples)[Number(index)];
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
            const { text, isScript } = this.props;
            this.update(() => savePattern(isScript ? { name, text, kind: 'script' } : { name, text }));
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
        const find = (patterns: NamedPattern[]) => patterns.findIndex(p =>
            p.text === this.props.text && (p.kind === 'script') === this.props.isScript);
        const saved = find(this.state.saved);
        const example = find(examples);
        const script = find(scriptExamples);
        return saved >= 0 ? `saved:${saved}` : example >= 0 ? `example:${example}` : script >= 0 ? `script:${script}` : '';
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
                    className="libraryField"
                    label="Load"
                    select
                    SelectProps={{ native: true }}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ "aria-label": "Load a pattern or a script" }}
                    value={this.selected()}
                    onChange={this.onSelect}
                >
                    <option value="" disabled>Choose a pattern or a script</option>
                    {saved.length > 0 && <optgroup label="Saved">{options('saved', saved)}</optgroup>}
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
