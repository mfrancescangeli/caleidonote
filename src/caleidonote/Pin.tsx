import * as React from 'react';
import { FaThumbtack } from 'react-icons/fa';
import { PracticeKey, practiceSettings, PracticeSettings, writeValue } from './practiceSettings';

type PinProps = { setting: PracticeKey, isOn: boolean, onToggle: (setting: PracticeKey) => void };

// Next to a control, to write its value in the text or take it out of there
const Pin: React.FunctionComponent<PinProps> = ({ setting, isOn, onToggle }) =>
    <button type="button" className="pin" aria-pressed={isOn} aria-label={`Keep ${practiceSettings[setting].label} in the text`}
        title={isOn ? 'This comes from the text. Click to use your own setting instead' : 'Keep this in the text, so it is set whenever you open it'}
        onClick={() => onToggle(setting)}><FaThumbtack/></button>;

type ChangesProps = {
    pinned: Partial<PracticeSettings>,
    changed: Partial<PracticeSettings>,     // for now: only settings that are pinned
    onBack: () => void,
    onKeep: () => void
};

// What is different from the text, because its controls were moved
export const Changes: React.FunctionComponent<ChangesProps> = ({ pinned, changed, onBack, onKeep }) =>
{
    const keys = Object.keys(changed) as PracticeKey[];
    return keys.length === 0 ? null : (
        <div className="changes" role="status">
            <span>Just for now: {keys.map(key =>
                `${practiceSettings[key].label} ${writeValue(key, changed[key]!)} instead of ${writeValue(key, pinned[key]!)}`).join(', ')}</span>
            <button type="button" onClick={onBack}>Go back</button>
            <button type="button" onClick={onKeep}>Keep in the text</button>
        </div>
    );
};

export default Pin;
