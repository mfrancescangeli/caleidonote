import * as React from 'react';
import { Button } from '@material-ui/core';
import SimpleSlider from './SimpleSlider';
import { swings } from './jazz';
import { Channel, Volumes } from './Sound';
import { chordVoices, instruments, voices } from './voices';

export type Options = {
    instrument: number,     // which one of instruments
    voice: number,          // which one of voices
    chordVoice: number,     // which one of chordVoices
    swing: number,          // which one of swings
    backbeats: boolean,     // the metronome is only on 2 and 4
    volumes: Volumes,
    hideNotes: boolean,     // until they have been played
    microphone: boolean,
    zoom: number
};

type Props = {
    options: Options,
    // what does nothing without them is dimmed, and says why
    isOn: { [channel in Channel]: boolean },
    onChange: (change: Partial<Options>) => void
};

// One of a few, as buttons
const Choice: React.FunctionComponent<{
    name: string, names: string[], value: number, about: string, hint: string | null, onChange: (value: number) => void
}> = ({ name, names, value, about, hint, onChange }) =>
    <div className="panelRow">
        <div className="choice" role="group" aria-labelledby={`choice${name}`}>
            <span id={`choice${name}`}>{name}</span>
            <div>
                {names.map((one, i) =>
                    <Button key={one} size="small" disabled={hint !== null} variant={i === value ? 'outlined' : 'text'}
                        aria-pressed={i === value} onClick={() => onChange(i)}>{one}</Button>)}
            </div>
        </div>
        <span className="about">{hint || about}</span>
    </div>;

// What is set once in a while. What is needed while playing stays in the bar above
const OptionsPanel: React.FunctionComponent<Props> = ({ options, isOn, onChange }) =>
{
    const { instrument, voice, chordVoice, swing, backbeats, volumes, zoom, hideNotes, microphone } = options;
    const needs = (isReady: boolean, what: string) => isReady ? null : `Turn on ${what} to use it`;
    const volume = (channel: Channel, name: string) =>
        <SimpleSlider name={name} min={0} max={100} step={1} value={volumes[channel]} disabled={!isOn[channel]}
            shown={isOn[channel] ? `${volumes[channel]}%` : 'off'}
            onChange={(event, value) => onChange({ volumes: { ...volumes, [channel]: Math.round(value) } })}/>;

    return (
        <section id="options" className="panel options" aria-label="Options">
            <div>
                <h4>Sound</h4>
                <Choice name="Instrument" names={instruments.map(({ name }) => name)} value={instrument}
                    about={instruments[instrument].about} hint={null}
                    onChange={value => onChange({ instrument: value })}/>
                <Choice name="Notes" names={voices.map(({ name }) => name)} value={voice}
                    about={voices[voice].about} hint={needs(isOn.notes, 'Notes')} onChange={value => onChange({ voice: value })}/>
                <Choice name="Chords" names={chordVoices.map(({ name }) => name)} value={chordVoice}
                    about={chordVoices[chordVoice].about} hint={needs(isOn.chords, 'Chords')} onChange={value => onChange({ chordVoice: value })}/>
                <Choice name="Swing" names={swings.map(({ name }) => name)} value={swing}
                    about={swings[swing].about} hint={needs(isOn.notes, 'Notes')} onChange={value => onChange({ swing: value })}/>
                <Choice name="Clicks" names={['Every beat', '2 and 4']} value={backbeats ? 1 : 0}
                    about={backbeats ? 'like a hi-hat' : 'higher on the first one of a bar'}
                    hint={needs(isOn.metronome, 'Metronome')} onChange={value => onChange({ backbeats: value === 1 })}/>
                <h4>Practice</h4>
                <Choice name="Score" names={['Everything', 'Chords only']} value={hideNotes ? 1 : 0}
                    about={hideNotes ? 'each note appears when it is time to play it' : 'all the notes, before you play them'}
                    hint={null} onChange={value => onChange({ hideNotes: value === 1 })}/>
                <Choice name="Microphone" names={['Off', 'On']} value={microphone ? 1 : 0}
                    about={microphone ? 'what it hears stays on this device' : 'checks if you are playing what is written'}
                    hint={null} onChange={value => onChange({ microphone: value === 1 })}/>
            </div>
            <div>
                <h4>Volume</h4>
                {volume('metronome', 'Metronome')}
                {volume('notes', 'Notes')}
                {volume('chords', 'Chords')}
                <h4>View</h4>
                <SimpleSlider name="Zoom" min={0.1} max={3} value={zoom} shown={`${Math.round(zoom * 100)}%`}
                    onChange={(event, value) => onChange({ zoom: value })}/>
            </div>
        </section>
    );
};

export default OptionsPanel;
