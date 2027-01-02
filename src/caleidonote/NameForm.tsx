import * as React from 'react';
import { Button } from '@material-ui/core';
import { Group } from './library';

type Props =
{
    label: string,
    name?: string,
    action: string,
    groups?: Group[],       // to choose one
    group?: string,
    check: (name: string) => string | null,     // what is wrong with it
    onDone: (name: string, group: string | null) => void,
    onCancel: () => void
};
type State = { name: string, group: string, error: string | null };

// Asks for a name only when it is needed
class NameForm extends React.Component<Props, State>
{
    state: State = { name: this.props.name || '', group: this.props.group || '', error: null };
    private input = React.createRef<HTMLInputElement>();

    componentDidMount()
    {
        const input = this.input.current!;
        input.focus();
        input.select();
    }

    private onSubmit = (event: React.FormEvent) =>
    {
        event.preventDefault();
        const name = this.state.name.trim();
        const error = name ? this.props.check(name) : 'Enter a name first';
        this.setState({ error });
        if (!error)
        {
            this.props.onDone(name, this.state.group || null);
        }
    }

    private onKeyDown = (event: React.KeyboardEvent) =>
    {
        if (event.key === 'Escape')
        {
            event.stopPropagation();
            this.props.onCancel();
        }
    }

    render()
    {
        const { label, action, groups, onCancel } = this.props;
        const { name, group, error } = this.state;
        return (
            <form className="nameForm" onSubmit={this.onSubmit} onKeyDown={this.onKeyDown}>
                <label>{label} <input ref={this.input} type="text" value={name} aria-invalid={error !== null} aria-describedby="nameError"
                    onChange={event => this.setState({ name: event.target.value, error: null })}/></label>
                {groups && groups.length > 0 && <label>Group <select value={group} onChange={event => this.setState({ group: event.target.value })}>
                    {groups.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select></label>}
                <Button type="submit" variant="contained" color="primary" size="small">{action}</Button>
                <Button size="small" onClick={onCancel}>Cancel</Button>
                <span id="nameError" role="alert">{error}</span>
            </form>
        );
    }
}

export default NameForm;
