import * as React from 'react';
import { Button, Checkbox, FormControlLabel } from '@material-ui/core';
import { PracticeKey, roundLengths } from './practiceSettings';
import { RoundStatus } from './Scroller';

export type Practice = {
    practice: boolean,      // Play plays some bars after a countdown, and not without an end
    hideNotes: boolean,     // until they have been played
    checking: boolean,      // what is played, with the microphone
    length: number          // of the next round, in bars
};

type Props = {
    practice: Practice,
    playing: boolean,
    bars: number | null,            // of the current round, or null without one
    round: RoundStatus | null,      // null until it starts
    isWaiting: boolean,             // the round will start as soon as the microphone is ready
    onChange: (change: Partial<Practice>) => void,
    pin: (setting: PracticeKey) => React.ReactNode
};

// Always visible, because playing along is another way of using the app and not an option. What comes from it is shown below.
// It starts and stops with the same buttons as everything else
const PracticeBar: React.FunctionComponent<Props> = ({ practice: { practice, hideNotes, checking, length }, playing, bars, round, isWaiting, onChange, pin }) =>
{
    const check = (name: string, about: string, isOn: boolean, change: (on: boolean) => Partial<Practice>) =>
        <FormControlLabel className="soundSwitch" label={name} title={about}
            control={<Checkbox color="primary" checked={isOn} onChange={event => onChange(change(event.target.checked))}/>}/>;
    const status = isWaiting ? 'Waiting for the microphone\u2026'
        : !round ? (playing ? 'Get ready\u2026' : 'Press Play to start')
        : round.isOver ? 'Done. Play starts again'
        : !playing ? 'Paused'
        : round.count > 0 ? 'Get ready\u2026' : `Bar ${round.bar} of ${bars}`;

    return (
        <div className="practiceBar">
            <span className="pinnable">{check('Practice', 'Play this many bars after a countdown, and see how many notes you got right', practice, on => ({ practice: on }))}
            {pin('practice')}</span>
            {practice && <div className="round">
                <div role="group" aria-label="Bars to play">
                    {roundLengths.map(one => <Button key={one} size="small" variant={one === length ? 'outlined' : 'text'}
                        aria-pressed={one === length} onClick={() => onChange({ length: one })}>{one}</Button>)}
                </div>
                <span>bars</span>
                {pin('bars')}
            </div>}
            {check('Check my playing', 'Listens with the microphone. What it hears stays on this device', checking, on => ({ checking: on }))}
            <span className="pinnable">{check('Chords only', 'Each note appears when it is time to play it', hideNotes, on => ({ hideNotes: on }))}
            {pin('hideNotes')}</span>
            {practice && <span className="roundStatus" role="status">{status}</span>}
        </div>
    );
};

export default PracticeBar;
