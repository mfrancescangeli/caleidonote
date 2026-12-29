import * as React from 'react';
import { Checkbox, FormControlLabel } from '@material-ui/core';
import SimpleSlider from './SimpleSlider';
import { Exercise, Level, levels, maxBeats, maxLevel, minBeats } from './exercise';

type Props = { exercise: Exercise, error: string | null, onChange: (exercise: Exercise) => void };

// The numbers of an exercise, with what each one means
const ExercisePanel: React.FunctionComponent<Props> = ({ exercise, error, onChange }) =>
{
    const slider = (setting: Level | 'beats', name: string, min: number, max: number, about: string) =>
        <div key={setting} className="exerciseLevel">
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
        <section className="exercise" aria-label="Exercise">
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
            <p className={error ? 'wrong' : undefined} aria-live="polite">{error || (exercise.keys > 1 ? 'New music every time, with a new key every four bars' : 'New music every time')}</p>
        </section>
    );
};

export default ExercisePanel;
