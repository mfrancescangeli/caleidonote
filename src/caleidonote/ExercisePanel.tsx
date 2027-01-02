import * as React from 'react';
import { Button, Checkbox, FormControlLabel } from '@material-ui/core';
import SimpleSlider from './SimpleSlider';
import { Exercise, Level, levels, maxBeats, maxLevel, minBeats } from './exercise';

type Props = { exercise: Exercise, onChange: (exercise: Exercise) => void, onOpen: () => void };

// The numbers of the exercise in the code, with what each one means
const ExercisePanel: React.FunctionComponent<Props> = ({ exercise, onChange, onOpen }) =>
{
    const slider = (setting: Level | 'beats', name: string, min: number, max: number, about: string) =>
        <div key={setting} className="panelRow">
            <SimpleSlider
                name={name}
                min={min}
                max={max}
                step={1}
                value={exercise[setting]}
                onChange={(event, value) =>
                {
                    // it also tells about moves too small to change anything
                    if (Math.round(value) !== exercise[setting])
                    {
                        onChange({ ...exercise, [setting]: Math.round(value) });
                    }
                }}
            />
            <span><b>{exercise[setting]}</b> {about}</span>
        </div>;

    return (
        <section className="panel exercise" aria-label="Exercise">
            {(Object.keys(levels) as Level[]).map(level =>
                slider(level, levels[level].name, 1, maxLevel, levels[level].about[exercise[level] - 1]))}
            {slider('beats', 'Beats', minBeats, maxBeats, 'crotchets in a bar')}
            <FormControlLabel
                control={<Checkbox
                    color="primary"
                    checked={exercise.signature}
                    onChange={event => onChange({ ...exercise, signature: event.target.checked })}
                />}
                label="Key signature"
            />
            <Button size="small" color="primary" title="Puts all of its code in the text, to change more than these numbers"
                onClick={onOpen}>Open its code</Button>
            <p>{(exercise.keys > 1 ? 'New music every time, with a new key every four bars' : 'New music every time')}</p>
        </section>
    );
};

export default ExercisePanel;
