import * as React from 'react';
import { Button } from '@material-ui/core';
import { saveFile, Shared, toHash } from './share';

// Some apps cut the links that are longer than this
const longLink = 4000;

type Props = { name: string, shared: Shared, hasDrafts: boolean };
type State = { link: string, isCopied: boolean };

// A link and a file of the same group. Everything is in the link itself: nothing is sent anywhere
class ShareForm extends React.Component<Props, State>
{
    state: State = { link: '', isCopied: false };
    private input = React.createRef<HTMLInputElement>();
    private asked = 0;

    componentDidMount()
    {
        this.makeLink();
    }

    componentDidUpdate(prevProps: Props)
    {
        if (JSON.stringify(prevProps.shared) !== JSON.stringify(this.props.shared))
        {
            this.makeLink();
        }
    }

    componentWillUnmount()
    {
        ++this.asked;
    }

    private makeLink = () =>
    {
        const asked = ++this.asked;
        toHash(this.props.shared).then(hash => asked === this.asked
            && this.setState({ link: window.location.origin + window.location.pathname + hash, isCopied: false }));
    }

    private onCopy = () =>
    {
        const copied = () => this.setState({ isCopied: true });
        const byHand = () =>
        {
            this.input.current!.select();
            document.execCommand('copy') && copied();
        };
        navigator.clipboard ? navigator.clipboard.writeText(this.state.link).then(copied, byHand) : byHand();
    }

    render()
    {
        const { name, shared, hasDrafts } = this.props;
        const { link, isCopied } = this.state;
        return (
            <div className="shareForm">
                <div>
                    <input ref={this.input} type="text" readOnly aria-label="Link to this group" value={link} onFocus={event => event.target.select()}/>
                    <Button variant="contained" color="primary" size="small" disabled={!link} onClick={this.onCopy}>{isCopied ? 'Copied' : 'Copy link'}</Button>
                    <Button variant="outlined" color="primary" size="small" onClick={() => saveFile(name, shared)}>Save as file</Button>
                </div>
                <p role="status">{isCopied && 'Copied. '}Whoever opens it gets a copy of this group as it is now.
                    {link.length > longLink && ' The link is long and some apps may cut it: a file is safer.'}
                    {hasDrafts && ' Your edits that are not saved are not in it.'}</p>
            </div>
        );
    }
}

export default ShareForm;
