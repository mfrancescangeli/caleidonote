import * as React from 'react';
import { Button, Checkbox, FormControlLabel } from '@material-ui/core';
import { RoundStatus } from './Scroller';

export type Practice = {
    hideNotes: boolean,     // until they have been played
    microphone: boolean,    // to check what is played
    length: number          // of the next round, in bars
};

const lengths = [4, 8, 16, 32];

type Props = {
    practice: Practice,
    bars: number | null,            // of the current round, or null without one
    round: RoundStatus | null,
    isWaiting: boolean,             // a round will start as soon as the microphone is ready
    onChange: (change: Partial<Practice>) => void,
    onStart: () => void,
    onStop: () => void
};

// Always visible, because playing along is another way of using the app and not an option. What comes from it is shown below
const PracticeBar: React.FunctionComponent<Props> = ({ practice, bars, round, isWaiting, onChange, onStart, onStop }) =>
{
    const { hideNotes, microphone, length } = practice;
    const isOver = round !== null && round.isOver;
    const isPlaying = isWaiting || (bars !== null && !isOver);
    const check = (name: string, about: string, isOn: boolean, change: (on: boolean) => Partial<Practice>) =>
        <FormControlLabel className="soundSwitch" label={name} title={about}
            control={<Checkbox color="primary" checked={isOn} onChange={event => onChange(change(event.target.checked))}/>}/>;

    return (
        <div className="practiceBar">
            <h4>Practice</h4>
            {check('Chords only', 'Each note appears when it is time to play it', hideNotes, on => ({ hideNotes: on }))}
            {check('Check my playing', 'Listens with the microphone. What it hears stays on this device', microphone, on => ({ microphone: on }))}
            {isPlaying
                ? <div className="round">
                    <span role="status">{!round || round.count > 0 ? 'Get ready\u2026' : `Bar ${round.bar} of ${bars}`}</span>
                    <Button variant="outlined" color="primary" onClick={onStop}>Stop round</Button>
                </div>
                : <div className="round">
                    <div role="group" aria-label="Bars in a round">
                        {lengths.map(one => <Button key={one} size="small" variant={one === length ? 'outlined' : 'text'}
                            aria-pressed={one === length} onClick={() => onChange({ length: one })}>{one}</Button>)}
                    </div>
                    <span>bars</span>
                    <Button variant="contained" color="primary" onClick={onStart}
                        title="Play this many bars after a countdown, and see how many notes you got right">{isOver ? 'Play again' : 'Start round'}</Button>
                </div>}
        </div>
    );
};

export default PracticeBar;
